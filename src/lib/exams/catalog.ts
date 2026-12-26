import "server-only";
import { cache } from "react";
import { catalogSource } from "@/lib/radar/sources/catalog";
import { syncRadar } from "@/lib/radar/sync";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// The shared catalog seen from private concursos (decisions 0006 and 0013): publishing one, and finding the catalog
// concurso a private copy duplicates.

export type CatalogMatch = { id: string; title: string; organization: string | null; sameEdital: boolean };

/**
 * Catalog concursos that look like this private one (same edital file, or same normalized title and organization).
 * Empty for a public concurso or one the caller cannot read.
 */
export const catalogMatches = cache(async (examId: string): Promise<CatalogMatch[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("catalog_matches", { p_exam: examId });
  if (error) {
    // A hint, never a reason for the concurso pages to fail.
    console.error("catalog_matches", error.message);
    return [];
  }
  return (data ?? []).map((row) => ({ id: row.id, title: row.title, organization: row.organization, sameEdital: row.same_edital }));
});

export type PublishResult = { ok: false; error: string } | { ok: true; synced: boolean };

/**
 * Makes a private concurso public: the same effect whether an admin approves a catalog request or publishes from
 * /admin/concursos. The caller must have checked that the person is an admin: `is_public` has no column grant for
 * signed-in people (not even admins), so the service role sets it. A pending request for the concurso is approved
 * with `note` (its trigger tells the person who asked), and the catalog part of the Radar is synced at once.
 */
export async function publishExam(examId: string, note = ""): Promise<PublishResult> {
  const admin = createAdminClient();
  const published = await admin.from("exams").update({ is_public: true }).eq("id", examId).select("id");
  if (published.error) return { ok: false, error: "publish" };
  if (!published.data.length) return { ok: false, error: "not_found" };

  const supabase = await createClient();
  const approved = await supabase
    .from("exam_publication_requests")
    .update({ status: "approved", decision_note: note, decided_at: new Date().toISOString() })
    .eq("exam_id", examId)
    .eq("status", "pending");
  if (approved.error) return { ok: false, error: "approve_request" };

  const [result] = await syncRadar(admin, new Date(), [catalogSource]);
  return { ok: true, synced: Boolean(result?.ok) };
}

export function catalogDuplicateKey(privateExamId: string, catalogExamId: string): string {
  return `catalog_duplicate:${privateExamId}:${catalogExamId}`;
}
