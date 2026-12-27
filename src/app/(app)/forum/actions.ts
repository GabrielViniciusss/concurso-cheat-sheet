"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { BLOCKED_MESSAGE, forumErrorMessage, postHref } from "@/lib/forum/model";
import { editSchema, postSchema, reasonSchema, topicSchema } from "@/lib/forum/schemas";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** FormState plus where the new post lives, so the form can point at it. */
export type ForumFormState = FormState & { href?: string; postId?: string };

function refresh() {
  revalidatePath("/questoes/[id]/forum", "page");
  revalidatePath("/questoes/[id]", "page");
  revalidatePath("/forum/[postId]", "page");
  revalidatePath("/concursos/[id]/forum", "page");
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function blocked(supabase: Supabase, userId: string) {
  const { data } = await supabase.from("forum_blocks").select("user_id").eq("user_id", userId).maybeSingle();
  return !!data;
}

/** A new discussion in a question's forum (only questions of the shared bank have one). */
export async function createQuestionPost(questionId: string, _prev: ForumFormState, formData: FormData): Promise<ForumFormState> {
  const user = await requireUser();
  if (!isUuid(questionId)) return { error: GENERIC_ERROR };
  const parsed = postSchema.safeParse({ body: formData.get("body") ?? "" });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: { body: String(formData.get("body") ?? "") } };
  const supabase = await createClient();
  if (await blocked(supabase, user.id)) return { error: BLOCKED_MESSAGE };
  const { data, error } = await supabase.from("forum_posts").insert({ question_id: questionId, body: parsed.data.body }).select("id").single();
  if (error) return { error: forumErrorMessage(error), values: { body: parsed.data.body } };
  refresh();
  return { success: "Publicado.", postId: data.id, href: postHref({ id: data.id, parentId: null, questionId }) };
}

/** A new topic in a catalog concurso's forum; opens the topic page. */
export async function createTopic(examId: string, _prev: ForumFormState, formData: FormData): Promise<ForumFormState> {
  const user = await requireUser();
  if (!isUuid(examId)) return { error: GENERIC_ERROR };
  const raw = { title: String(formData.get("title") ?? ""), roleId: String(formData.get("roleId") ?? ""), body: String(formData.get("body") ?? "") };
  const parsed = topicSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: raw };
  const supabase = await createClient();
  if (await blocked(supabase, user.id)) return { error: BLOCKED_MESSAGE, values: raw };
  if (parsed.data.roleId) {
    const { data: role } = await supabase.from("exam_roles").select("id").eq("id", parsed.data.roleId).eq("exam_id", examId).maybeSingle();
    if (!role) return { fieldErrors: { roleId: ["Escolha um cargo deste concurso."] }, values: raw };
  }
  const { data, error } = await supabase
    .from("forum_posts")
    .insert({ exam_id: examId, title: parsed.data.title, role_id: parsed.data.roleId || null, body: parsed.data.body })
    .select("id")
    .single();
  if (error) return { error: forumErrorMessage(error), values: raw };
  refresh();
  redirect(`/forum/${data.id}`);
}

/** A reply; a reply to a reply hangs on the same root (the database does it). */
export async function replyToPost(parentId: string, _prev: ForumFormState, formData: FormData): Promise<ForumFormState> {
  const user = await requireUser();
  if (!isUuid(parentId)) return { error: GENERIC_ERROR };
  const parsed = postSchema.safeParse({ body: formData.get("body") ?? "" });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: { body: String(formData.get("body") ?? "") } };
  const supabase = await createClient();
  if (await blocked(supabase, user.id)) return { error: BLOCKED_MESSAGE };
  const { data, error } = await supabase
    .from("forum_posts")
    .insert({ parent_id: parentId, body: parsed.data.body })
    .select("id, parent_id, question_id")
    .single();
  if (error) return { error: forumErrorMessage(error), values: { body: parsed.data.body } };
  refresh();
  return { success: "Resposta publicada.", postId: data.id, href: postHref({ id: data.id, parentId: data.parent_id, questionId: data.question_id }) };
}

/** The author edits the text (and the title of a topic); the post shows "editado". */
export async function editPost(postId: string, _prev: ForumFormState, formData: FormData): Promise<ForumFormState> {
  await requireUser();
  if (!isUuid(postId)) return { error: GENERIC_ERROR };
  const title = formData.get("title");
  const raw = { body: String(formData.get("body") ?? ""), ...(typeof title === "string" ? { title } : {}) };
  const parsed = editSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: raw };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("forum_posts")
    .update({ body: parsed.data.body, ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}) })
    .eq("id", postId)
    .select("id");
  if (error) return { error: forumErrorMessage(error), values: raw };
  if (!data.length) return { error: "Só quem escreveu pode editar esta publicação.", values: raw };
  refresh();
  return { success: "Alterações salvas." };
}

/** The author deletes (the text goes away; the replies stay). */
export async function deletePost(postId: string): Promise<{ error?: string }> {
  await requireUser();
  if (!isUuid(postId)) return { error: GENERIC_ERROR };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("forum_posts")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", postId)
    .is("deleted_at", null)
    .select("id");
  if (error) return { error: forumErrorMessage(error) };
  if (!data.length) return { error: "Só quem escreveu pode apagar esta publicação." };
  refresh();
  return {};
}

/** "Útil": once per person, never on one's own post. */
export async function setUseful(postId: string, useful: boolean): Promise<{ error?: string }> {
  const user = await requireUser();
  if (!isUuid(postId)) return { error: GENERIC_ERROR };
  const supabase = await createClient();
  const { error } = useful
    ? await supabase.from("forum_votes").insert({ post_id: postId })
    : await supabase.from("forum_votes").delete().eq("post_id", postId).eq("user_id", user.id);
  if (error && error.code !== "23505") return { error: error.code === "42501" ? "Não dá para marcar esta publicação como útil." : GENERIC_ERROR };
  refresh();
  return {};
}

/** Anyone reports a post; the admin sees it in /admin/moderacao. */
export async function reportPost(postId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  if (!isUuid(postId)) return { error: GENERIC_ERROR };
  const raw = { reason: String(formData.get("reason") ?? "") };
  const parsed = reasonSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: raw };
  const supabase = await createClient();
  const { error } = await supabase.from("forum_reports").insert({ post_id: postId, reason: parsed.data.reason });
  if (error?.code === "23505") return { success: "Você já denunciou esta publicação; ela está com a moderação." };
  if (error) return { error: GENERIC_ERROR, values: raw };
  return { success: "Denúncia enviada. A moderação vai olhar." };
}

/**
 * A saved doubt goes to the question's forum with the "resposta da IA" mark. The person may edit the text first.
 * Only doubts of the person (RLS) about questions of the shared bank. The post goes in with the person's session
 * (RLS, block and rate limit as usual); only the server sets the mark (no grant on ai_answer), with the service role.
 */
export async function publishDoubt(doubtId: string, _prev: ForumFormState, formData: FormData): Promise<ForumFormState> {
  const user = await requireUser();
  if (!isUuid(doubtId)) return { error: GENERIC_ERROR };
  const parsed = postSchema.safeParse({ body: formData.get("body") ?? "" });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: { body: String(formData.get("body") ?? "") } };
  const supabase = await createClient();
  const { data: doubt } = await supabase.from("saved_doubts").select("question_id, question:questions ( owner_id )").eq("id", doubtId).maybeSingle();
  const question = doubt?.question as unknown as { owner_id: string | null } | null;
  if (!doubt || !question) return { error: "Dúvida não encontrada." };
  if (question.owner_id !== null) return { error: "Só questões do banco compartilhado têm fórum." };
  if (await blocked(supabase, user.id)) return { error: BLOCKED_MESSAGE };
  const { data, error } = await supabase
    .from("forum_posts")
    .insert({ question_id: doubt.question_id, body: parsed.data.body })
    .select("id")
    .single();
  if (error) return { error: forumErrorMessage(error), values: { body: parsed.data.body } };
  const marked = await createAdminClient().from("forum_posts").update({ ai_answer: true }).eq("id", data.id).eq("author_id", user.id);
  if (marked.error) console.error("Marking a published doubt as an AI answer failed", marked.error.message);
  refresh();
  return { success: "Publicado no fórum da questão.", postId: data.id, href: postHref({ id: data.id, parentId: null, questionId: doubt.question_id }) };
}
