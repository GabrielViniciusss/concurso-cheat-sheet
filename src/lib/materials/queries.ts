import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { ownerFolderOf } from "./share-model";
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
  /** Display name of the owner, for a material someone shared with me. */
  sharedBy?: string;
};

type ListOptions = { query?: string; kind?: MaterialKind; userExamId?: string };

export const escapeLike = (text: string) => text.replace(/[%_\\]/g, (c) => `\\${c}`);

// Only the person's own materials: since stage 8 RLS also lets a recipient read materials shared with them
// (listSharedWithMe lists those apart), so every list that means "mine" filters by owner.
export async function listMaterials({ query, kind, userExamId }: ListOptions = {}): Promise<MaterialListItem[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = await createClient();
  let request = supabase
    .from("materials")
    .select(
      `id, kind, title, updated_at, reviewed,
       links:user_exam_materials${userExamId ? "!inner" : ""} ( user_exam_id, user_exam:user_exams ( exam:exams!user_exams_exam_id_fkey ( title ) ) )`,
    )
    .eq("owner_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(500);
  if (kind) request = request.eq("kind", kind);
  if (query) request = request.ilike("title", `%${escapeLike(query)}%`);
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

/**
 * A material the person can read: their own or one shared with them (RLS decides). `isOwner` tells which; every
 * page or action that changes the material, links it or reads its links must use getOwnMaterial instead.
 */
export async function getMaterial(id: string) {
  if (!isUuid(id)) return null;
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("materials")
    .select(
      `id, owner_id, kind, title, content, url, file_path, file_size, ai_generated, reviewed, current_version, updated_at, global_id,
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
    isOwner: data.owner_id === user.id,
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

/** The material only if it is the person's own (null for one shared with them). */
export async function getOwnMaterial(id: string) {
  const material = await getMaterial(id);
  return material?.isOwner ? material : null;
}

/**
 * Signed URL for a material's PDF. The owner signs with their own session (Storage RLS: own folder). A recipient
 * cannot read the owner's folder, so the admin client signs a short URL, only for a material that RLS already let
 * this person read (it came from getMaterial) and only for a file inside its owner's folder.
 */
export async function materialPdfUrl(material: Pick<MaterialDetail, "isOwner" | "owner_id" | "file_path" | "title">, download?: boolean) {
  if (!material.file_path) return null;
  const options = download ? { download: `${material.title}.pdf` } : undefined;
  if (material.isOwner) {
    const supabase = await createClient();
    const { data } = await supabase.storage.from("materials").createSignedUrl(material.file_path, 60 * 60, options);
    return data?.signedUrl ?? null;
  }
  if (ownerFolderOf(material.file_path) !== material.owner_id) return null;
  const { data } = await createAdminClient().storage.from("materials").createSignedUrl(material.file_path, 15 * 60, options);
  return data?.signedUrl ?? null;
}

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
  const user = await getCurrentUser();
  // Only the person's own link row: a link row someone shared with them is also readable now.
  const { data: link } = user
    ? await supabase.from("materials").select("id").eq("global_id", id).eq("owner_id", user.id).maybeSingle()
    : { data: null };
  return { ...data, subject: (data.subject as { name: string } | null)?.name ?? null, myMaterialId: link?.id ?? null };
}
