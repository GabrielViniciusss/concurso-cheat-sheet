import "server-only";

import { pciEnabled, searchPciProvas, type PciProva } from "@/lib/pci/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { newProvas, searchTerms, type KnownProva, type Studied } from "./model";

// "Manter atualizado" (spec §4.5): once a day, look for new provas of the bancas and cargos people study. Web search
// results may not be stored (Google's terms) and the PCI waits for written authorization (decision 0011), so this
// is only the hook: no cron calls it yet, and the notices ("avisos") come in stage 8.

/** Terms already searched in one run at most; the PCI is asked one term at a time. */
const MAX_TERMS = 40;

export type NewProvasCheck = { skipped: true } | { skipped: false; terms: number; found: PciProva[]; failed: number };

type StudiedRow = { exam: { banca: { name: string } | null } | null; role: { name: string } | null };

export async function checkNewProvas(): Promise<NewProvasCheck> {
  if (!pciEnabled()) return { skipped: true };
  const admin = createAdminClient();

  const { data: studiedRows, error } = await admin
    .from("user_exams")
    .select("exam:exams!user_exams_exam_id_fkey ( banca:bancas ( name ) ), role:exam_roles!user_exams_role_id_exam_id_fkey ( name )");
  if (error) throw error;
  const studied: Studied[] = ((studiedRows ?? []) as unknown as StudiedRow[]).map((r) => ({
    banca: r.exam?.banca?.name ?? null,
    role: r.role?.name ?? null,
  }));
  const terms = searchTerms(studied, MAX_TERMS);

  const { data: knownRows, error: knownError } = await admin.from("prior_exams").select("year, organization, banca:bancas ( name )");
  if (knownError) throw knownError;
  const known: KnownProva[] = ((knownRows ?? []) as unknown as { year: number; organization: string; banca: { name: string } | null }[]).map(
    (r) => ({ banca: r.banca?.name ?? null, year: r.year, organization: r.organization }),
  );

  const results: PciProva[] = [];
  let failed = 0;
  for (const term of terms) {
    try {
      results.push(...(await searchPciProvas(term)));
    } catch {
      failed += 1;
    }
  }
  return { skipped: false, terms: terms.length, found: newProvas(results, known), failed };
}
