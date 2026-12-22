import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/exams/queries";
import type { Database } from "@/lib/supabase/database.types";

export type MaterialKind = Database["public"]["Enums"]["material_kind"];

export const MATERIAL_KINDS: Record<MaterialKind, { label: string; description: string }> = {
  markdown: { label: "Texto", description: "Material em Markdown, com índice, tabelas, código e fórmulas." },
  pdf: { label: "PDF", description: "Arquivo PDF de até 50 MB." },
  link: { label: "Link", description: "Página, vídeo ou arquivo de outro site." },
  note: { label: "Anotação", description: "Nota curta, sua." },
};

export type MaterialListItem = {
  id: string;
  kind: MaterialKind;
  title: string;
  updatedAt: string;
  reviewed: boolean;
  exams: { id: string; title: string }[];
};

type ListOptions = { query?: string; kind?: MaterialKind; userExamId?: string };

export async function listMaterials({ query, kind, userExamId }: ListOptions = {}): Promise<MaterialListItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("materials")
    .select(
      `id, kind, title, updated_at, reviewed,
       links:user_exam_materials${userExamId ? "!inner" : ""} ( user_exam_id, user_exam:user_exams ( exam:exams!user_exams_exam_id_fkey ( title ) ) )`,
    )
    .order("updated_at", { ascending: false })
    .limit(500);
  if (kind) request = request.eq("kind", kind);
  if (query) request = request.ilike("title", `%${query.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  if (userExamId) request = request.eq("links.user_exam_id", userExamId);
  const { data, error } = await request;
  if (error) throw error;

  type Link = { user_exam_id: string; user_exam: { exam: { title: string } | null } | null };
  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    updatedAt: row.updated_at,
    reviewed: row.reviewed,
    exams: ((row.links ?? []) as unknown as Link[]).map((link) => ({
      id: link.user_exam_id,
      title: link.user_exam?.exam?.title ?? "Concurso",
    })),
  }));
}

export async function getMaterial(id: string) {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("materials")
    .select(
      `id, kind, title, content, url, file_path, file_size, ai_generated, reviewed, current_version, updated_at, global_id,
       global:global_materials ( id, title, content, version, reviewed, updated_at ),
       source:source_material_id ( id, title ),
       links:user_exam_materials ( user_exam_id, user_exam:user_exams ( exam:exams!user_exams_exam_id_fkey ( title ) ) ),
       topics:material_topics ( sections, topic:edital_topics ( id, text, discipline ) )`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  type Link = { user_exam_id: string; user_exam: { exam: { title: string } | null } | null };
  const source = data.source as unknown as { id: string; title: string } | { id: string; title: string }[] | null;
  // A link to a global material reads the global text, version and review mark (decision 0009).
  const global = data.global as { id: string; title: string; content: string; version: number; reviewed: boolean; updated_at: string } | null;
  return {
    ...data,
    ...(global
      ? { content: global.content, current_version: global.version, reviewed: global.reviewed, updated_at: global.updated_at }
      : {}),
    global: global ? { id: global.id, title: global.title } : null,
    source: Array.isArray(source) ? (source[0] ?? null) : source,
    exams: ((data.links ?? []) as unknown as Link[]).map((link) => ({
      id: link.user_exam_id,
      title: link.user_exam?.exam?.title ?? "Concurso",
    })),
  };
}

export type MaterialDetail = NonNullable<Awaited<ReturnType<typeof getMaterial>>>;

export async function signedPdfUrl(bucket: "materials" | "editais", path: string, download?: string) {
  const supabase = await createClient();
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60, download ? { download } : undefined);
  return data?.signedUrl ?? null;
}

export async function getGlobalMaterial(id: string) {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("global_materials")
    .select("id, title, content, version, reviewed, updated_at, subject:subjects ( name )")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { data: link } = await supabase.from("materials").select("id").eq("global_id", id).maybeSingle();
  return { ...data, subject: (data.subject as { name: string } | null)?.name ?? null, myMaterialId: link?.id ?? null };
}
