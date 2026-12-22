import "server-only";
import { createClient } from "@/lib/supabase/server";

export const PDF_MAX_BYTES = 50 * 1024 * 1024;

// Uploaded straight from the browser into "<user id>/<uuid>.pdf"; the action only gets the path,
// so check it really is the caller's and that the file is there.
export async function ownUploadedPdf(bucket: "materials" | "editais" | "provas", userId: string, path: string | null) {
  if (!path) return false;
  const match = new RegExp(`^${userId}/([0-9a-f-]{36})\\.pdf$`).exec(path);
  if (!match) return false;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(bucket).list(userId, { search: `${match[1]}.pdf`, limit: 1 });
  return !error && (data?.length ?? 0) > 0;
}

export async function removeFile(bucket: "materials" | "editais" | "provas", path: string | null | undefined) {
  if (!path) return;
  const supabase = await createClient();
  await supabase.storage.from(bucket).remove([path]);
}
