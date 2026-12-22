import "server-only";
import { todayIn } from "@/lib/dates";
import type { MyExam } from "@/lib/exams/queries";
import { listMocks } from "@/lib/mocks/queries";
import { bySubject, coverage, weakPoints, weekly } from "./model";
import { coverageTopics, doneTopicIds, editalTopics, firstAnswers, pendingErrorsBySubject } from "./queries";

/** Everything the Desempenho page shows for one concurso. Call after requireUser() (createClient awaited io()). */
export async function performanceReport(myExam: MyExam, user: { id: string; timezone: string }) {
  const now = new Date();
  const [topics, answers, done, pending, mocks] = await Promise.all([
    editalTopics(myExam.role.id),
    firstAnswers(user.id, now),
    doneTopicIds(myExam.id),
    pendingErrorsBySubject(),
    listMocks(myExam.id),
  ]);

  // The concurso's matérias, in edital order (first appearance), named as the shared subject list names them.
  const editalSubjects = new Map<string, string>();
  for (const t of topics) if (t.subjectId && !editalSubjects.has(t.subjectId)) editalSubjects.set(t.subjectId, t.subjectName ?? t.discipline);
  const subjects = bySubject(answers.facts, [...editalSubjects].map(([id, name]) => ({ id, name })));

  return {
    capped: answers.capped,
    hasTopics: topics.length > 0,
    subjects,
    weeks: weekly(answers.facts, todayIn(user.timezone, now), user.timezone),
    coverage: coverage(coverageTopics(topics, done, answers.facts)),
    weak: weakPoints(subjects.subjects, pending.bySubject),
    pendingErrors: pending.total,
    pendingBySubject: pending.bySubject,
    mocks: mocks.filter((m) => m.finished_at && m.score),
  };
}

export type PerformanceReport = Awaited<ReturnType<typeof performanceReport>>;
