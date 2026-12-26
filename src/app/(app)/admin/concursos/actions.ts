"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import type { FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { catalogDuplicateKey, catalogMatches, publishExam } from "@/lib/exams/catalog";
import { isUuid } from "@/lib/exams/queries";
import { formatDateTime } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Private concursos seen by the admin (decision 0013). Every action checks the admin flag again; the database checks
// it a third time (RLS on exams and requests; admin_private_exams() returns nothing to anyone else).

const NOT_ADMIN = "Só a administração faz isso.";

function refresh() {
  revalidatePath("/admin/concursos");
  revalidatePath("/radar");
  revalidatePath("/radar/pedidos");
}

/** "Publicar": same effect as approving a catalog request (and approves the pending one, if any). */
export async function publishPrivateExam(examId: string): Promise<FormState> {
  const user = await requireUser();
  if (!user.isAdmin) return { error: NOT_ADMIN };
  if (!isUuid(examId)) return { error: GENERIC_ERROR };

  const supabase = await createClient();
  const exam = await supabase.from("exams").select("id, is_public").eq("id", examId).maybeSingle();
  if (!exam.data) return { error: "Concurso não encontrado." };
  if (exam.data.is_public) return { error: "Este concurso já está no catálogo." };

  const published = await publishExam(examId, "Publicado pela administração.");
  if (!published.ok) return { error: GENERIC_ERROR };
  refresh();
  return {
    success: published.synced
      ? "Concurso publicado no catálogo e já aparece no Radar (se as inscrições ainda estiverem abertas)."
      : "Concurso publicado no catálogo. O Radar atualiza na próxima sincronização.",
  };
}

/**
 * "Avisar para entrar no do catálogo": a notice to the creator of a private copy, pointing to the join page of the
 * catalog concurso it duplicates. The dedupe key makes a second click a no-op.
 */
export async function notifyCatalogDuplicate(examId: string, catalogExamId: string): Promise<FormState> {
  const user = await requireUser();
  if (!user.isAdmin) return { error: NOT_ADMIN };
  if (!isUuid(examId) || !isUuid(catalogExamId)) return { error: GENERIC_ERROR };

  const supabase = await createClient();
  const exam = await supabase.from("exams").select("id, title, created_by, is_public").eq("id", examId).maybeSingle();
  if (!exam.data || exam.data.is_public) return { error: "Concurso privado não encontrado." };
  if (!exam.data.created_by) return { error: "A conta que cadastrou este concurso não existe mais." };
  const match = (await catalogMatches(examId)).find((row) => row.id === catalogExamId);
  if (!match) return { error: "Este concurso não parece mais com o do catálogo." };

  const admin = createAdminClient();
  const dedupe = catalogDuplicateKey(examId, catalogExamId);
  const sent = await admin.from("notifications").select("created_at").eq("user_id", exam.data.created_by).eq("dedupe_key", dedupe).maybeSingle();
  if (sent.data) return { success: `Já avisado em ${formatDateTime(sent.data.created_at, user.timezone)}.` };

  const { error } = await admin.rpc("notify", {
    p_user: exam.data.created_by,
    p_kind: "catalog_duplicate",
    p_title: `“${match.title}” já está no catálogo`,
    p_body: `Você cadastrou “${exam.data.title}” só para você. Entre no do catálogo para ter o fórum do concurso e os avisos de retificação. Sua cópia continua até você apagá-la.`,
    p_href: `/radar/entrar/${catalogExamId}`,
    p_dedupe: dedupe,
  });
  if (error) return { error: GENERIC_ERROR };
  refresh();
  return { success: "Aviso enviado para quem cadastrou." };
}
