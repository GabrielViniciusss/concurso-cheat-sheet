// Splits an exam booklet into questions. The text is copied from the PDF, never rewritten: these functions only
// decide where each question, alternative and base text starts and ends.

import { bodySize, joinLines, type Line, linesToMarkdown, type PdfPage, toLines } from "./lines";

export type QuestionFormat = "multiple_choice" | "true_false";
export type ExtractionFlag = "options" | "short" | "figure";

/** Part of a page, in PDF units (origin at the bottom left), to show next to a question that has a figure. */
export type Region = { page: number; x0: number; x1: number; top: number; bottom: number };

export type ExtractedQuestion = {
  number: number;
  format: QuestionFormat;
  /** Heading printed before the question (usually the matéria), as a hint for classification. */
  section: string | null;
  /** Index into `contexts`: the base text the question depends on (Cebraspe items). */
  context: number | null;
  statement: string;
  options: { letter: string; text: string }[];
  page: number;
  region: Region;
  flags: ExtractionFlag[];
};

export type ExtractedContext = { text: string; page: number; region: Region; figure: boolean };

export type Extraction = {
  format: QuestionFormat;
  questions: ExtractedQuestion[];
  contexts: ExtractedContext[];
  /** Numbers skipped in the sequence: probably lost in the extraction. */
  missing: number[];
  /** Pages with images and no text: scanned, need OCR. */
  scannedPages: number[];
};

const FIGURE_REFERENCE =
  /\b(figura|imagem|gr[áa]fico|tabela|quadro|charge|tirinha|mapa|diagrama|esquema)\b[^.]{0,40}\b(a seguir|abaixo|acima|seguinte|apresentad|mostrad|ilustrad|precedente)/i;
// Formatting the text layer does not carry (underline, bold): the reader needs to see the page.
const FORMATTING_REFERENCE = /\b(sublinhad[oa]s?|grifad[oa]s?|destacad[oa]s? (no|na|em) (texto|trecho|negrito)|em negrito|em it[áa]lico)\b/i;
const OPTION_START = /^\(([A-E])\)\s*(.*)$/;
const LETTERS = ["A", "B", "C", "D", "E"];

type Anchor = { index: number; owner: { kind: "question" | "context"; at: number } };

/** Picks the parser by the booklet's own wording: Cebraspe items are judged CERTO/ERRADO. */
export function detectFormat(lines: Line[]): QuestionFormat {
  const text = lines
    .slice(0, 400)
    .map((l) => l.text)
    .join(" ");
  const options = lines.filter((l) => OPTION_START.test(l.text)).length;
  if (/julgue (os|o) (itens|item)|CERTO.{0,80}ERRADO/i.test(text) && options < 8) return "true_false";
  return "multiple_choice";
}

export function extractBooklet(pages: PdfPage[], format?: QuestionFormat): Extraction {
  const lines = toLines(pages);
  const chosen = format ?? detectFormat(lines);
  const parsed = chosen === "true_false" ? parseTrueFalse(lines) : parseMultipleChoice(lines);
  const { questions, contexts } = parsed;

  for (const owner of imageOwners(pages, lines, parsed.anchors)) {
    if (owner.kind === "question") questions[owner.at].flags.push("figure");
    else contexts[owner.at].figure = true;
  }
  for (const q of questions) {
    const context = q.context === null ? null : contexts[q.context];
    if (context?.figure && !q.flags.includes("figure")) q.flags.push("figure");
    const text = `${context?.text ?? ""} ${q.statement}`;
    if (!q.flags.includes("figure") && (FIGURE_REFERENCE.test(text) || FORMATTING_REFERENCE.test(text))) {
      q.flags.push("figure");
    }
  }
  for (const c of contexts) if (!c.figure && FIGURE_REFERENCE.test(c.text)) c.figure = true;

  return {
    format: chosen,
    questions,
    contexts,
    missing: missingNumbers(questions.map((q) => q.number)),
    scannedPages: pages.filter((p) => p.images.length > 0 && !p.items.some((i) => i.str.trim())).map((p) => p.number),
  };
}

function missingNumbers(numbers: number[]) {
  if (!numbers.length) return [];
  const seen = new Set(numbers);
  const out: number[] = [];
  for (let n = numbers[0]; n <= numbers[numbers.length - 1]; n++) if (!seen.has(n)) out.push(n);
  return out;
}

/** Each image belongs to the last question (or base text) that started before it in reading order. */
function imageOwners(pages: PdfPage[], lines: Line[], anchors: Anchor[]) {
  const owners: Anchor["owner"][] = [];
  for (const page of pages) {
    for (const image of page.images) {
      const cx = (image.x0 + image.x1) / 2;
      const cy = (image.y0 + image.y1) / 2;
      // Logos in the running header and footer, or under all of a column's text, belong to no question.
      if (cy > page.height * 0.925 || cy < page.height * 0.065) continue;
      const column = lines.filter((l) => l.page === page.number && cx >= l.colLeft - 10 && cx <= l.colRight + 10);
      if (column.length && column.every((l) => l.y > cy)) continue;
      let index = -1;
      let lastOnPage = -1;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.page < page.number) continue;
        if (line.page > page.number) {
          if (index < 0) index = lastOnPage >= 0 ? lastOnPage + 1 : i;
          break;
        }
        lastOnPage = i;
        const sameColumn = cx >= line.colLeft - 10 && cx <= line.colRight + 10;
        if (sameColumn && line.y < cy) {
          index = i;
          break;
        }
      }
      if (index < 0) index = lastOnPage >= 0 ? lastOnPage + 1 : lines.length;
      let owner: Anchor | null = null;
      for (const anchor of anchors) if (anchor.index < index) owner = anchor;
      if (owner) owners.push(owner.owner);
    }
  }
  return owners;
}

/** From the anchor line down to the next anchor in the same column, or to the column's last line. */
function regionFrom(lines: Line[], start: number, anchors: number[]): Region {
  const first = lines[start];
  const sameColumn = (l: Line) => l.page === first.page && l.colLeft === first.colLeft;
  const next = anchors.find((i) => i > start && sameColumn(lines[i]));
  let bottom = first.y;
  for (let i = start; i < lines.length && sameColumn(lines[i]); i++) {
    if (next !== undefined && i >= next) break;
    bottom = Math.min(bottom, lines[i].y);
  }
  return {
    page: first.page,
    x0: Math.max(0, first.colLeft - 6),
    x1: first.colRight + 6,
    top: first.y + first.size * 1.4,
    bottom: Math.max(0, bottom - first.size * 0.6),
  };
}

function isHeading(line: Line, body: number) {
  return line.size >= body * 1.3 || /^-{2,}.+-{2,}$/.test(line.text);
}

function cleanHeading(text: string) {
  return text.replace(/^-+\s*|\s*-+$/g, "").trim() || null;
}

function withText(line: Line, text: string): Line {
  return { ...line, text };
}

type Parsed = { questions: ExtractedQuestion[]; contexts: ExtractedContext[]; anchors: Anchor[] };

/** FGV and similar: the number alone on a line, the stem, then (A) to (E). */
export function parseMultipleChoice(lines: Line[]): Parsed {
  const body = bodySize(lines);
  const questions: ExtractedQuestion[] = [];
  const starts: number[] = [];
  type Draft = { q: ExtractedQuestion; stem: Line[]; options: Line[][] };
  let draft: Draft | null = null;
  let heading: string[] = [];
  let lastWasHeading = false;
  let section: string | null = null;

  const finish = () => {
    if (!draft) return;
    const { q, stem, options } = draft;
    q.statement = linesToMarkdown(stem);
    q.options = options.map((parts, i) => ({ letter: LETTERS[i], text: joinLines(parts.map((l) => l.text)) }));
    if (q.options.length < 4 && !q.flags.includes("options")) q.flags.push("options");
    if (q.statement.length < 15) q.flags.push("short");
    questions.push(q);
    draft = null;
  };

  lines.forEach((line, index) => {
    const previous = draft ? draft.q.number : questions.length ? questions[questions.length - 1].number : 0;
    if (/^\d{1,3}$/.test(line.text) && Number(line.text) === previous + 1) {
      finish();
      starts.push(index);
      draft = {
        q: {
          number: previous + 1,
          format: "multiple_choice",
          section,
          context: null,
          statement: "",
          options: [],
          page: line.page,
          region: { page: line.page, x0: 0, x1: 0, top: 0, bottom: 0 },
          flags: [],
        },
        stem: [],
        options: [],
      };
      lastWasHeading = false;
      return;
    }
    if (isHeading(line, body)) {
      heading = lastWasHeading ? [...heading, line.text] : [line.text];
      section = cleanHeading(joinLines(heading));
      lastWasHeading = true;
      // A heading ends the current question: what follows belongs to the next one.
      finish();
      starts.push(index);
      return;
    }
    lastWasHeading = false;
    if (!draft) return;
    const option = OPTION_START.exec(line.text);
    const expectedLetter = LETTERS[draft.options.length];
    const repeatedLetter = option && draft.options.length > 0 && option[1] === LETTERS[draft.options.length - 1];
    if (option && (option[1] === expectedLetter || (repeatedLetter && expectedLetter))) {
      // A letter printed twice is a typo in the booklet: keep the alternative, in position, and ask for review.
      if (option[1] !== expectedLetter && !draft.q.flags.includes("options")) draft.q.flags.push("options");
      draft.options.push([withText(line, option[2])]);
    }
    else if (draft.options.length) draft.options[draft.options.length - 1].push(line);
    else draft.stem.push(line);
  });
  finish();

  // Headings are boundaries for regions but own nothing.
  const questionStarts = starts.filter((i) => /^\d{1,3}$/.test(lines[i].text));
  questions.forEach((q, at) => (q.region = regionFrom(lines, questionStarts[at], starts)));
  return {
    questions,
    contexts: [],
    anchors: questionStarts.map((index, at) => ({ index, owner: { kind: "question", at } })),
  };
}

/**
 * Cebraspe: numbered items judged CERTO or ERRADO, each tied to the base text and command that precede it. Item
 * lines are indented past the number; base-text lines start at the column edge (or at a paragraph indent), which
 * is how an item's end is told apart from the next base text.
 */
export function parseTrueFalse(lines: Line[]): Parsed {
  const body = bodySize(lines);
  const questions: ExtractedQuestion[] = [];
  const contexts: ExtractedContext[] = [];
  const anchors: Anchor[] = [];
  const boundaries: number[] = [];
  let pending: { line: Line; index: number }[] = [];
  let item: { q: ExtractedQuestion; parts: Line[]; indent: number } | null = null;
  let section: string | null = null;
  let currentContext: number | null = null;

  const finish = () => {
    if (!item) return;
    item.q.statement = linesToMarkdown(item.parts);
    if (item.q.statement.length < 15) item.q.flags.push("short");
    questions.push(item.q);
    item = null;
  };

  lines.forEach((line, index) => {
    if (/^(espa[çc]o livre|rascunho)$/i.test(line.text)) return;
    const last = item ? item.q.number : questions.length ? questions[questions.length - 1].number : null;
    const [first, second] = line.tokens;
    const number = first && /^\d{1,3}$/.test(first.str.trim()) ? Number(first.str) : null;
    const startsItem =
      number !== null &&
      second !== undefined &&
      second.x - first.x >= 8 &&
      first.x - line.colLeft < 6 &&
      (last === null ? number <= 200 : number === last + 1);

    if (startsItem) {
      finish();
      if (pending.length) {
        const at = contexts.length;
        contexts.push({
          text: linesToMarkdown(
            pending.map((p) => p.line),
            12,
          ),
          page: pending[0].line.page,
          region: { page: 0, x0: 0, x1: 0, top: 0, bottom: 0 },
          figure: false,
        });
        anchors.push({ index: pending[0].index, owner: { kind: "context", at } });
        boundaries.push(pending[0].index);
        currentContext = at;
        pending = [];
      }
      anchors.push({ index, owner: { kind: "question", at: questions.length } });
      boundaries.push(index);
      item = {
        q: {
          number: number!,
          format: "true_false",
          section,
          context: currentContext,
          statement: "",
          options: [],
          page: line.page,
          region: { page: line.page, x0: 0, x1: 0, top: 0, bottom: 0 },
          flags: [],
        },
        parts: [withText(line, line.text.replace(/^\s*\d{1,3}\s*/, ""))],
        indent: second.x - line.colLeft,
      };
      return;
    }
    if (isHeading(line, body)) {
      // Headings separate blocks: the cover instructions before them are not a base text.
      finish();
      pending = [];
      currentContext = null;
      boundaries.push(index);
      const text = cleanHeading(line.text);
      if (text && !/^prova objetiva$/i.test(text)) section = text;
      return;
    }
    if (item && Math.abs(line.x - line.colLeft - item.indent) <= 3) {
      item.parts.push(line);
      return;
    }
    finish();
    pending.push({ line, index });
  });
  finish();

  for (const anchor of anchors) {
    const region = regionFrom(lines, anchor.index, boundaries);
    if (anchor.owner.kind === "question") questions[anchor.owner.at].region = region;
    else contexts[anchor.owner.at].region = region;
  }
  return { questions, contexts, anchors };
}
