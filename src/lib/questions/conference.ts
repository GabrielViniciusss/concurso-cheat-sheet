// The prior exam conference (/questoes/provas/[id]): its views and the classification shown in the list. Pure: the
// page filters with it on the server and the list keeps a batch classification on the client without reloading.
// Only type imports: the list's client components load it.

import type { FormState } from "@/lib/auth/schemas";

// "Está certa" clears all of these, the AI's disagreement with the answer key included (AI_DIVERGENCE_FLAG).
export const DOUBTS = ["options", "short", "figure", "ai_divergence"];

/** The batch form's id: the checkboxes beside each question join it through the `form` attribute. */
export const CLASSIFY_FORM = "classify-form";

export const VIEWS = {
  todas: "Todas",
  conferir: "Para conferir",
  "sem-gabarito": "Sem gabarito",
  "sem-materia": "Sem matéria",
} as const;
export type View = keyof typeof VIEWS;

export function isView(value: unknown): value is View {
  return typeof value === "string" && Object.keys(VIEWS).includes(value);
}

export function inView(q: { flags: string[]; subject: unknown }, view: View) {
  if (view === "conferir") return q.flags.some((f) => DOUBTS.includes(f));
  if (view === "sem-gabarito") return q.flags.includes("answer");
  if (view === "sem-materia") return !q.subject;
  return true;
}

/** What the batch classification changes in a question, by name, as the list shows it. */
export type Classification = { subject: string | null; topic: string | null; difficulty: number | null };
export type ClassifiedRow = Classification & { id: string };

/** The batch action's answer: on a conference, the classified questions as they are now. */
export type ClassifyState = FormState & { classified?: ClassifiedRow[] };

/** The list's classification after a batch: rows the action returned replace the ones the page rendered. */
export function applyClassified(values: Record<string, Classification>, rows: ClassifiedRow[]) {
  const next = { ...values };
  for (const { id, ...classification } of rows) if (id in next) next[id] = classification;
  return next;
}

export function unclassifiedCount(values: Record<string, Classification>) {
  return Object.values(values).filter((v) => !v.subject).length;
}
