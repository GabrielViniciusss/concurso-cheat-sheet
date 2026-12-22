import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Private buckets keep each user's files under a "<user id>/" folder. Add new
// private buckets here so account deletion also removes their files.
export const PRIVATE_BUCKETS: string[] = ["materials", "simulados"];

// Editais live in the uploader's folder too, but a public concurso may point at
// one: those stay, the rest go. Same for exam booklets and answer keys: a
// published prior exam belongs to the shared bank.
const EDITAIS_BUCKET = "editais";
const PROVAS_BUCKET = "provas";

export async function deleteUserFiles(admin: SupabaseClient, userId: string): Promise<void> {
  for (const bucket of PRIVATE_BUCKETS) {
    await removeFolder(admin, bucket, userId);
  }

  const { data: kept, error } = await admin
    .from("exams")
    .select("edital_path")
    .eq("is_public", true)
    .like("edital_path", `${userId}/%`);
  if (error) throw error;
  const keep = new Set((kept ?? []).map((row) => row.edital_path as string));
  await removeFolder(admin, EDITAIS_BUCKET, userId, keep);

  const { data: published, error: publishedError } = await admin
    .from("prior_exams")
    .select("booklet_path, answer_key_path")
    .eq("uploaded_by", userId)
    .eq("status", "published");
  if (publishedError) throw publishedError;
  const keepProvas = new Set(
    (published ?? []).flatMap((row) => [row.booklet_path, row.answer_key_path]).filter((p): p is string => !!p),
  );
  await removeFolder(admin, PROVAS_BUCKET, userId, keepProvas);
}

// Concursos typed in by hand stay private to their creator, so they leave with the account.
// Public ones survive with created_by set to null by the foreign key. Prior exams still
// being checked leave too; published ones stay in the bank with uploaded_by set to null.
export async function deletePrivateExams(admin: SupabaseClient, userId: string): Promise<void> {
  const { error } = await admin.from("exams").delete().eq("created_by", userId).eq("is_public", false);
  if (error) throw error;
  const review = await admin.from("prior_exams").delete().eq("uploaded_by", userId).eq("status", "review");
  if (review.error) throw review.error;
}

async function removeFolder(admin: SupabaseClient, bucket: string, prefix: string, keep?: Set<string>): Promise<void> {
  const storage = admin.storage.from(bucket);
  const files = (await listFiles(admin, bucket, prefix)).filter((path) => !keep?.has(path));
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await storage.remove(files.slice(i, i + 100));
    if (error) throw error;
  }
}

// Lists every file under prefix (recursively) before anything is removed, so paging stays stable.
async function listFiles(admin: SupabaseClient, bucket: string, prefix: string): Promise<string[]> {
  const storage = admin.storage.from(bucket);
  const found: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await storage.list(prefix, { limit: 100, offset });
    if (error) throw error;
    for (const item of data ?? []) {
      const path = `${prefix}/${item.name}`;
      if (item.id === null) found.push(...(await listFiles(admin, bucket, path)));
      else found.push(path);
    }
    if (!data || data.length < 100) return found;
  }
}
