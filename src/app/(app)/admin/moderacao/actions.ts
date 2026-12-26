"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { blockSchema } from "@/lib/forum/schemas";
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
  revalidatePath("/questoes", "layout");
  refresh();
}
