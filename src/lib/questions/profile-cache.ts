import "server-only";

import { revalidateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";

// The banca profile's sample is cached per banca (src/lib/questions/profile-queries.ts). Every write that changes
// what the shared bank shows of a banca's published exams expires it here, so the next read computes it again.

export function bancaProfileTag(bancaId: string) {
  return `banca-profile:${bancaId}`;
}

/** No stale copy is served after this: the next read of the banca's profile waits for fresh data. */
export function expireBancaProfile(bancaId: string | null | undefined) {
  if (bancaId) revalidateTag(bancaProfileTag(bancaId), { expire: 0 });
}

/** After a change to an exam or its questions: only a published exam is in the profile. */
export function expireExamProfile(exam: { status: string; banca: { id: string } | null } | null | undefined) {
  if (exam?.status === "published") expireBancaProfile(exam.banca?.id);
}

/** For callers that only know the exam's id (the server reads its banca and status). */
export async function expireProfileOfExam(examId: string) {
  const { data } = await createAdminClient().from("prior_exams").select("banca_id, status").eq("id", examId).maybeSingle();
  if (data) expireExamProfile({ status: data.status, banca: { id: data.banca_id } });
}

/** For callers that only know a question's id: an original question of a published exam. */
export async function expireProfileOfQuestion(questionId: string) {
  const { data } = await createAdminClient()
    .from("questions")
    .select("exam:prior_exams ( banca_id, status )")
    .eq("id", questionId)
    .maybeSingle();
  const exam = data?.exam as { banca_id: string; status: string } | null | undefined;
  if (exam) expireExamProfile({ status: exam.status, banca: { id: exam.banca_id } });
}
