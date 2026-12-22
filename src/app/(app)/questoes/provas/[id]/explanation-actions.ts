"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { getPriorExam } from "@/lib/questions/queries";
import { createClient } from "@/lib/supabase/server";

/** The explanation of a question under check (usually written by the AI), corrected or removed by the person. */
export async function saveExplanation(questionId: string, examId: string, formData: FormData) {
  await requireUser();
  if (!isUuid(questionId) || !isUuid(examId)) return;
  const exam = await getPriorExam(examId);
  if (!exam?.canEdit) return;
  const text = String(formData.get("explanation") ?? "").trim();
  if (text.length > 20_000) return;
  const supabase = await createClient();
  await supabase.from("questions").update({ explanation: text || null }).eq("id", questionId).eq("prior_exam_id", examId);
  revalidatePath(`/questoes/provas/${examId}`);
}
