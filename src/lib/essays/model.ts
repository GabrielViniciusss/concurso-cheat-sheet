import { z } from "zod";
import { formatDuration, type ExamRules } from "@/lib/exams/rules";

// Discursiva (spec §4.7): pure rules shared by the pages, the actions and the AI module.

/**
 * Characters that fit on one line of a handwritten answer sheet ("folha de texto definitivo"). Brazilian answer
 * sheets have 30 lines of ~17 cm; handwriting averages 60–70 characters per line, so 65 is the middle. The estimate
 * wraps whole words, and each paragraph starts on a new line with an indent (PARAGRAPH_INDENT characters).
 */
export const CHARS_PER_LINE = 65;
export const PARAGRAPH_INDENT = 4;
export const MAX_TEXT = 30_000;

export function countWords(text: string): number {
  const words = text.trim().match(/[\p{L}\p{N}]+(?:[-'’.,][\p{L}\p{N}]+)*/gu);
  return words?.length ?? 0;
}

/** Lines the text would take on the answer sheet. Blank lines are not counted: they are not used on the sheet. */
export function estimateLines(text: string, perLine = CHARS_PER_LINE): number {
  let lines = 0;
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    lines++;
    let used = PARAGRAPH_INDENT;
    let empty = true;
    for (const word of words) {
      let length = word.length;
      if (used + (empty ? length : length + 1) <= perLine) {
        used += empty ? length : length + 1;
        empty = false;
        continue;
      }
      if (!empty) {
        lines++;
        used = 0;
      }
      // A word longer than what is left of an empty line breaks across lines.
      while (used + length > perLine) {
        length -= perLine - used;
        lines++;
        used = 0;
      }
      used += length;
      empty = false;
    }
  }
  return lines;
}

export type LineStatus = "short" | "ok" | "long" | null;

export function lineStatus(lines: number, min: number | null, max: number | null): LineStatus {
  if (min === null && max === null) return null;
  if (min !== null && lines < min) return "short";
  if (max !== null && lines > max) return "long";
  return "ok";
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function formatScore(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(round2(value));
}

export function scoreLabel(total: number, max: number): string {
  return `${formatScore(total)} de ${formatScore(max)}`;
}

export function scorePercent(total: number, max: number): number | null {
  return max > 0 ? Math.round((total / max) * 100) : null;
}

/** "12:05" or "1:02:05". */
export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

/** Minutes between start and submission, for the history ("47 min", "1 h 05 min"). */
export function formatMinutes(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

// Espelho: what the corrector looks for, with the points of each criterion.
export const rubricItemSchema = z.object({
  criterio: z.string().trim().min(1, "Dê um nome ao critério.").max(200, "Use até 200 caracteres no critério."),
  pontos: z.coerce.number({ error: "Informe os pontos." }).min(0, "Pontos não podem ser negativos.").max(1000, "Até 1000 pontos."),
  descricao: z.string().trim().max(2000, "Use até 2000 caracteres na descrição.").default(""),
});
export const rubricSchema = z.array(rubricItemSchema).max(20, "Até 20 critérios.");
export type RubricItem = z.infer<typeof rubricItemSchema>;
export type Rubric = RubricItem[];

export function readRubric(value: unknown): Rubric | null {
  const parsed = rubricSchema.safeParse(value);
  return parsed.success && parsed.data.length ? parsed.data : null;
}

export const rubricTotal = (rubric: Rubric) => round2(rubric.reduce((sum, item) => sum + item.pontos, 0));

// What the AI answers when correcting. Limits are checked here, never trusted from the model.
export const aiCorrectionSchema = z.object({
  criterios: z
    .array(
      z.object({
        criterio: z.string().max(300),
        nota: z.number(),
        max: z.number(),
        comentario: z.string().max(4000),
      }),
    )
    .min(1)
    .max(20),
  melhorar: z
    .array(z.object({ trecho: z.string().max(1500).describe("Cópia literal de um trecho do texto"), sugestao: z.string().max(2000) }))
    .max(12),
  resumo: z.string().max(4000),
});
export type AiCorrection = z.infer<typeof aiCorrectionSchema>;

export const correctionSchema = z.object({
  total: z.number(),
  max: z.number(),
  criterios: z.array(z.object({ criterio: z.string(), nota: z.number(), max: z.number(), comentario: z.string() })),
  melhorar: z.array(z.object({ trecho: z.string(), sugestao: z.string() })),
  resumo: z.string(),
});
export type Correction = z.infer<typeof correctionSchema>;

export function readCorrection(value: unknown): Correction | null {
  const parsed = correctionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const clamp = (n: number, min: number, max: number) => (Number.isFinite(n) ? Math.min(Math.max(n, min), max) : min);

/**
 * Turns the model's answer into the stored correction. With an espelho, criteria follow it (same order, its points
 * as the max); without one, the model's criteria are kept and, when the theme has a max score, scaled to it.
 * Every score is clamped to its criterion's max.
 */
export function normalizeCorrection(raw: AiCorrection, { rubric, maxScore }: { rubric: Rubric | null; maxScore: number | null }): Correction {
  let criterios: Correction["criterios"];
  if (rubric) {
    criterios = rubric.map((item, i) => {
      const key = item.criterio.toLowerCase();
      const found = raw.criterios.find((c) => c.criterio.trim().toLowerCase() === key) ?? raw.criterios[i];
      const max = item.pontos;
      return {
        criterio: item.criterio,
        max,
        nota: found ? round2(clamp(found.nota, 0, max)) : 0,
        comentario: found?.comentario.trim() || "Sem avaliação neste critério.",
      };
    });
  } else {
    criterios = raw.criterios.map((c) => {
      const max = Math.max(0, Number.isFinite(c.max) ? c.max : 0);
      return { criterio: c.criterio.trim() || "Critério", max: round2(max), nota: round2(clamp(c.nota, 0, max)), comentario: c.comentario.trim() };
    });
    const sum = criterios.reduce((s, c) => s + c.max, 0);
    if (maxScore !== null && maxScore > 0 && sum > 0 && Math.abs(sum - maxScore) > 0.01) {
      const factor = maxScore / sum;
      criterios = criterios.map((c) => ({ ...c, max: round2(c.max * factor), nota: round2(c.nota * factor) }));
    }
  }
  const melhorar = raw.melhorar
    .map((m) => ({ trecho: m.trecho.trim(), sugestao: m.sugestao.trim() }))
    .filter((m) => m.sugestao);
  return {
    total: round2(criterios.reduce((s, c) => s + c.nota, 0)),
    max: round2(criterios.reduce((s, c) => s + c.max, 0)),
    criterios,
    melhorar,
    resumo: raw.resumo.trim(),
  };
}

// A theme written by the AI, shown for the person to save or discard.
export const aiThemeSchema = z.object({
  titulo: z.string().trim().min(1).max(200),
  enunciado: z.string().trim().min(1).max(20_000).describe("Textos de apoio e o comando, em Markdown"),
  linhas_min: z.number().int().min(1).max(200).nullable(),
  linhas_max: z.number().int().min(1).max(200).nullable(),
  nota_max: z.number().min(0).max(1000).nullable(),
  espelho: z
    .array(z.object({ criterio: z.string().trim().min(1).max(200), pontos: z.number().min(0).max(1000), descricao: z.string().trim().max(2000) }))
    .min(1)
    .max(20),
});
export type AiTheme = z.infer<typeof aiThemeSchema>;

/** Lines in order (min ≤ max) and espelho points matching the max score when both exist. */
export function normalizeTheme(theme: AiTheme): AiTheme {
  let { linhas_min: min, linhas_max: max } = theme;
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  let espelho = theme.espelho;
  const sum = espelho.reduce((s, c) => s + c.pontos, 0);
  if (theme.nota_max !== null && theme.nota_max > 0 && sum > 0 && Math.abs(sum - theme.nota_max) > 0.01) {
    const factor = theme.nota_max / sum;
    espelho = espelho.map((c) => ({ ...c, pontos: round2(c.pontos * factor) }));
  }
  return { ...theme, linhas_min: min, linhas_max: max, espelho };
}

const optionalInt = (label: string) =>
  z.preprocess(
    (v) => (v === "" || v === undefined || v === null ? null : v),
    z.coerce.number({ error: `${label}: use um número.` }).int(`${label}: use um número inteiro.`).min(1, `${label}: pelo menos 1.`).max(200, `${label}: até 200.`).nullable(),
  );

// The theme form (manual, edit, and saving an AI theme).
export const promptFormSchema = z
  .object({
    title: z.string().trim().min(1, "Dê um título ao tema.").max(200, "Use até 200 caracteres."),
    statement: z.string().trim().min(1, "Escreva o comando da questão.").max(20_000, "Use até 20.000 caracteres."),
    min_lines: optionalInt("Mínimo de linhas"),
    max_lines: optionalInt("Máximo de linhas"),
    max_score: z.preprocess(
      (v) => (v === "" || v === undefined || v === null ? null : v),
      z.coerce.number({ error: "Use um número." }).min(0, "A nota não pode ser negativa.").max(1000, "Nota até 1000.").nullable(),
    ),
    rubric: rubricSchema,
  })
  .refine((v) => v.min_lines === null || v.max_lines === null || v.min_lines <= v.max_lines, {
    error: "O mínimo de linhas não pode passar do máximo.",
    path: ["min_lines"],
  });
export type PromptForm = z.infer<typeof promptFormSchema>;

/** Rubric rows from the form's hidden JSON field; blank rows are dropped. */
export function rubricFromField(value: FormDataEntryValue | null): unknown {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const rows = JSON.parse(value);
    if (!Array.isArray(rows)) return [];
    return rows.filter((row) => row && (String(row.criterio ?? "").trim() || String(row.descricao ?? "").trim()));
  } catch {
    return [];
  }
}

/**
 * Wraps text that goes into a prompt as data. Anything that could close the tag is neutralized, so the person's
 * text (or a base text) cannot end the block and speak as instructions.
 */
export function asData(tag: string, text: string): string {
  const safe = text.replace(new RegExp(`<(\\s*/?\\s*)${tag}`, "gi"), "‹$1" + tag);
  return `<${tag}>\n${safe}\n</${tag}>`;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Where a quoted passage is in the text, ignoring differences in spaces and case. */
export function findQuote(text: string, quote: string): { start: number; end: number } | null {
  const parts = quote
    .trim()
    .replace(/^["“'‘]+|["”'’.…]+$/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0 || parts.join(" ").length < 3) return null;
  const match = new RegExp(parts.map(escapeRegex).join("\\s+"), "iu").exec(text);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

export type Segment = { text: string; mark: number | null };

/** The text split into plain and highlighted pieces; mark = index of the passage in `quotes`. Overlaps are skipped. */
export function highlightSegments(text: string, quotes: string[]): Segment[] {
  const ranges = quotes
    .map((q, i) => ({ ...findQuote(text, q), i }))
    .filter((r): r is { start: number; end: number; i: number } => typeof r.start === "number")
    .sort((a, b) => a.start - b.start);
  const out: Segment[] = [];
  let at = 0;
  for (const r of ranges) {
    if (r.start < at) continue;
    if (r.start > at) out.push({ text: text.slice(at, r.start), mark: null });
    out.push({ text: text.slice(r.start, r.end), mark: r.i });
    at = r.end;
  }
  if (at < text.length) out.push({ text: text.slice(at), mark: null });
  return out;
}

/** Seconds between start and submission (or now, while writing). */
export function elapsedSeconds(startedAt: string, until: string | number): number {
  const end = typeof until === "number" ? until : Date.parse(until);
  return Math.max(0, Math.floor((end - Date.parse(startedAt)) / 1000));
}

/** The edital's discursive format, as a hint next to the theme form. */
export function rulesHint(rules: ExamRules): string | undefined {
  const d = rules.discursive;
  const parts = [
    d?.lines ? `até ${d.lines} linhas` : null,
    d?.maxScore != null ? `nota máxima ${formatScore(d.maxScore)}` : null,
    rules.durationMinutes ? `prova inteira em ${formatDuration(rules.durationMinutes)}` : null,
  ].filter(Boolean);
  return parts.length ? `Pelo edital: ${parts.join(", ")}.` : undefined;
}
