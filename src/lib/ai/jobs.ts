import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";

// A job's state steers server writes (the shared edital cache, question edits), so people only read and delete
// their jobs; every insert and update goes through here, with the service role and always scoped to the caller.

type JobPatch = { status?: "running" | "done" | "failed"; step?: number; total_steps?: number; state?: unknown; error?: string | null };

export async function insertJob(userId: string, job: { kind: string; targetId?: string; totalSteps: number; state: unknown }) {
  const { data, error } = await createAdminClient()
    .from("ai_jobs")
    .insert({
      user_id: userId,
      kind: job.kind,
      target_id: job.targetId ?? null,
      total_steps: job.totalSteps,
      state: job.state as NonNullable<Json>,
    })
    .select("id, status, state, error, updated_at")
    .single();
  if (error || !data) return null;
  return data;
}

/** Updates the caller's job. With `ifUpdatedAt`, only if nobody touched it since it was read (a step's claim). */
export async function updateJob(userId: string, jobId: string, patch: JobPatch, options: { ifUpdatedAt?: string } = {}) {
  const { state, ...rest } = patch;
  let query = createAdminClient()
    .from("ai_jobs")
    .update({ ...rest, ...(state === undefined ? {} : { state: state as NonNullable<Json> }) })
    .eq("id", jobId)
    .eq("user_id", userId);
  if (options.ifUpdatedAt) query = query.eq("updated_at", options.ifUpdatedAt);
  const { data } = await query.select("id");
  return (data?.length ?? 0) > 0;
}
