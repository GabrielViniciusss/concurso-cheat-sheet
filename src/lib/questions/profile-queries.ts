import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { optionsOf, type QuestionFormat } from "./model";
import {
  computeProfile,
  packSample,
  profileQuestion,
  unpackSample,
  type BancaSample,
  type ProfileArea,
  type ProfileQuestion,
} from "./profile";
import { bancaProfileTag } from "./profile-cache";

const PAGE = 1000;
/** Questions read per banca (the most recently added first): enough for the shares, bounded for the cache entry. */
const MAX_QUESTIONS = 6000;

type Row = {
  id: string;
  format: QuestionFormat;
  statement: string;
  options: unknown;
  context_id: string | null;
  has_figure: boolean;
  subject: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
  exam: { id: string; year: number; role: string };
};

export const getBanca = cache(async (id: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("bancas").select("id, name, originals_hidden").eq("id", id).maybeSingle();
  return data ? { id: data.id, name: data.name, originalsHidden: data.originals_hidden } : null;
});

/**
 * The banca's sample, cached per banca and shared by everyone: it reads only what every signed-in person sees
 * (original questions of published, visible exams of a banca whose originals are not hidden), with the server
 * client, so nothing depends on who opened the page. Expired by the writes in profile-cache.ts; "hours" bounds
 * the age if a write path is missed. Remote: the page renders at request time, where a per-instance memory cache
 * rarely hits on serverless.
 */
export async function loadBancaSample(bancaId: string): Promise<BancaSample> {
  "use cache: remote";
  cacheTag(bancaProfileTag(bancaId));
  cacheLife("hours");

  const supabase = createAdminClient();
  const { data: banca, error: bancaError } = await supabase.from("bancas").select("originals_hidden").eq("id", bancaId).maybeSingle();
  if (bancaError) throw bancaError;
  if (!banca || banca.originals_hidden) return packSample([]);

  const rows: Row[] = [];
  for (let from = 0; from < MAX_QUESTIONS; from += PAGE) {
    const { data, error } = await supabase
      .from("questions")
      .select(
        `id, format, statement, options, context_id, has_figure,
         subject:subjects ( id, name ), topic:subject_topics ( id, name ),
         exam:prior_exams!inner ( id, year, role )`,
      )
      .eq("origin", "original")
      .is("owner_id", null)
      .eq("hidden", false)
      .eq("exam.banca_id", bancaId)
      .eq("exam.status", "published")
      .eq("exam.hidden", false)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < PAGE) break;
  }

  const contextIds = [...new Set(rows.flatMap((r) => (r.context_id ? [r.context_id] : [])))];
  const contexts = new Map<string, { text: string; hasFigure: boolean }>();
  for (let i = 0; i < contextIds.length; i += 200) {
    const { data, error } = await supabase.from("question_contexts").select("id, text, has_figure").in("id", contextIds.slice(i, i + 200));
    if (error) throw error;
    for (const c of data ?? []) contexts.set(c.id, { text: c.text, hasFigure: c.has_figure });
  }

  return packSample(
    rows.map((r) => {
      const context = r.context_id ? contexts.get(r.context_id) : undefined;
      return profileQuestion({
        examId: r.exam.id,
        year: r.exam.year,
        role: r.exam.role,
        format: r.format,
        statement: r.statement,
        options: r.format === "multiple_choice" ? optionsOf(r.format, r.options).map((o) => o.text) : [],
        context: context?.text ?? null,
        hasFigure: r.has_figure || !!context?.hasFigure,
        subject: r.subject,
        topic: r.topic,
      });
    }),
  );
}

/** The banca's questions as the profile reads them (from the cached sample). */
export const loadBancaQuestions = cache(async (bancaId: string): Promise<ProfileQuestion[]> => unpackSample(await loadBancaSample(bancaId)));

export async function bancaProfile(bancaId: string, area: ProfileArea = {}) {
  return computeProfile(await loadBancaQuestions(bancaId), area);
}

/** Roles (cargos) of the banca's exams in the sample, for the area filter. */
export function rolesOf(questions: ProfileQuestion[]) {
  return [...new Set(questions.map((q) => q.role.trim()))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
