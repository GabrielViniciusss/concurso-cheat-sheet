import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

// Removes PDFs that were uploaded from a form that was never saved (nothing references them)
// and are older than a day, so a form being filled right now is never touched.
export async function removeOrphanUploads(
  admin: SupabaseClient<Database>,
): Promise<{ removed: number; staleJobs: number; retiredTopics: number }> {
  // AI readings abandoned for a month first, so their files count as orphans below.
  const stale = await admin.rpc("delete_stale_ai_jobs", { max_age: "30 days" });
  if (stale.error) throw stale.error;
  // Retired edital topics go when their last link goes (trigger); this catches a link removed mid-retirement.
  const retired = await admin.rpc("delete_unlinked_retired_topics", {});
  if (retired.error) throw retired.error;
  const { data, error } = await admin.rpc("orphan_uploads", { min_age: "24 hours", max_rows: 1000 });
  if (error) throw error;

  const byBucket = new Map<string, string[]>();
  for (const row of data ?? []) byBucket.set(row.bucket_id, [...(byBucket.get(row.bucket_id) ?? []), row.name]);

  let removed = 0;
  for (const [bucket, names] of byBucket) {
    for (let i = 0; i < names.length; i += 100) {
      const { data: gone, error: removeError } = await admin.storage.from(bucket).remove(names.slice(i, i + 100));
      if (removeError) throw removeError;
      removed += gone?.length ?? 0;
    }
  }
  return { removed, staleJobs: stale.data ?? 0, retiredTopics: retired.data ?? 0 };
}
