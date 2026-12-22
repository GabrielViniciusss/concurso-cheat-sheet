import { ImportError } from "./errors";

/** Same limit as the browser upload (PdfUpload). */
export const MAX_PDF_BYTES = 50 * 1024 * 1024;

/** The PDF header may come after a little junk; the spec tolerates it within the first 1024 bytes. */
const HEADER_WINDOW = 1024;
const MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** Whether "%PDF-" starts within the first 1024 bytes. */
export function hasPdfHeader(bytes: Uint8Array) {
  const end = Math.min(bytes.length, HEADER_WINDOW) - MAGIC.length;
  for (let i = 0; i <= end; i++) {
    if (MAGIC.every((b, j) => bytes[i + j] === b)) return true;
  }
  return false;
}

/**
 * Reads a body up to `max` bytes, giving up as soon as it is too big or its start is not a PDF (an HTML login page
 * is not downloaded whole). `cancel` stops the underlying stream.
 */
export async function readPdfCapped(body: AsyncIterable<Uint8Array>, max = MAX_PDF_BYTES, cancel?: () => void): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  let checked = false;
  const fail = (code: "too_large" | "not_pdf") => {
    cancel?.();
    return new ImportError(code);
  };
  for await (const chunk of body) {
    size += chunk.length;
    if (size > max) throw fail("too_large");
    chunks.push(chunk);
    if (!checked && size >= HEADER_WINDOW) {
      if (!hasPdfHeader(concat(chunks, size))) throw fail("not_pdf");
      checked = true;
    }
  }
  const bytes = concat(chunks, size);
  if (!checked && !hasPdfHeader(bytes)) throw fail("not_pdf");
  return bytes;
}

function concat(chunks: Uint8Array[], size: number) {
  const out = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/** True when the server says the body is a web page (a login or landing page), not a file. */
export function isHtmlType(contentType: string | undefined | null) {
  return /^\s*(text\/html|application\/xhtml\+xml)/i.test(contentType ?? "");
}

/**
 * A file name for the stored PDF, from Content-Disposition or the URL's last segment. It matters: the answer key
 * reader uses the booklet's file name to pick the right section.
 */
export function pdfFileName(url: URL, disposition?: string | null) {
  let name = "";
  const star = disposition?.match(/filename\*\s*=\s*(?:UTF-8|ISO-8859-1)?''([^;]+)/i);
  const plain = disposition?.match(/filename\s*=\s*"?([^";]+)"?/i);
  try {
    if (star) name = decodeURIComponent(star[1].trim());
    else if (plain) name = plain[1].trim();
    else name = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() ?? "");
  } catch {
    name = url.pathname.split("/").filter(Boolean).pop() ?? "";
  }
  name = name
    .replace(/[\\/]/g, "-")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  if (!name) name = "prova";
  if (!/\.pdf$/i.test(name)) name = `${name}.pdf`;
  return name.length > 200 ? `${name.slice(0, 196)}.pdf` : name;
}
