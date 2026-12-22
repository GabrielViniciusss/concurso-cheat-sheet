"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, keepValues, type FormState } from "@/lib/auth/schemas";
import { aiAvailable, AiError, aiErrorMessage } from "@/lib/ai";
import { isUuid } from "@/lib/exams/queries";
import { MaterialAiError, proposeImprovements, proposeMaterialFromSource } from "@/lib/materials/ai";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMaterial } from "@/lib/materials/queries";
import { editMaterialSchema, newMaterialSchema } from "@/lib/materials/schemas";
import { parseSectionList, formatSectionList } from "@/lib/materials/sections";
import { ownUploadedPdf, removeFile } from "@/lib/storage";
import type { Database } from "@/lib/supabase/database.types";

type MaterialInsert = Database["public"]["Tables"]["materials"]["Insert"];

async function linkToExam(materialId: string, userExamId: string | null | undefined) {
  if (!userExamId || !isUuid(userExamId)) return;
  const supabase = await createClient();
  await supabase.from("user_exam_materials").insert({ user_exam_id: userExamId, material_id: materialId });
}

export async function createMaterial(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = keepValues(formData, ["title", "content", "url"]);
  const parsed = newMaterialSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;

  if (form.kind === "pdf" && !(await ownUploadedPdf("materials", user.id, form.filePath))) {
    return { fieldErrors: { filePath: ["O PDF não foi encontrado. Envie o arquivo de novo."] }, values };
  }

  const supabase = await createClient();
  const row: MaterialInsert =
    form.kind === "pdf"
      ? { kind: form.kind, title: form.title, file_path: form.filePath, file_size: form.fileSize ?? null }
      : form.kind === "link"
        ? { kind: form.kind, title: form.title, url: form.url, content: form.content?.trim() ? form.content : null }
        : { kind: form.kind, title: form.title, content: form.content };
  const { data, error } = await supabase.from("materials").insert(row).select("id").single();
  if (error) return { error: GENERIC_ERROR, values };

  await linkToExam(data.id, formData.get("userExamId")?.toString());
  revalidatePath("/materiais");
  redirect(`/materiais/${data.id}?aviso=material-criado`);
}

export async function updateMaterial(materialId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const material = await getMaterial(materialId);
  if (!material) return { error: "Material não encontrado." };
  const values = keepValues(formData, ["title", "content", "url"]);
  const parsed = editMaterialSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;

  const supabase = await createClient();
  const patch: { title?: string; url?: string | null; content?: string | null } = {};
  if (form.title !== material.title) patch.title = form.title;
  if (material.kind === "link") {
    if (!form.url) return { fieldErrors: { url: ["Informe o link."] }, values };
    patch.url = form.url;
    patch.content = form.content?.trim() ? form.content : null;
  }
  if (Object.keys(patch).length > 0) {
    const { error } = await supabase.from("materials").update(patch).eq("id", materialId);
    if (error) return { error: GENERIC_ERROR, values };
  }

  const textual = material.kind === "markdown" || material.kind === "note";
  if (textual && form.content !== undefined && form.content !== material.content) {
    if (material.kind === "note" && form.content.trim() === "") return { fieldErrors: { content: ["Escreva a anotação."] }, values };
    const { error } = await supabase.rpc("save_material_version", { p_material_id: materialId, p_content: form.content });
    if (error) return { error: GENERIC_ERROR, values };
  }

  revalidatePath(`/materiais/${materialId}`);
  redirect(`/materiais/${materialId}?aviso=material-salvo`);
}

export async function restoreVersion(materialId: string, version: number): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("material_versions")
    .select("content")
    .eq("material_id", materialId)
    .eq("version", version)
    .maybeSingle();
  if (!data) redirect(`/materiais/${materialId}/historico`);
  await supabase.rpc("save_material_version", { p_material_id: materialId, p_content: data.content });
  revalidatePath(`/materiais/${materialId}`);
  redirect(`/materiais/${materialId}?aviso=versao-restaurada`);
}

export async function markReviewed(materialId: string): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("materials").update({ reviewed: true }).eq("id", materialId);
  revalidatePath(`/materiais/${materialId}`);
}

export async function deleteMaterial(materialId: string): Promise<void> {
  await requireUser();
  const material = await getMaterial(materialId);
  if (!material) redirect("/materiais");
  const supabase = await createClient();
  const { error } = await supabase.from("materials").delete().eq("id", materialId);
  if (!error && material.kind === "pdf") await removeFile("materials", material.file_path);
  revalidatePath("/materiais");
  redirect("/materiais?aviso=material-excluido");
}

// One material linked to several concursos is shared by all of them. An adapted copy
// keeps its origin and, when made from a concurso, takes the original's place there.
export async function copyMaterial(materialId: string, userExamId: string | null): Promise<void> {
  const user = await requireUser();
  const material = await getMaterial(materialId);
  if (!material) redirect("/materiais");
  const supabase = await createClient();

  let filePath: string | null = null;
  if (material.kind === "pdf" && material.file_path) {
    filePath = `${user.id}/${crypto.randomUUID()}.pdf`;
    const { error } = await supabase.storage.from("materials").copy(material.file_path, filePath);
    if (error) redirect(`/materiais/${materialId}`);
  }

  const { data, error } = await supabase
    .from("materials")
    .insert({
      kind: material.kind,
      title: `${material.title} (cópia)`.slice(0, 200),
      content: material.content,
      url: material.url,
      file_path: filePath,
      file_size: material.file_size,
      source_material_id: material.id,
      ai_generated: material.ai_generated,
      reviewed: material.reviewed,
    })
    .select("id")
    .single();
  if (error) redirect(`/materiais/${materialId}`);

  if (userExamId && isUuid(userExamId)) {
    await supabase.from("user_exam_materials").insert({ user_exam_id: userExamId, material_id: data.id });
    await supabase.from("user_exam_materials").delete().eq("user_exam_id", userExamId).eq("material_id", material.id);
  }
  revalidatePath("/materiais");
  redirect(`/materiais/${data.id}?aviso=copia-criada`);
}

export async function setExamLink(materialId: string, userExamId: string, linked: boolean, back: string): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  if (linked) await supabase.from("user_exam_materials").insert({ user_exam_id: userExamId, material_id: materialId });
  else await supabase.from("user_exam_materials").delete().eq("user_exam_id", userExamId).eq("material_id", materialId);
  revalidatePath(back);
  redirect(back);
}

// Form fields: exam:<user exam id> = "on" for linked concursos; topic:<topic id> = "on" and
// sections:<topic id> = "1, 3-5" for topics.
export async function saveLinks(materialId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const material = await getMaterial(materialId);
  if (!material) return { error: "Material não encontrado." };
  const supabase = await createClient();

  const wantedExams = new Set<string>();
  const wantedTopics = new Map<string, string | null>();
  const fieldErrors: Record<string, string[]> = {};
  for (const [key, value] of formData.entries()) {
    const [kind, id] = key.split(":");
    if (!id || !isUuid(id)) continue;
    if (kind === "exam" && value === "on") wantedExams.add(id);
    if (kind === "topic" && value === "on") {
      const raw = formData.get(`sections:${id}`)?.toString() ?? "";
      const numbers = parseSectionList(raw);
      if (numbers === null) fieldErrors[`sections:${id}`] = ["Use números e intervalos, como 1, 3-5."];
      wantedTopics.set(id, numbers && numbers.length ? formatSectionList(numbers) : null);
    }
  }
  if (Object.keys(fieldErrors).length) return { error: "Confira as seções marcadas em vermelho.", fieldErrors };

  const [examLinks, topicLinks] = await Promise.all([
    supabase.from("user_exam_materials").select("user_exam_id").eq("material_id", materialId),
    supabase.from("material_topics").select("topic_id, sections").eq("material_id", materialId),
  ]);
  if (examLinks.error || topicLinks.error) return { error: GENERIC_ERROR };

  const currentExams = new Set(examLinks.data.map((row) => row.user_exam_id));
  const addExams = [...wantedExams].filter((id) => !currentExams.has(id));
  const removeExams = [...currentExams].filter((id) => !wantedExams.has(id));
  const currentTopics = new Map(topicLinks.data.map((row) => [row.topic_id, row.sections]));
  const removeTopics = [...currentTopics.keys()].filter((id) => !wantedTopics.has(id));
  const insertTopics = [...wantedTopics].filter(([id]) => !currentTopics.has(id));
  const changedTopics = [...wantedTopics].filter(([id, sections]) => currentTopics.has(id) && currentTopics.get(id) !== sections);

  const results = await Promise.all([
    addExams.length ? supabase.from("user_exam_materials").insert(addExams.map((id) => ({ user_exam_id: id, material_id: materialId }))) : null,
    removeExams.length ? supabase.from("user_exam_materials").delete().eq("material_id", materialId).in("user_exam_id", removeExams) : null,
    removeTopics.length ? supabase.from("material_topics").delete().eq("material_id", materialId).in("topic_id", removeTopics) : null,
    insertTopics.length
      ? supabase.from("material_topics").insert(insertTopics.map(([topicId, sections]) => ({ material_id: materialId, topic_id: topicId, sections })))
      : null,
    ...changedTopics.map(([topicId, sections]) =>
      supabase.from("material_topics").update({ sections }).eq("material_id", materialId).eq("topic_id", topicId),
    ),
  ]);
  if (results.some((result) => result?.error)) return { error: GENERIC_ERROR };

  revalidatePath(`/materiais/${materialId}`);
  redirect(`/materiais/${materialId}?aviso=ligacoes-salvas`);
}

// AI on a material (spec §4.4) ----------------------------------------------------------------------------

export type AiFormState = { error?: string; done?: number };

async function runMaterialAi(materialId: string, work: (userId: string) => Promise<unknown>): Promise<AiFormState> {
  const user = await requireUser();
  if (!isUuid(materialId)) return { error: "Material não encontrado." };
  if (!aiAvailable()) return { error: "A IA não está configurada neste site." };
  try {
    await work(user.id);
  } catch (error) {
    if (error instanceof MaterialAiError) return { error: error.message };
    if (error instanceof AiError) return { error: aiErrorMessage(error) };
    console.error("material ai failed", error);
    return { error: "A IA não respondeu. Tente de novo em instantes." };
  }
  revalidatePath(`/materiais/${materialId}`);
  return { done: Date.now() };
}

export async function improveWithAi(materialId: string, _prev: AiFormState, formData: FormData): Promise<AiFormState> {
  const wish = String(formData.get("wish") ?? "").slice(0, 1000);
  return runMaterialAi(materialId, (userId) => proposeImprovements(userId, materialId, wish));
}

export async function materialFromSourceWithAi(materialId: string): Promise<AiFormState> {
  return runMaterialAi(materialId, (userId) => proposeMaterialFromSource(userId, materialId));
}

// Only the admin reviews or changes a global material (decision 0009).
export async function markGlobalReviewed(globalId: string, back: string): Promise<void> {
  const user = await requireUser();
  if (!user.isAdmin || !isUuid(globalId)) return;
  await createAdminClient().from("global_materials").update({ reviewed: true }).eq("id", globalId);
  await createAdminClient().from("materials").update({ reviewed: true }).eq("global_id", globalId);
  revalidatePath(back.startsWith("/") ? back : "/materiais");
}
