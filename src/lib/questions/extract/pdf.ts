import "server-only";

import { getDocumentProxy, getResolvedPDFJS } from "unpdf";

import type { Box, PdfPage } from "./lines";

type TextItem = { str: string; transform: number[]; width: number; height: number; hasEOL: boolean };
type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

function unitSquare(m: Matrix): Box {
  const xs = [m[4], m[0] + m[4], m[2] + m[4], m[0] + m[2] + m[4]];
  const ys = [m[5], m[1] + m[5], m[3] + m[5], m[1] + m[3] + m[5]];
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** Reads every page's positioned text and where its images are drawn. */
export async function readPdf(data: Uint8Array): Promise<PdfPage[]> {
  const { OPS } = await getResolvedPDFJS();
  const paints = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);
  const pdf = await getDocumentProxy(data);
  const pages: PdfPage[] = [];
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const operators = await page.getOperatorList();

      // Follow the transformation matrix to know where each image lands on the page.
      const images: Box[] = [];
      const stack: Matrix[] = [];
      let ctm: Matrix = IDENTITY;
      operators.fnArray.forEach((op, i) => {
        const args = operators.argsArray[i] as unknown[];
        if (op === OPS.save) stack.push(ctm);
        else if (op === OPS.restore) ctm = stack.pop() ?? IDENTITY;
        else if (op === OPS.transform) ctm = multiply(ctm, args as Matrix);
        else if (op === OPS.paintFormXObjectBegin) {
          stack.push(ctm);
          if (Array.isArray(args[0])) ctm = multiply(ctm, args[0] as Matrix);
        } else if (op === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? IDENTITY;
        else if (paints.has(op)) {
          const box = unitSquare(ctm);
          // Ignore specks and full-page backgrounds.
          const area = (box.x1 - box.x0) * (box.y1 - box.y0);
          if (area > 400 && area < viewport.width * viewport.height * 0.9) images.push(box);
        }
      });

      pages.push({
        number: n,
        width: viewport.width,
        height: viewport.height,
        images,
        items: (content.items as TextItem[])
          .filter((item) => "str" in item)
          .map((item) => ({
            str: item.str,
            x: item.transform[4],
            y: item.transform[5],
            w: item.width,
            size: Math.abs(item.transform[3]) || item.height,
            eol: item.hasEOL,
          })),
      });
      page.cleanup();
    }
  } finally {
    await pdf.cleanup();
  }
  return pages;
}
