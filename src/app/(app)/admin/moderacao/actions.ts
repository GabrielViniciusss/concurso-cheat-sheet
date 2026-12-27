"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { blockSchema } from "@/lib/forum/schemas";
import { expireProfileOfQuestion } from "@/lib/questions/profile-cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Every action checks the admin flag again; the database (is_admin() in RLS and triggers) checks it a third time.

async function requireAdmin() {
  const user = await requireUser();
  return user.isAdmin ? user : null;
}

function refresh() {
  revalidatePath("/admin/moderacao", "page");
  revalidatePath("/questoes/[id]/forum", "page");
  revalidatePath("/questoes/[id]", "page");
  revalidatePath("/forum/[postId]", "page");
  revalidatePath("/concursos/[id]/forum", "page");
}

/** Hide or show a post. Hiding also closes its open reports. */
export async function setPostHidden(postId: string, hidden: boolean): Promise<void> {
  if (!(await requireAdmin()) || !isUuid(postId)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("forum_posts").update({ status: hidden ? "hidden" : "visible" }).eq("id", postId);
  if (!error && hidden) {
    await supabase.from("forum_reports").update({ resolved_at: new Date().toISOString() }).eq("post_id", postId).is("resolved_at", null);
  }
  refresh();
}

export async function setPostPinned(postId: string, pinned: boolean): Promise<void> {
  if (!(await requireAdmin()) || !isUuid(postId)) return;
  const supabase = await createClient();
  await supabase.from("forum_posts").update({ pinned }).eq("id", postId).is("parent_id", null);
  refresh();
}

/** Deletes the post for good, with its replies, votes and reports. */
export async function deletePostForGood(postId: string): Promise<void> {
  if (!(await requireAdmin()) || !isUuid(postId)) return;
  const supabase = await createClient();
  await supabase.from("forum_posts").delete().eq("id", postId);
  refresh();
}

export async function resolveForumReports(postId: string): Promise<void> {
  if (!(await requireAdmin()) || !isUuid(postId)) return;
  const supabase = await createClient();
  await supabase.from("forum_reports").update({ resolved_at: new Date().toISOString() }).eq("post_id", postId).is("resolved_at", null);
  refresh();
}

/** Blocks a person from posting in the forum (they keep reading). */
export async function blockAuthor(userId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!admin || !isUuid(userId)) return { error: GENERIC_ERROR };
  if (userId === admin.id) return { error: "Você não pode bloquear a própria conta." };
  const parsed = blockSchema.safeParse({ reason: formData.get("reason") ?? "" });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("forum_blocks").insert({ user_id: userId, reason: parsed.data.reason, blocked_by: admin.id });
  if (error && error.code !== "23505") return { error: GENERIC_ERROR };
  refresh();
  return { success: "Conta bloqueada no fórum." };
}

export async function unblockAuthor(userId: string): Promise<void> {
  if (!(await requireAdmin()) || !isUuid(userId)) return;
  const supabase = await createClient();
  await supabase.from("forum_blocks").delete().eq("user_id", userId);
  refresh();
}

/**
 * Closes every open report of a question (RLS lets the admin read and resolve them). Accepting says the question
 * has a problem: it leaves the ranking for everyone. Dismissing keeps it counting (decision 0012).
 */
export async function resolveQuestionReports(questionId: string, accepted: boolean): Promise<void> {
  if (!(await requireAdmin()) || !isUuid(questionId)) return;
  const supabase = await createClient();
  await supabase
    .from("question_reports")
    .update({ resolved_at: new Date().toISOString(), accepted })
    .eq("question_id", questionId)
    .is("resolved_at", null);
  revalidatePath("/questoes/ranking");
  refresh();
}

/** Hides (or shows) a question in the bank, as the question page's admin button does. */
export async function setQuestionHidden(questionId: string, hidden: boolean): Promise<void> {
  if (!(await requireAdmin()) || !isUuid(questionId)) return;
  await createAdminClient().from("questions").update({ hidden }).eq("id", questionId);
  await expireProfileOfQuestion(questionId);
  revalidatePath("/questoes", "layout");
  refresh();
}

/**
 * Approves or rejects pending inéditas (decision 0014). The database function checks is_admin() again and only
 * touches pending ones. Approved: everyone sees it. Rejected: only whoever generated it, marked.
 */
export async function reviewIneditas(questionIds: string[], approve: boolean): Promise<void> {
  await setIneditaReview(questionIds, "pending", approve === true ? "approved" : "rejected");
}

/**
 * Revisits rejected inéditas: approves them after all, or sends them back to the queue. The database function only
 * touches the ones still rejected, so two admins acting at once do not undo each other.
 */
export async function reconsiderIneditas(questionIds: string[], approve: boolean): Promise<void> {
  await setIneditaReview(questionIds, "rejected", approve === true ? "approved" : "pending");
}

async function setIneditaReview(questionIds: string[], from: "pending" | "rejected", to: "approved" | "rejected" | "pending") {
  const ids = (Array.isArray(questionIds) ? questionIds : []).filter((id) => typeof id === "string" && isUuid(id)).slice(0, 200);
  if (!(await requireAdmin()) || !ids.length) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_inedita_review", { question_ids: ids, from_status: from, to_status: to });
  if (error) console.error("Reviewing inéditas failed", error.message);
  revalidatePath("/questoes", "layout");
  revalidatePath("/questoes/ranking");
  refresh();
}

/**
 * Accepts or rejects an own question proposed to the bank (decision 0016). The database function checks is_admin()
 * again, and refuses if the author changed the question since the admin opened it (`seenUpdatedAt`).
 */
export async function reviewProposal(questionId: string, seenUpdatedAt: string, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await requireAdmin()) || !isUuid(questionId) || Number.isNaN(Date.parse(seenUpdatedAt))) return { error: GENERIC_ERROR };
  const decision = formData.get("decision");
  if (decision !== "accept" && decision !== "reject") return { error: GENERIC_ERROR };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("review_question_proposal", {
    question_id: questionId,
    accept: decision === "accept",
    seen_updated_at: seenUpdatedAt,
  });
  if (error?.code === "40001") {
    refresh();
    return { error: "O autor mudou a questão depois que você abriu esta página. A versão nova está acima: confira antes de decidir." };
  }
  if (error) {
    console.error("Reviewing a proposed question failed", error.message);
    return { error: GENERIC_ERROR };
  }
  revalidatePath("/questoes", "layout");
  revalidatePath("/questoes/ranking");
  refresh();
  if (!data) return { error: "Esta proposta já foi revisada ou retirada." };
  return { success: decision === "accept" ? "Questão aceita no banco. O autor foi avisado." : "Proposta recusada. O autor foi avisado." };
}
