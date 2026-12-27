import "server-only";

import { cache } from "react";
import { requireUser } from "@/lib/auth/session";
import { displayNames } from "@/lib/forum/queries";
import { createClient } from "@/lib/supabase/server";
import type { Region } from "@/lib/questions/extract/booklet";
import { asReviewStatus, filterToQuery, inSharedBank, optionsOf, type BankFilter, type Option, type QuestionFormat, type QuestionOrigin, type QuestionStatus, type ReviewStatus } from "./model";

// `answer` and `explanation` are not selectable: the official answer comes from question_answer_key.
const QUESTION_SELECT = `
  id, origin, owner_id, number, format, statement, options, status, status_note, difficulty, page, region,
  has_figure, flags, hidden, proposed_at, proposal_reviewed_at, prior_exam_id, ai_basis, review_status, created_by, updated_at,
  subject:subjects ( id, name ),
  style:bancas!questions_banca_id_fkey ( id, name ),
  topic:subject_topics ( id, name ),
  context:question_contexts ( id, text, has_figure, page, region ),
  exam:prior_exams ( id, year, organization, role, status, booklet_path, official_url, banca:bancas ( id, name ) ),
  stats:question_stats ( first_answers, first_correct, difficult )
`;

type Row = {
  id: string;
  origin: QuestionOrigin;
  owner_id: string | null;
  number: number | null;
  format: QuestionFormat;
  statement: string;
  options: unknown;
  status: QuestionStatus;
  status_note: string | null;
  difficulty: number | null;
  page: number | null;
  region: unknown;
  has_figure: boolean;
  flags: string[];
  hidden: boolean;
  proposed_at: string | null;
  proposal_reviewed_at: string | null;
  updated_at: string;
  prior_exam_id: string | null;
  ai_basis: string | null;
  review_status: string | null;
  created_by: string | null;
  subject: { id: string; name: string } | null;
  style: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
  context: { id: string; text: string; has_figure: boolean; page: number | null; region: unknown } | null;
  exam: {
    id: string;
    year: number;
    organization: string;
    role: string;
    status: "review" | "published";
    booklet_path: string;
    official_url: string | null;
    banca: { id: string; name: string } | null;
  } | null;
  stats: { first_answers: number; first_correct: number; difficult: number } | null;
};

export type Marks = { difficult: boolean; review: boolean; favorite: boolean; note: string | null };

export type SavedDoubt = { id: string; question: string; answer: string; createdAt: string };

export type Question = {
  id: string;
  origin: QuestionOrigin;
  isMine: boolean;
  /** In the shared bank (no owner; an inédita once approved): only these have a forum. */
  shared: boolean;
  /** Inéditas: review state (decision 0014); null for other origins. */
  review: ReviewStatus | null;
  /** Whoever asked the AI for this inédita is the one reading it. */
  createdByMe: boolean;
  number: number | null;
  format: QuestionFormat;
  statement: string;
  options: Option[];
  status: QuestionStatus;
  statusNote: string | null;
  difficulty: number | null;
  hasFigure: boolean;
  region: Region | null;
  flags: string[];
  hidden: boolean;
  proposedAt: string | null;
  /** Last admin decision on a proposal (decision 0016): when it was rejected (manual) or accepted (community). */
  proposalReviewedAt: string | null;
  /** Community questions: the display name of whoever wrote and proposed it. */
  author: string | null;
  /** Version stamp: the admin accepts the proposal as they saw it. */
  updatedAt: string;
  /** Inéditas: what the AI based the question on, and the banca whose style it follows. */
  aiBasis: string | null;
  styleBanca: { id: string; name: string } | null;
  subject: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
  context: { id: string; text: string; hasFigure: boolean; region: Region | null } | null;
  exam: {
    id: string;
    year: number;
    organization: string;
    role: string;
    status: "review" | "published";
    bookletPath: string;
    officialUrl: string | null;
    banca: { id: string; name: string } | null;
  } | null;
  stats: { firstAnswers: number; firstCorrect: number; difficult: number };
  mine: { answers: number; lastChoice: string | null; lastCorrect: boolean | null; marks: Marks };
  /** Official answer and explanation, only once the person may see them (answered, own, checking, admin). */
  key: { answer: string | null; explanation: string | null } | null;
  /** Doubts the person saved about this question, newest first. */
  doubts: SavedDoubt[];
};

const NO_MARKS: Marks = { difficult: false, review: false, favorite: false, note: null };

function asRegion(value: unknown): Region | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Partial<Region>;
  return typeof r.page === "number" && typeof r.top === "number" ? (r as Region) : null;
}

/** The questions with everything a card shows, in the order of `ids`. */
export async function getQuestions(ids: string[], options: { withKey?: boolean } = {}): Promise<Question[]> {
  if (!ids.length) return [];
  const user = await requireUser();
  const supabase = await createClient();
  const [rows, answers, marks, keys, doubts] = await Promise.all([
    supabase.from("questions").select(QUESTION_SELECT).in("id", ids),
    supabase
      .from("question_answers")
      .select("question_id, choice, correct, answered_at")
      .in("question_id", ids)
      .order("answered_at", { ascending: false }),
    supabase.from("question_marks").select("question_id, difficult, review, favorite, note").in("question_id", ids),
    options.withKey === false
      ? Promise.resolve({ data: [] as { question_id: string; answer: string | null; explanation: string | null }[] })
      : supabase.rpc("question_answer_key", { question_ids: ids }),
    supabase
      .from("saved_doubts")
      .select("id, question_id, question, answer, created_at")
      .in("question_id", ids)
      .order("created_at", { ascending: false }),
  ]);
  if (rows.error) throw rows.error;

  const answerInfo = new Map<string, { count: number; lastChoice: string; lastCorrect: boolean | null }>();
  for (const a of answers.data ?? []) {
    const info = answerInfo.get(a.question_id);
    if (info) info.count += 1;
    else answerInfo.set(a.question_id, { count: 1, lastChoice: a.choice, lastCorrect: a.correct });
  }
  const markInfo = new Map((marks.data ?? []).map((m) => [m.question_id, m]));
  const keyInfo = new Map((keys.data ?? []).map((k) => [k.question_id, k]));
  const doubtInfo = new Map<string, SavedDoubt[]>();
  for (const d of doubts.data ?? []) {
    const list = doubtInfo.get(d.question_id) ?? [];
    list.push({ id: d.id, question: d.question, answer: d.answer, createdAt: d.created_at });
    doubtInfo.set(d.question_id, list);
  }

  const typedRows = (rows.data ?? []) as unknown as Row[];
  const authors = await displayNames(supabase, typedRows.filter((r) => r.origin === "community").map((r) => r.created_by));
  const byId = new Map(
    typedRows.map((row) => {
      const answered = answerInfo.get(row.id);
      const mark = markInfo.get(row.id);
      const key = keyInfo.get(row.id);
      const question: Question = {
        id: row.id,
        origin: row.origin,
        isMine: row.owner_id === user.id,
        shared: inSharedBank({ origin: row.origin, ownerId: row.owner_id, review: asReviewStatus(row.review_status) }),
        review: asReviewStatus(row.review_status),
        createdByMe: row.created_by === user.id,
        number: row.number,
        format: row.format,
        statement: row.statement,
        options: optionsOf(row.format, row.options),
        status: row.status,
        statusNote: row.status_note,
        difficulty: row.difficulty,
        hasFigure: row.has_figure,
        region: asRegion(row.region),
        flags: row.flags ?? [],
        hidden: row.hidden,
        proposedAt: row.proposed_at,
        proposalReviewedAt: row.proposal_reviewed_at,
        author: row.origin === "community" && row.created_by ? (authors.get(row.created_by) ?? "Estudante") : null,
        updatedAt: row.updated_at,
        aiBasis: row.ai_basis,
        styleBanca: row.style,
        subject: row.subject,
        topic: row.topic,
        context: row.context
          ? { id: row.context.id, text: row.context.text, hasFigure: row.context.has_figure, region: asRegion(row.context.region) }
          : null,
        exam: row.exam
          ? {
              id: row.exam.id,
              year: row.exam.year,
              organization: row.exam.organization,
              role: row.exam.role,
              status: row.exam.status,
              bookletPath: row.exam.booklet_path,
              officialUrl: row.exam.official_url,
              banca: row.exam.banca,
            }
          : null,
        stats: {
          firstAnswers: row.stats?.first_answers ?? 0,
          firstCorrect: row.stats?.first_correct ?? 0,
          difficult: row.stats?.difficult ?? 0,
        },
        mine: {
          answers: answered?.count ?? 0,
          lastChoice: answered?.lastChoice ?? null,
          lastCorrect: answered?.lastCorrect ?? null,
          marks: mark ? { difficult: mark.difficult, review: mark.review, favorite: mark.favorite, note: mark.note } : NO_MARKS,
        },
        key: key ? { answer: key.answer, explanation: key.explanation } : null,
        doubts: doubtInfo.get(row.id) ?? [],
      };
      return [row.id, question] as const;
    }),
  );
  return ids.map((id) => byId.get(id)).filter((q): q is Question => !!q);
}

export const getQuestion = cache(async (id: string) => (await getQuestions([id]))[0] ?? null);

export const PAGE_SIZE = 20;

export async function searchBank(filter: BankFilter, scope: { subjects?: string[]; banca?: string } | undefined, page: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_questions", {
    f: filterToQuery(filter, scope),
    page_size: PAGE_SIZE,
    page_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) throw error;
  const rows = data ?? [];
  const total = rows[0]?.total ?? 0;
  return { total: Number(total), questions: await getQuestions(rows.map((r) => r.id), { withKey: true }) };
}

/** Up to `limit` ids matching a filter, in bank order: to build a list from it. */
export async function searchIds(filter: BankFilter, scope: { subjects?: string[]; banca?: string } | undefined, limit: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_questions", { f: filterToQuery(filter, scope), page_size: limit, page_offset: 0 });
  if (error) throw error;
  return (data ?? []).map((r) => r.id);
}

// Catalog ---------------------------------------------------------------------------------------------

export const listSubjects = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("subjects").select("id, name").order("name");
  if (error) throw error;
  return data ?? [];
});

export const listBancas = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("bancas").select("id, name").order("name");
  if (error) throw error;
  return data ?? [];
});

export async function listTopics(subjectId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("subject_topics").select("id, name").eq("subject_id", subjectId).order("name");
  if (error) throw error;
  return data ?? [];
}

// Prior exams -----------------------------------------------------------------------------------------

export type PriorExam = {
  id: string;
  year: number;
  organization: string;
  role: string;
  officialUrl: string | null;
  format: QuestionFormat;
  status: "review" | "published";
  hidden: boolean;
  bookletPath: string;
  bookletName: string | null;
  answerKeyPath: string | null;
  answerKeySection: string | null;
  uploadedByMe: boolean;
  canEdit: boolean;
  publishedAt: string | null;
  banca: { id: string; name: string } | null;
  questionCount: number;
};

const EXAM_SELECT = `
  id, year, organization, role, official_url, format, status, hidden, booklet_path, booklet_name, answer_key_path,
  answer_key_section, uploaded_by, published_at, banca:bancas ( id, name )
`;

type ExamRow = {
  id: string;
  year: number;
  organization: string;
  role: string;
  official_url: string | null;
  format: QuestionFormat;
  status: "review" | "published";
  hidden: boolean;
  booklet_path: string;
  booklet_name: string | null;
  answer_key_path: string | null;
  answer_key_section: string | null;
  uploaded_by: string | null;
  published_at: string | null;
  banca: { id: string; name: string } | null;
};

async function questionCounts(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("prior_exam_question_counts", { exam_ids: ids });
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.prior_exam_id, Number(r.questions)]));
}

function toExam(row: ExamRow, user: { id: string; isAdmin: boolean }, count: number): PriorExam {
  const mine = row.uploaded_by === user.id;
  return {
    id: row.id,
    year: row.year,
    organization: row.organization,
    role: row.role,
    officialUrl: row.official_url,
    format: row.format,
    status: row.status,
    hidden: row.hidden,
    bookletPath: row.booklet_path,
    bookletName: row.booklet_name,
    answerKeyPath: row.answer_key_path,
    answerKeySection: row.answer_key_section,
    uploadedByMe: mine,
    canEdit: user.isAdmin || (mine && row.status === "review"),
    publishedAt: row.published_at,
    banca: row.banca,
    questionCount: count,
  };
}

export const getPriorExam = cache(async (id: string): Promise<PriorExam | null> => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("prior_exams").select(EXAM_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const counts = await questionCounts([data.id]);
  return toExam(data as unknown as ExamRow, user, counts.get(data.id) ?? 0);
});

export async function listPriorExams() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prior_exams")
    .select(EXAM_SELECT)
    .order("year", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as unknown as ExamRow[];
  const counts = await questionCounts(rows.map((r) => r.id));
  return rows.map((row) => toExam(row, user, counts.get(row.id) ?? 0));
}

/** Ids of an exam's questions in number order. */
export async function examQuestionIds(examId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("questions").select("id").eq("prior_exam_id", examId).order("number");
  if (error) throw error;
  return (data ?? []).map((r) => r.id);
}

/** A short-lived link to the booklet, for drawing a page crop in the browser. Storage RLS decides access. */
export async function bookletUrl(path: string) {
  const supabase = await createClient();
  const { data } = await supabase.storage.from("provas").createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

/** Signed links for the booklets of the questions that need a page crop, keyed by booklet path. */
export async function bookletUrls(questions: Question[]) {
  const paths = [...new Set(questions.filter((q) => q.hasFigure && q.exam).map((q) => q.exam!.bookletPath))];
  if (!paths.length) return {} as Record<string, string>;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("provas").createSignedUrls(paths, 60 * 60);
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl]));
}

export async function listSavedFilters(userExamId: string | null) {
  const supabase = await createClient();
  let query = supabase.from("saved_filters").select("id, name, filter").order("created_at", { ascending: false });
  query = userExamId ? query.eq("user_exam_id", userExamId) : query.is("user_exam_id", null);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

/** The matérias of a cargo's edital, for the concurso tab of the bank. */
export async function editalSubjects(roleId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("edital_topics").select("subject_id").eq("role_id", roleId).is("retired_at", null).not("subject_id", "is", null);
  if (error) throw error;
  return [...new Set((data ?? []).map((r) => r.subject_id!))];
}

export async function bancaId(name: string | null) {
  if (!name) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("bancas").select("id").eq("name", name).maybeSingle();
  return data?.id ?? null;
}

export async function listMyLists() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("question_lists")
    .select("id, name, user_exam_id, created_at, items:question_list_items ( count )")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((l) => ({
    id: l.id,
    name: l.name,
    userExamId: l.user_exam_id,
    createdAt: l.created_at,
    count: (l.items as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));
}

export type ListProgress = { answered: number; correct: number; total: number };

/** Progress of lists since their last reset: latest answer per question, given inside the list. */
export async function listProgress(listIds: string[], totals: Record<string, number>) {
  const progress: Record<string, ListProgress> = Object.fromEntries(listIds.map((id) => [id, { answered: 0, correct: 0, total: totals[id] ?? 0 }]));
  if (!listIds.length) return progress;
  const latest = await listAnswers(listIds);
  for (const [key, a] of latest) {
    const listId = key.split(":")[0];
    progress[listId].answered += 1;
    if (a.correct) progress[listId].correct += 1;
  }
  return progress;
}

/** Latest answer per "listId:questionId", ignoring answers cleared by a reset. */
export async function listAnswers(listIds: string[]) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("question_answers")
    .select("list_id, question_id, choice, correct, answered_at")
    .in("list_id", listIds)
    .is("cleared_at", null)
    .order("answered_at", { ascending: false });
  if (error) throw error;
  const latest = new Map<string, { choice: string; correct: boolean | null }>();
  for (const a of data ?? []) {
    const key = `${a.list_id}:${a.question_id}`;
    if (!latest.has(key)) latest.set(key, { choice: a.choice, correct: a.correct });
  }
  return latest;
}

export async function getList(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("question_lists")
    .select("id, name, user_exam_id, source, created_at, items:question_list_items ( question_id, position )")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const items = ((data.items ?? []) as { question_id: string; position: number }[]).sort((a, b) => a.position - b.position);
  return { id: data.id, name: data.name, userExamId: data.user_exam_id, ids: items.map((i) => i.question_id) };
}

export async function errorNotebook() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("error_notebook");
  if (error) throw error;
  return (data ?? []).map((r) => ({ questionId: r.question_id, wrongCount: Number(r.wrong_count), lastAnsweredAt: r.last_answered_at, pending: r.pending }));
}

/** My concursos that have an active schedule: where a list can become a block. */
export async function scheduleTargets() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schedules")
    .select("id, user_exam:user_exams ( id, exam:exams!user_exams_exam_id_fkey ( title ) )")
    .eq("status", "active");
  if (error) throw error;
  return (data ?? []).flatMap((s) => {
    const ue = s.user_exam as unknown as { id: string; exam: { title: string } | null } | null;
    return ue ? [{ userExamId: ue.id, title: ue.exam?.title ?? "Concurso" }] : [];
  });
}
