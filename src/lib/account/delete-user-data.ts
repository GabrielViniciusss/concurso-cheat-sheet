import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Private buckets keep each user's files under a "<user id>/" folder. Add new
// private buckets here so account deletion also removes their files.
export const PRIVATE_BUCKETS: string[] = [];

export async function deleteUserFiles(admin: SupabaseClient, userId: string): Promise<void> {
  for (const bucket of PRIVATE_BUCKETS) {
    await removeFolder(admin, bucket, userId);
  }
}

async function removeFolder(admin: SupabaseClient, bucket: string, prefix: string): Promise<void> {
  const storage = admin.storage.from(bucket);
  for (;;) {
    const { data, error } = await storage.list(prefix, { limit: 100 });
    if (error) throw error;
    if (!data || data.length === 0) return;

    const files = data.filter((item) => item.id !== null).map((item) => `${prefix}/${item.name}`);
    const folders = data.filter((item) => item.id === null).map((item) => `${prefix}/${item.name}`);

    for (const folder of folders) await removeFolder(admin, bucket, folder);
    if (files.length > 0) {
      const { error: removeError } = await storage.remove(files);
      if (removeError) throw removeError;
    }
    if (files.length === 0) return;
  }
}
