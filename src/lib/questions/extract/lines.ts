// Turns the positioned text of a PDF into lines. Pure: the PDF reading itself lives in pdf.ts.

export type PdfItem = { str: string; x: number; y: number; w: number; size: number; eol: boolean };
/** A rectangle in PDF units (origin at the bottom left). */
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type PdfPage = { number: number; width: number; height: number; items: PdfItem[]; images: Box[] };

export type Token = { str: string; x: number; right: number };
export type Line = {
  page: number;
  text: string;
  /** x of the first visible character, in PDF units. */
  x: number;
  /** x where the last visible character ends. */
  right: number;
  y: number;
  size: number;
  /** 0 = left half of the page, 1 = right half. */
  col: 0 | 1;
  /** Edges of the text in the same page and column: let parsers read indentation and short lines. */
  colLeft: number;
  colRight: number;
  tokens: Token[];
};

const MARGIN_BAND = 0.14;

/** Running headers and footers: the same text (page numbers aside) near the top or bottom of most pages. */
function runningLineKeys(pages: { height: number; lines: Line[] }[]) {
  const counts = new Map<string, number>();
  for (const page of pages) {
    const keys = new Set(
      page.lines
        // Only lines with words: a question number alone at the top of a column is not a header.
        .filter((l) => /\p{L}{2}/u.test(l.text))
        .filter((l) => l.y > page.height * (1 - MARGIN_BAND) || l.y < page.height * MARGIN_BAND)
        .map((l) => marginKey(l.text)),
    );
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const needed = Math.max(2, Math.ceil(pages.length * 0.5));
  return new Set([...counts].filter(([, n]) => n >= needed).map(([key]) => key));
}

function marginKey(text: string) {
  return text.replace(/\d+/g, "#").toLowerCase();
}

/** Lines in reading order (the PDF's own content order), without the running header and footer. */
export function toLines(pages: PdfPage[], options: { keepMargins?: boolean } = {}): Line[] {
  const perPage: { height: number; width: number; lines: Line[] }[] = [];
  for (const page of pages) {
    const pageLines: Line[] = [];
    let current: { tokens: Token[]; text: string; y: number; size: number } | null = null;
    const flush = () => {
      if (current && current.text.trim()) {
        const first = current.tokens[0];
        pageLines.push({
          page: page.number,
          text: normalizeSpaces(current.text),
          x: first.x,
          right: Math.max(...current.tokens.map((t) => t.right)),
          y: current.y,
          size: current.size,
          col: first.x < page.width / 2 ? 0 : 1,
          colLeft: 0,
          colRight: 0,
          tokens: current.tokens,
        });
      }
      current = null;
    };
    for (const item of page.items) {
      const visible = item.str.trim() !== "";
      if (current && visible && Math.abs(item.y - current.y) > Math.max(item.size, current.size) * 0.5) flush();
      if (!current) {
        if (!visible) continue;
        current = { tokens: [], text: "", y: item.y, size: 0 };
      }
      current.text += item.str;
      if (visible) {
        current.tokens.push({ str: item.str, x: item.x, right: item.x + item.w });
        current.size = Math.max(current.size, item.size);
      }
      if (item.eol) flush();
    }
    flush();

    perPage.push({ height: page.height, width: page.width, lines: pageLines });
  }

  const running = options.keepMargins ? new Set<string>() : runningLineKeys(perPage);
  const lines: Line[] = [];
  for (const page of perPage) {
    const kept = page.lines.filter((l) => {
      const inMargin = l.y > page.height * (1 - MARGIN_BAND) || l.y < page.height * MARGIN_BAND;
      if (!inMargin) return true;
      if (running.has(marginKey(l.text))) return false;
      // A bare page number at the bottom.
      return !(l.y < page.height * 0.06 && /^\d{1,3}$/.test(l.text));
    });
    const left: [number, number] = [Infinity, Infinity];
    const right: [number, number] = [0, 0];
    for (const l of kept) {
      left[l.col] = Math.min(left[l.col], l.x);
      right[l.col] = Math.max(right[l.col], l.right);
    }
    for (const l of kept) {
      l.colLeft = left[l.col];
      l.colRight = right[l.col];
    }
    lines.push(...kept);
  }
  return lines;
}

// Symbol-font bullets come through as private-use characters.
const PRIVATE_BULLETS = /[\uf0a7\uf0b7\uf0d8\uf06e\uf0fc\uf076]/g;

export function normalizeSpaces(text: string) {
  return text.replace(PRIVATE_BULLETS, "•").replace(/[\u00a0\s]+/g, " ").trim();
}

/** The most common font size, weighted by characters: the size of the body text. */
export function bodySize(lines: Line[]) {
  const weight = new Map<number, number>();
  for (const l of lines) {
    const key = Math.round(l.size);
    weight.set(key, (weight.get(key) ?? 0) + l.text.length);
  }
  let best = 0;
  let bestWeight = -1;
  for (const [size, w] of weight) {
    if (w > bestWeight) {
      best = size;
      bestWeight = w;
    }
  }
  return best;
}

const LIST_START = /^(?:(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\s*[.)–-]\s|[a-z]\)\s|[•▪–]\s)/;

/** A line that stops well before the column edge and closes a sentence ends its paragraph. */
export function endsParagraph(line: Pick<Line, "text" | "right" | "colLeft" | "colRight">) {
  const width = line.colRight - line.colLeft;
  return width > 0 && line.colRight - line.right > width * 0.12 && /[.:;?!”")]$/.test(line.text);
}

/**
 * Joins wrapped lines into Markdown paragraphs: a new one after a short line that closes a sentence, at each list
 * item (I., a), •) and, when `indent` is given, at each indented first line.
 */
export function linesToMarkdown(lines: Line[], indent?: number) {
  const paragraphs: string[][] = [];
  let close = true;
  for (const line of lines) {
    const indented = indent !== undefined && line.x - line.colLeft > indent;
    if (close || LIST_START.test(line.text) || indented) paragraphs.push([line.text]);
    else paragraphs[paragraphs.length - 1].push(line.text);
    close = endsParagraph(line);
  }
  return paragraphs.map(joinLines).filter(Boolean).join("\n\n");
}

/**
 * Joins wrapped lines into one paragraph. A line that ends in a hyphen joins without a space: the bancas break
 * lines only at real hyphens ("conhecê-" + "la"), never in the middle of a syllable.
 */
export function joinLines(parts: string[]) {
  let out = "";
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    if (!out) out = part;
    else if (/\S[-‐]$/.test(out)) out += part;
    else out += ` ${part}`;
  }
  return out;
}

/**
 * The text of a page in reading order, gluing pieces printed side by side: small caps come as separate items
 * ("E" + "CONOMIA"), which a plain join would split into two words.
 */
export function pageText(page: PdfPage | undefined) {
  if (!page) return "";
  let text = "";
  let prev: PdfItem | null = null;
  for (const item of page.items) {
    if (!item.str) continue;
    const sameLine = prev && Math.abs(prev.y - item.y) < Math.max(2, item.size * 0.4);
    const touching = sameLine && item.x - (prev!.x + prev!.w) < item.size * 0.2;
    text += prev === null ? item.str : touching ? item.str : ` ${item.str}`;
    prev = item;
  }
  return text.replace(/\s+/g, " ").trim();
}
