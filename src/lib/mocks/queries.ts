import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { MockKind } from "./model";
import { readMockRules, scoreMock, type MockRules, type MockScore } from "./score";

export type MockRow = {
  id: string;
  user_exam_id: string;
  kind: MockKind;
  title: string;
  prior_exam_id: string | null;
  sheet_path: string | null;
  sheet_format: "multiple_choice" | "true_false" | null;
  sheet_key: string[] | null;
  rules: unknown;
  duration_minutes: number | null;
  started_at: string | null;
  deadline_at: string | null;
  finished_at: string | null;
  created_at: string;
};

export type MockItem = {
  id: string;
  position: number;
  block: number;
  question_id: string | null;
  choice: string | null;
  marked: boolean;
  answer: string | null;
  annulled: boolean;
  correct: boolean | null;
};

const MOCK_SELECT =
  "id, user_exam_id, kind, title, prior_exam_id, sheet_path, sheet_format, sheet_key, rules, duration_minutes, started_at, deadline_at, finished_at, created_at";
const ITEM_SELECT = "id, position, block, question_id, choice, marked, answer, annulled, correct";

export type MockSummary = MockRow & { questions: number; score: MockScore | null; rulesParsed: MockRules };

/** The concurso's simulados, newest first, with the score of the finished ones. */
export async function listMocks(userExamId: string): Promise<MockSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("mock_exams").select(MOCK_SELECT).eq("user_exam_id", userExamId).order("created_at", { ascending: false });
  if (error) throw error;
  const mocks = (data ?? []) as unknown as MockRow[];
  if (!mocks.length) return [];

  const items = new Map<string, { block: number; choice: string | null; answer: string | null; annulled: boolean }[]>();
  const ids = mocks.map((m) => m.id);
  for (let from = 0; ; from += 1000) {
    const page = await supabase
      .from("mock_exam_items")
      .select("mock_exam_id, block, choice, answer, annulled")
      .in("mock_exam_id", ids)
      .order("id")
      .range(from, from + 999);
    if (page.error) throw page.error;
    for (const row of page.data ?? []) {
      const list = items.get(row.mock_exam_id) ?? [];
      list.push(row);
      items.set(row.mock_exam_id, list);
    }
    if (!page.data || page.data.length < 1000) break;
  }

  return mocks.map((mock) => {
    const rulesParsed = readMockRules(mock.rules);
    const list = items.get(mock.id) ?? [];
    return { ...mock, rulesParsed, questions: list.length, score: mock.finished_at ? scoreMock(rulesParsed, list) : null };
  });
}

export async function getMock(id: string): Promise<{ mock: MockRow; items: MockItem[] } | null> {
  const supabase = await createClient();
  const [mock, items] = await Promise.all([
    supabase.from("mock_exams").select(MOCK_SELECT).eq("id", id).maybeSingle(),
    supabase.from("mock_exam_items").select(ITEM_SELECT).eq("mock_exam_id", id).order("position"),
  ]);
  if (mock.error) throw mock.error;
  if (!mock.data) return null;
  if (items.error) throw items.error;
  return { mock: mock.data as unknown as MockRow, items: (items.data ?? []) as MockItem[] };
}

/** Question ids of a prior exam by number: links and lists for an answer sheet taken from the bank. */
export async function examQuestionsByNumber(priorExamId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("questions").select("id, number, subject:subjects ( name )").eq("prior_exam_id", priorExamId).order("number");
  if (error) throw error;
  const map = new Map<number, { id: string; subject: string | null }>();
  for (const row of (data ?? []) as unknown as { id: string; number: number | null; subject: { name: string } | null }[]) {
    if (row.number !== null && !map.has(row.number)) map.set(row.number, { id: row.id, subject: row.subject?.name ?? null });
  }
  return map;
}

/** A short-lived link to the PDF beside the answer sheet: the person's own file, or the prior exam's booklet. */
export async function sheetPdfUrl(mock: Pick<MockRow, "sheet_path" | "prior_exam_id">) {
  const supabase = await createClient();
  let bucket = "simulados";
  let path = mock.sheet_path;
  if (!path && mock.prior_exam_id) {
    const { data } = await supabase.from("prior_exams").select("booklet_path").eq("id", mock.prior_exam_id).maybeSingle();
    bucket = "provas";
    path = data?.booklet_path ?? null;
  }
  if (!path) return null;
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 6 * 60 * 60);
  return data?.signedUrl ?? null;
}

/** Server clock for the pages (after createClient(), which already awaited io()). */
export function serverTime() {
  return Date.now();
}
