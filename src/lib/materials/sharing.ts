import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { supabasePublicEnv, supabaseSecretKey } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";
import { escapeLike, type MaterialKind, type MaterialListItem } from "./queries";
import { exactEmailMatch } from "./share-model";

// Sharing a material with another account (spec §4.4). Shares live in material_shares (owner inserts, owner or
// recipient deletes); RLS lets the recipient read the material and its versions, never change them.

/**
 * The account with exactly this e-mail, or null. Uses the Auth admin API's user search (`filter`, a substring match
 * on the e-mail): supabase-js does not expose the parameter, so this calls the endpoint directly with the secret
 * key. Server only; the result never reaches the browser (the action answers with a neutral message).
 */
export async function findAccountIdByEmail(email: string): Promise<string | null> {
  const wanted = email.trim().toLowerCase();
  if (!wanted) return null;
  const { url } = supabasePublicEnv();
  const key = supabaseSecretKey();
  const response = await fetch(`${url}/auth/v1/admin/users?filter=${encodeURIComponent(wanted)}&page=1&per_page=50`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`auth admin search failed: ${response.status}`);
  const body = (await response.json()) as { users?: { id: string; email?: string | null }[] };
  return exactEmailMatch(body.users ?? [], wanted);
}

/** Display names (never e-mails) for these accounts. */
export async function displayNames(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.rpc("display_names", { user_ids: unique });
  return new Map((data ?? []).map((row) => [row.id, row.display_name]));
}

export type MaterialShare = { id: string; recipientId: string; name: string; createdAt: string };

/** Who the owner shared this material with. */
export async function listShares(materialId: string): Promise<MaterialShare[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("material_shares")
    .select("id, recipient_id, created_at")
    .eq("material_id", materialId)
    .eq("owner_id", user.id)
    .order("created_at")
    .limit(100);
  if (error) throw error;
  const names = await displayNames((data ?? []).map((row) => row.recipient_id));
  return (data ?? []).map((row) => ({
    id: row.id,
    recipientId: row.recipient_id,
    name: names.get(row.recipient_id) ?? "Conta sem nome",
    createdAt: row.created_at,
  }));
}

/** The share that lets this person read the material (null when it is theirs or not shared with them). */
export async function myShareOf(materialId: string): Promise<{ id: string; ownerId: string; ownerName: string } | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("material_shares")
    .select("id, owner_id")
    .eq("material_id", materialId)
    .eq("recipient_id", user.id)
    .maybeSingle();
  if (!data) return null;
  const names = await displayNames([data.owner_id]);
  return { id: data.id, ownerId: data.owner_id, ownerName: names.get(data.owner_id) ?? "Outra pessoa" };
}

type SharedOptions = { query?: string; kind?: MaterialKind };

/** Materials other people shared with me, newest share first. */
export async function listSharedWithMe({ query, kind }: SharedOptions = {}): Promise<MaterialListItem[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = await createClient();
  let request = supabase
    .from("material_shares")
    .select("owner_id, created_at, material:materials!inner ( id, kind, title, updated_at, reviewed )")
    .eq("recipient_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (kind) request = request.eq("material.kind", kind);
  if (query) request = request.ilike("material.title", `%${escapeLike(query)}%`);
  const { data, error } = await request;
  if (error) throw error;
  const rows = (data ?? []).flatMap((row) => (row.material ? [{ ownerId: row.owner_id, material: row.material }] : []));
  const names = await displayNames(rows.map((row) => row.ownerId));
  return rows.map(({ ownerId, material }) => ({
    id: material.id,
    kind: material.kind,
    title: material.title,
    updatedAt: material.updated_at,
    reviewed: material.reviewed,
    exams: [],
    sharedBy: names.get(ownerId) ?? "Outra pessoa",
  }));
}

/**
 * Copies a shared PDF into the recipient's own folder. Storage RLS keeps the owner's folder closed to the recipient,
 * so the admin client copies, and only after the caller confirmed through RLS that this person can read the
 * material (getMaterial with their own session) and that the file sits in its owner's folder.
 */
export async function copySharedPdf(sourcePath: string, recipientId: string): Promise<string | null> {
  const target = `${recipientId}/${crypto.randomUUID()}.pdf`;
  const { error } = await createAdminClient().storage.from("materials").copy(sourcePath, target);
  return error ? null : target;
}
