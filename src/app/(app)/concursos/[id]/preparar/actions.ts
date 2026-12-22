"use server";

import { revalidatePath } from "next/cache";
import { aiAvailable, aiErrorMessage } from "@/lib/ai";
import { requireUser } from "@/lib/auth/session";
import { getMyExam, isUuid } from "@/lib/exams/queries";
import { ensureGlobalMaterial } from "@/lib/materials/global";
import { acceptProposal, createProposal } from "@/lib/proposals/apply";
import { createClient } from "@/lib/supabase/server";

export type GenerateResult = { ok: true; title: string; reused: boolean } | { ok: false; error: string; skip?: boolean };

// One topic per call (the page loops): writes or reuses the global material and proposes linking it.
export async function generateTopicMaterial(userExamId: string, topicId: string): Promise<GenerateResult> {
  const user = await requireUser();
  if (!aiAvailable()) return { ok: false, error: "A IA não está configurada neste site." };
  if (!isUuid(userExamId) || !isUuid(topicId)) return { ok: false, error: "Tópico não encontrado.", skip: true };
  const exam = await getMyExam(userExamId);
  if (!exam) return { ok: false, error: "Concurso não encontrado.", skip: true };
  const supabase = await createClient();
  const { data: topic } = await supabase
    .from("edital_topics")
    .select("id, text, discipline, subject_id")
    .eq("id", topicId)
    .eq("role_id", exam.role.id)
    .maybeSingle();
  if (!topic) return { ok: false, error: "Tópico não encontrado.", skip: true };
  const { data: pending } = await supabase
    .from("ai_proposals")
    .select("id")
    .eq("status", "pending")
    .eq("kind", "material_global")
    .contains("payload", { topicIds: [topicId] })
    .limit(1);
  if (pending?.length) return { ok: false, error: "Já há uma proposta para este tópico.", skip: true };

  try {
    const global = await ensureGlobalMaterial(user.id, { id: topic.id, text: topic.text, discipline: topic.discipline, subjectId: topic.subject_id });
    await createProposal(userExamId, "material_global", global.title, `Material de ${topic.discipline} para o tópico “${topic.text.slice(0, 200)}”.`, {
      globalId: global.id,
      title: global.title,
      topicIds: [topic.id],
      reused: global.reused,
    });
    revalidatePath(`/concursos/${userExamId}/preparar`);
    return { ok: true, title: global.title, reused: global.reused };
  } catch (error) {
    console.error("topic material failed", error);
    return { ok: false, error: aiErrorMessage(error) };
  }
}

export async function acceptAllMaterials(userExamId: string): Promise<void> {
  const user = await requireUser();
  if (!isUuid(userExamId)) return;
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_proposals")
    .select("id")
    .eq("user_exam_id", userExamId)
    .eq("kind", "material_global")
    .eq("status", "pending")
    .limit(200);
  for (const proposal of data ?? []) {
    await acceptProposal(proposal.id, user.id).catch(() => null);
  }
  revalidatePath(`/concursos/${userExamId}`, "layout");
  revalidatePath("/materiais");
}
