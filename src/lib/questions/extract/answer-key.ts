// Reads an official answer key (gabarito): grids of question numbers over answers, one grid per caderno, cargo or
// "tipo". FGV and Cebraspe print it the same way: a title, then rows "1 2 3 …" / "B D E …".

import { type Line, normalizeSpaces, type PdfPage, toLines } from "./lines";
import type { QuestionFormat } from "./booklet";

/** null = annulled. Multiple choice: "A"–"E"; true/false: "C" (certo) or "E" (errado). */
export type Answer = string | null;

export type AnswerKeySection = {
  title: string;
  /** Caderno code when printed (Cebraspe: 106_PF_CB2_01). */
  code: string | null;
  format: QuestionFormat;
  answers: Record<number, Answer>;
};

const ROW_LABEL = /^(item|itens|gabarito|quest[ãa]o|quest[õo]es|resposta|respostas)\s+/i;
const ANSWER_TOKEN = /^(A|B|C|D|E|X|\*|0|-|NULA|ANULADA)$/i;
const BOILERPLATE =
  /^(item|itens|gabarito|quest[ãa]o|obs\.?.*|\(\s*[x*]\s*\).*|p[áa]gina \d+ de \d+|gabaritos? (oficia(l|is)|definitivos?|preliminar(es)?).*|.*quest[ãa]o anulada.*|aplica[çc][ãa]o:.*)$/i;
const CODE = /\b\d{3}_[A-Z0-9]+(?:_[A-Z0-9]+)*_\d{2}\b/;

function cells(line: Line) {
  return normalizeSpaces(line.text.replace(ROW_LABEL, "")).split(" ");
}

function isNumberRow(line: Line) {
  const parts = cells(line);
  return parts.length >= 3 && parts.every((p) => /^\d{1,3}$/.test(p));
}

export function parseAnswerKey(pages: PdfPage[]): AnswerKeySection[] {
  // Keep headers: on a one-page key the title can sit in the top band. Read each page top to bottom.
  const lines = toLines(pages, { keepMargins: true });
  const byPage = new Map<number, Line[]>();
  for (const line of lines) byPage.set(line.page, [...(byPage.get(line.page) ?? []), line]);
  const repeated = repeatedTexts([...byPage.values()]);

  const sections: AnswerKeySection[] = [];
  for (const pageLines of byPage.values()) {
    const ordered = mergeRows(pageLines);
    let titleLines: string[] = [];
    let current: AnswerKeySection | null = null;
    for (let i = 0; i < ordered.length; i++) {
      const line = ordered[i];
      const next = ordered[i + 1];
      if (isNumberRow(line) && next) {
        const numbers = cells(line).map(Number);
        const answers = cells(next);
        if (answers.length === numbers.length && answers.every((a) => ANSWER_TOKEN.test(a))) {
          if (!current) {
            // The lines right above the grid name it; earlier ones are the exam's letterhead.
            const title = titleLines.slice(-3).join(" · ");
            current = { title, code: CODE.exec(title)?.[0] ?? null, format: "multiple_choice", answers: {} };
            sections.push(current);
            titleLines = [];
          }
          numbers.forEach((n, k) => {
            if (n === 0) return;
            const a = answers[k].toUpperCase();
            current!.answers[n] = /^(X|\*|NULA|ANULADA)$/.test(a) ? null : a === "0" || a === "-" ? null : a;
          });
          i++;
          continue;
        }
      }
      const text = normalizeSpaces(line.text);
      if (BOILERPLATE.test(text) || repeated.has(text) || /^[\d\s]+$/.test(text)) continue;
      // A line that is not part of a grid closes the section: what follows is the next title.
      current = null;
      titleLines.push(text);
    }
  }

  for (const section of sections) {
    const values = Object.values(section.answers).filter((a): a is string => a !== null);
    section.format = values.some((a) => /^[ABD]$/.test(a)) ? "multiple_choice" : "true_false";
    if (!section.code) section.code = CODE.exec(section.title)?.[0] ?? null;
  }
  return sections.filter((s) => Object.keys(s.answers).length > 0);
}

/** Top to bottom, joining pieces printed at the same height (a row label and its cells) into one line. */
function mergeRows(lines: Line[]): Line[] {
  const sorted = [...lines].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Line[][] = [];
  for (const line of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0].y - line.y) < 2) row.push(line);
    else rows.push([line]);
  }
  return rows.map((row) => {
    const parts = row.sort((a, b) => a.x - b.x);
    return { ...parts[0], text: parts.map((p) => p.text).join(" ") };
  });
}

/** Lines printed on every page (the exam's name, the date): not part of any section's title. */
function repeatedTexts(pages: Line[][]) {
  if (pages.length < 2) return new Set<string>();
  const counts = new Map<string, number>();
  for (const page of pages) {
    for (const text of new Set(page.map((l) => normalizeSpaces(l.text)))) counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, n]) => n >= Math.ceil(pages.length * 0.6)).map(([text]) => text));
}

const STOP_WORDS = new Set(["da", "de", "do", "das", "dos", "em", "na", "no", "para", "com", "por", "nivel", "prova", "cargo"]);

function words(text: string) {
  return new Set(
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1 && !STOP_WORDS.has(w)),
  );
}

/**
 * The section that best matches a booklet: by caderno code when both have one, otherwise by shared words between
 * the section title and the booklet's name and first page (cargo, área, "tipo 1"). The person confirms the choice.
 */
export function matchSection(sections: AnswerKeySection[], booklet: { fileName: string; firstPage: string }) {
  const code = CODE.exec(booklet.fileName)?.[0] ?? CODE.exec(booklet.firstPage)?.[0];
  if (code) {
    const exact = sections.findIndex((s) => s.code === code);
    if (exact >= 0) return exact;
  }
  // The file name and the cover's header name the prova; the instructions below them would only add noise.
  const target = words(`${booklet.fileName.replace(/\.pdf$/i, "").replace(/[-_]/g, " ")} ${booklet.firstPage.slice(0, 300)}`);
  const tipo = /tipo\s*(\d)|\bt0?(\d)\b/i.exec(`${booklet.fileName} ${booklet.firstPage.slice(0, 300)}`);
  let best = -1;
  let bestScore = 0;
  sections.forEach((section, i) => {
    const title = words(section.title);
    let score = 0;
    // Every word of the section title that the prova does not mention counts against it ("Tecnologia da
    // Informação" must not win over "Economia" just for being longer).
    for (const w of title) if (!/^tipo$|^\d$/.test(w)) score += target.has(w) ? 1 : -0.5;
    const sectionTipo = /tipo\s*(\d)/i.exec(section.title)?.[1];
    if (tipo && sectionTipo) score += sectionTipo === (tipo[1] ?? tipo[2]) ? 3 : -3;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}
