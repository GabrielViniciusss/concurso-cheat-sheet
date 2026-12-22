import { addDays, startOfWeek, todayIn } from "@/lib/dates";

// Desempenho of one concurso (spec §4.8). Pure aggregation over rows the queries fetch; tested in model.test.ts.
//
// Rule: only the FIRST answer the person ever gave to each question counts (question_answers.first_attempt).
// Redoing a question after seeing the answer key would inflate the percentage; redone errors live in the
// error notebook. Annulled questions (correct = null) are left out.

/** Below this many answers a percentage is flagged as "poucas questões" and never becomes a weak point. */
export const MIN_SAMPLE = 10;
/** A topic or subject below this rate (with enough answers) is a weak point. */
export const WEAK_RATE = 0.7;
/** This many pending errors in a subject make it a weak point even with few answers. */
export const MANY_PENDING = 5;
export const WEEKS = 12;
export const MAX_WEAK = 5;

export type AnswerFact = {
  correct: boolean;
  answeredAt: string;
  subjectId: string | null;
  subjectName: string | null;
  topicId: string | null;
  topicName: string | null;
};

export type Stat = { answered: number; correct: number; rate: number | null; small: boolean };
export type TopicStat = Stat & { id: string | null; name: string };
export type SubjectStat = Stat & { id: string; name: string; topics: TopicStat[] };

type Counter = { answered: number; correct: number };

function stat({ answered, correct }: Counter): Stat {
  return { answered, correct, rate: answered ? correct / answered : null, small: answered < MIN_SAMPLE };
}

function add(counter: Counter, correct: boolean) {
  counter.answered++;
  if (correct) counter.correct++;
}

/**
 * Accuracy per subject of the edital (in edital order, even with no answers yet) and per assunto inside each,
 * plus one "outras matérias" bucket for answers outside the edital or without a subject.
 */
export function bySubject(facts: AnswerFact[], editalSubjects: { id: string; name: string }[]) {
  const subjects = new Map(editalSubjects.map((s) => [s.id, { name: s.name, total: { answered: 0, correct: 0 }, topics: new Map<string, Counter & { id: string | null; name: string }>() }]));
  const other: Counter = { answered: 0, correct: 0 };
  const otherNames = new Set<string>();
  const total: Counter = { answered: 0, correct: 0 };

  for (const fact of facts) {
    add(total, fact.correct);
    const subject = fact.subjectId ? subjects.get(fact.subjectId) : undefined;
    if (!subject) {
      add(other, fact.correct);
      otherNames.add(fact.subjectName ?? "Sem matéria");
      continue;
    }
    add(subject.total, fact.correct);
    const key = fact.topicId ?? "none";
    const topic = subject.topics.get(key) ?? { id: fact.topicId, name: fact.topicId ? (fact.topicName ?? "Assunto") : "Sem assunto", answered: 0, correct: 0 };
    add(topic, fact.correct);
    subject.topics.set(key, topic);
  }

  const list: SubjectStat[] = [...subjects].map(([id, s]) => ({
    id,
    name: s.name,
    ...stat(s.total),
    topics: [...s.topics.values()]
      .map((t) => ({ id: t.id, name: t.name, ...stat(t) }))
      .sort((a, b) => b.answered - a.answered || a.name.localeCompare(b.name, "pt-BR")),
  }));
  return { subjects: list, other: { ...stat(other), names: [...otherNames].sort((a, b) => a.localeCompare(b, "pt-BR")) }, total: stat(total) };
}

export type WeekStat = Stat & { start: string };

/** The last `weeks` weeks (Monday to Sunday, in the person's time zone), oldest first, empty weeks included. */
export function weekly(facts: AnswerFact[], today: string, timezone: string, weeks = WEEKS): WeekStat[] {
  const current = startOfWeek(today);
  const starts = Array.from({ length: weeks }, (_, i) => addDays(current, -7 * (weeks - 1 - i)));
  const counters = new Map(starts.map((start) => [start, { answered: 0, correct: 0 }]));
  for (const fact of facts) {
    const week = startOfWeek(todayIn(timezone, new Date(fact.answeredAt)));
    const counter = counters.get(week);
    if (counter) add(counter, fact.correct);
  }
  return starts.map((start) => ({ start, ...stat(counters.get(start)!) }));
}

export type CoverageTopic = {
  id: string;
  discipline: string;
  text: string;
  hasMaterial: boolean;
  blockDone: boolean;
  /** null: the topic is not linked to an assunto of the bank, so answered questions cannot be matched to it. */
  answered: boolean | null;
};

export function coverage(topics: CoverageTopic[]) {
  const count = (pick: (t: CoverageTopic) => boolean) => topics.filter(pick).length;
  const total = topics.length;
  const share = (n: number, of = total) => (of ? n / of : null);
  const linkable = count((t) => t.answered !== null);
  const material = count((t) => t.hasMaterial);
  const blocks = count((t) => t.blockDone);
  const questions = count((t) => t.answered === true);
  const uncovered = topics.filter((t) => !t.hasMaterial && !t.blockDone && t.answered !== true);
  return {
    total,
    material: { count: material, share: share(material) },
    blocks: { count: blocks, share: share(blocks) },
    questions: { count: questions, share: share(questions, linkable), linkable },
    uncovered,
  };
}

export type WeakPoint = {
  subjectId: string;
  subjectName: string;
  topicId: string | null;
  topicName: string | null;
  answered: number;
  rate: number | null;
  pending: number;
};

const weakness = (rate: number | null, pending: number) => (rate !== null ? rate : 1) - Math.min(pending, 20) / 100;

/**
 * The weakest points: assuntos and subjects with enough answers and a low rate, or subjects with many pending
 * errors. Assuntos come first (more precise); a subject is listed only when none of its assuntos is.
 */
export function weakPoints(subjects: SubjectStat[], pendingBySubject: Map<string, number>, limit = MAX_WEAK): WeakPoint[] {
  const topics: WeakPoint[] = subjects.flatMap((s) =>
    s.topics
      .filter((t) => t.id && t.answered >= MIN_SAMPLE && t.rate !== null && t.rate < WEAK_RATE)
      .map((t) => ({ subjectId: s.id, subjectName: s.name, topicId: t.id, topicName: t.name, answered: t.answered, rate: t.rate, pending: pendingBySubject.get(s.id) ?? 0 })),
  );
  const subjectPoints: WeakPoint[] = subjects
    .filter((s) => {
      const pending = pendingBySubject.get(s.id) ?? 0;
      return (s.answered >= MIN_SAMPLE && s.rate !== null && s.rate < WEAK_RATE) || pending >= MANY_PENDING;
    })
    .map((s) => ({ subjectId: s.id, subjectName: s.name, topicId: null, topicName: null, answered: s.answered, rate: s.small ? null : s.rate, pending: pendingBySubject.get(s.id) ?? 0 }));

  const order = (a: WeakPoint, b: WeakPoint) => weakness(a.rate, a.pending) - weakness(b.rate, b.pending) || b.answered - a.answered;
  const picked = [...topics].sort(order).slice(0, limit);
  const covered = new Set(picked.map((p) => p.subjectId));
  for (const point of [...subjectPoints].sort(order)) {
    if (picked.length >= limit) break;
    if (!covered.has(point.subjectId)) picked.push(point);
  }
  return picked.sort(order);
}

export const percent = (rate: number | null) => (rate === null ? "—" : `${Math.round(rate * 100)}%`);

export function weakLabel(point: WeakPoint) {
  return point.topicName ? `${point.subjectName} › ${point.topicName}` : point.subjectName;
}

/** The message the chat opens with when the person asks for a schedule adjustment from the weak points. */
export function adjustMessage(points: WeakPoint[]): string {
  const lines = points.map((p) => {
    const parts = [p.rate !== null ? `${percent(p.rate)} de acerto em ${p.answered} questões` : `${p.answered} questões respondidas`];
    if (p.pending) parts.push(`${p.pending} ${p.pending === 1 ? "erro pendente" : "erros pendentes"} no caderno`);
    return `- ${weakLabel(p)}: ${parts.join(", ")}`;
  });
  return [
    "Meu desempenho mostra estes pontos fracos:",
    ...lines,
    "",
    "Proponha um ajuste no cronograma para reforçar esses pontos nas próximas semanas (revisão, leitura e questões), sem mexer no que já concluí.",
  ]
    .join("\n")
    .slice(0, 3_500);
}
