import { parseSections } from "./sections";

// Pure helpers for materials written by the AI.

/** Same as SQL public.fold_text: the reuse key of a global material's topic. */
export function foldKey(text: string) {
  return text
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .slice(0, 2000);
}

/** Cleans the AI's Markdown (code fences around the whole answer, text before the title) and checks it has sections. */
export function materialFromAi(raw: string, fallbackTitle: string): { title: string; content: string } | null {
  let text = raw.trim();
  const fenced = /^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/i.exec(text);
  if (fenced) text = fenced[1].trim();
  const start = text.search(/^# /m);
  if (start > 0) text = text.slice(start);
  const sections = parseSections(text).filter((s) => s.number && !s.number.includes("."));
  if (sections.length < 2) return null;
  const heading = /^# (.+)$/m.exec(text)?.[1]?.trim();
  const title = (heading || fallbackTitle).replace(/[*_`]/g, "").slice(0, 200).trim() || fallbackTitle.slice(0, 200);
  return { title, content: `${text.slice(0, 500_000).trimEnd()}\n` };
}
