import { describe, expect, it, vi } from "vitest";
import { ImportError } from "./errors";
import { hasPdfHeader, isHtmlType, pdfFileName, readPdfCapped } from "./pdf";

const enc = new TextEncoder();

async function* stream(chunks: Uint8Array[], onRead?: (i: number) => void) {
  for (let i = 0; i < chunks.length; i++) {
    onRead?.(i);
    yield chunks[i];
  }
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error instanceof ImportError ? error.code : "other";
  }
  return null;
}

describe("hasPdfHeader", () => {
  it("finds %PDF- at the start or within the first 1024 bytes", () => {
    expect(hasPdfHeader(enc.encode("%PDF-1.7\n..."))).toBe(true);
    expect(hasPdfHeader(enc.encode(`${" ".repeat(500)}%PDF-1.4`))).toBe(true);
    expect(hasPdfHeader(enc.encode(`${" ".repeat(1100)}%PDF-1.4`))).toBe(false);
    expect(hasPdfHeader(enc.encode("<!doctype html><html>"))).toBe(false);
    expect(hasPdfHeader(new Uint8Array())).toBe(false);
  });
});

describe("readPdfCapped", () => {
  it("joins the chunks of a PDF", async () => {
    const bytes = await readPdfCapped(stream([enc.encode("%PDF-1."), enc.encode("7 rest")]));
    expect(new TextDecoder().decode(bytes)).toBe("%PDF-1.7 rest");
  });

  it("stops as soon as the body passes the cap", async () => {
    const cancel = vi.fn();
    const read: number[] = [];
    const chunks = [enc.encode("%PDF-"), new Uint8Array(60), new Uint8Array(60), new Uint8Array(60)];
    expect(await codeOf(readPdfCapped(stream(chunks, (i) => read.push(i)), 100, cancel))).toBe("too_large");
    expect(cancel).toHaveBeenCalled();
    expect(read).toEqual([0, 1, 2]);
  });

  it("gives up on an HTML page after the first kilobyte", async () => {
    const cancel = vi.fn();
    const read: number[] = [];
    const html = enc.encode(`<!doctype html>${"x".repeat(2000)}`);
    const chunks = [html, new Uint8Array(1000), new Uint8Array(1000)];
    expect(await codeOf(readPdfCapped(stream(chunks, (i) => read.push(i)), 1_000_000, cancel))).toBe("not_pdf");
    expect(read).toEqual([0]);
    expect(cancel).toHaveBeenCalled();
  });

  it("checks small files at the end", async () => {
    expect(await codeOf(readPdfCapped(stream([enc.encode("oi")])))).toBe("not_pdf");
    expect(await codeOf(readPdfCapped(stream([])))).toBe("not_pdf");
  });
});

describe("isHtmlType", () => {
  it("recognizes web pages", () => {
    expect(isHtmlType("text/html; charset=utf-8")).toBe(true);
    expect(isHtmlType("application/xhtml+xml")).toBe(true);
    expect(isHtmlType("application/pdf")).toBe(false);
    expect(isHtmlType("application/octet-stream")).toBe(false);
    expect(isHtmlType(undefined)).toBe(false);
  });
});

describe("pdfFileName", () => {
  it("uses Content-Disposition, then the URL", () => {
    const url = new URL("https://x.org/arquivos/Prova%20TJ%20Tipo%201.pdf?v=2");
    expect(pdfFileName(url)).toBe("Prova TJ Tipo 1.pdf");
    expect(pdfFileName(url, 'attachment; filename="caderno.pdf"')).toBe("caderno.pdf");
    expect(pdfFileName(url, "attachment; filename*=UTF-8''Gabarito%20Defini%C3%A7%C3%A3o.pdf")).toBe("Gabarito Definição.pdf");
  });

  it("adds .pdf, removes slashes and control characters, and caps the length", () => {
    expect(pdfFileName(new URL("https://x.org/download?id=3"))).toBe("download.pdf");
    expect(pdfFileName(new URL("https://x.org/"))).toBe("prova.pdf");
    expect(pdfFileName(new URL("https://x.org/a"), 'attachment; filename="../../etc\u0007.pdf"')).toBe("..-..-etc.pdf");
    expect(pdfFileName(new URL(`https://x.org/${"a".repeat(300)}.pdf`)).length).toBe(200);
  });
});
