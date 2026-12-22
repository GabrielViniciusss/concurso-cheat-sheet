import "server-only";

import { createHash } from "node:crypto";
import { matchSection, parseAnswerKey, type AnswerKeySection } from "@/lib/questions/extract/answer-key";
import { extractBooklet, type Extraction } from "@/lib/questions/extract/booklet";
import { pageText } from "@/lib/questions/extract/lines";
import { readPdf } from "@/lib/questions/extract/pdf";
import { answerFor } from "@/lib/questions/answer-for";
import { escapeMarkdown, isGenericHeading, tidyHeading } from "@/lib/questions/model";

export { answerFor };
import { createClient } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/supabase/database.types";

type QuestionInsert = Database["public"]["Tables"]["questions"]["Insert"];

export function sha256(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function downloadPdf(path: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("provas").download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

export type ParsedKey = { sections: AnswerKeySection[]; chosen: number };

export async function readAnswerKey(bytes: Uint8Array, booklet: { fileName: string; firstPage: string }): Promise<ParsedKey> {
  const sections = parseAnswerKey(await readPdf(bytes));
  return { sections, chosen: matchSection(sections, booklet) };
}

export async function readBooklet(bytes: Uint8Array) {
  const pages = await readPdf(bytes);
  const extraction = extractBooklet(pages);
  const firstPage = pageText(pages[0]).slice(0, 2000);
  return { extraction, firstPage };
}

/**
 * Writes what the extraction found as a prior exam in review: base texts first, then the questions pointing at
 * them, with the official answers of the chosen section. The FGV prints the matéria above each block: it becomes the
 * question's matéria (a suggestion the uploader confirms in bulk).
 */
export async function saveExtraction(examId: string, extraction: Extraction, section: AnswerKeySection | undefined) {
  const supabase = await createClient();

  const contextIds: string[] = [];
  if (extraction.contexts.length) {
    const { data, error } = await supabase
      .from("question_contexts")
      .insert(
        extraction.contexts.map((c, position) => ({
          prior_exam_id: examId,
          position,
          text: escapeMarkdown(c.text).slice(0, 30000),
          page: c.page,
          region: c.region as unknown as Json,
          has_figure: c.figure,
        })),
      )
      .select("id, position");
    if (error) throw error;
    for (const row of data) contextIds[row.position] = row.id;
  }

  const subjects = new Map<string, string | null>();
  for (const q of extraction.questions) {
    if (!q.section || subjects.has(q.section)) continue;
    if (extraction.format === "true_false" || isGenericHeading(q.section)) subjects.set(q.section, null);
    else {
      const { data } = await supabase.rpc("ensure_subject", { subject_name: tidyHeading(q.section) });
      subjects.set(q.section, data ?? null);
    }
  }

  const rows: QuestionInsert[] = extraction.questions.map((q) => {
    const { answer, status, missing } = answerFor(section, q.number);
    const flags = [...q.flags, ...(missing ? ["answer"] : [])];
    return {
      origin: "original",
      prior_exam_id: examId,
      number: q.number,
      format: q.format,
      statement: escapeMarkdown(q.statement || "(enunciado não encontrado)").slice(0, 20000),
      options: q.options.map((o) => ({ letter: o.letter, text: escapeMarkdown(o.text) })) as unknown as NonNullable<Json>,
      answer: q.format === "true_false" && answer && !["C", "E"].includes(answer) ? null : answer,
      status,
      subject_id: q.section ? (subjects.get(q.section) ?? null) : null,
      context_id: q.context === null ? null : (contextIds[q.context] ?? null),
      page: q.page,
      region: q.region as unknown as Json,
      has_figure: q.flags.includes("figure"),
      flags,
    };
  });
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await supabase.from("questions").insert(rows.slice(i, i + 100), { defaultToNull: false });
    if (error) throw error;
  }
}
