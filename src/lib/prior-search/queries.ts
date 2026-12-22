import "server-only";

import { requireUser } from "@/lib/auth/session";
import type { QuestionFormat } from "@/lib/questions/model";
import { createClient } from "@/lib/supabase/server";

export type BancaInfo = { id: string; name: string; website: string | null; originalsHidden: boolean };

export async function bancaByName(name: string | null): Promise<BancaInfo | null> {
  if (!name) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("bancas").select("id, name, website, originals_hidden").eq("name", name).maybeSingle();
  return data ? { id: data.id, name: data.name, website: data.website, originalsHidden: data.originals_hidden } : null;
}

export type BancaPriorExam = {
  id: string;
  year: number;
  organization: string;
  role: string;
  officialUrl: string | null;
  format: QuestionFormat;
  inReview: boolean;
  questionCount: number;
};

/** The banca's provas the person can use: published and not hidden, plus the ones they are still checking. */
export async function bancaPriorExams(bancaId: string): Promise<BancaPriorExam[]> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prior_exams")
    .select("id, year, organization, role, official_url, format, status, hidden, uploaded_by")
    .eq("banca_id", bancaId)
    .order("year", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []).filter((r) => (r.status === "published" && !r.hidden) || (r.status === "review" && r.uploaded_by === user.id));
  const counts = new Map<string, number>();
  if (rows.length) {
    const { data: totals, error: countError } = await supabase.rpc("prior_exam_question_counts", { exam_ids: rows.map((r) => r.id) });
    if (countError) throw countError;
    for (const t of totals ?? []) counts.set(t.prior_exam_id, Number(t.questions));
  }
  return rows.map((r) => ({
    id: r.id,
    year: r.year,
    organization: r.organization,
    role: r.role,
    officialUrl: r.official_url,
    format: r.format as QuestionFormat,
    inReview: r.status === "review",
    questionCount: counts.get(r.id) ?? 0,
  }));
}
