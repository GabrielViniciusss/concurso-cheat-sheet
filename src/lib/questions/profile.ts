// Banca profile (spec §4.5): what a banca asks and how, computed by code from the classified questions of its
// published exams. Pure: the page, the inéditas and later the simulados and the schedule read the same numbers.

import type { QuestionFormat } from "./model";

/** A question as read from the bank, before the profile measures it. */
export type ProfileSource = {
  examId: string;
  year: number;
  role: string;
  format: QuestionFormat;
  statement: string;
  /** Option texts (multiple choice only). */
  options: string[];
  /** Text of the shared base text (texto-base), when the question has one. */
  context: string | null;
  hasFigure: boolean;
  subject: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
};

/** What the profile needs of a question: measured once, so the cached sample carries no text. */
export type ProfileQuestion = {
  examId: string;
  year: number;
  role: string;
  format: QuestionFormat;
  statementWords: number;
  /** Word count of each option (multiple choice only). */
  optionWords: number[];
  negative: boolean;
  julgue: boolean;
  sharedContext: boolean;
  hasFigure: boolean;
  subject: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
};

/** Narrows the profile to an area: a role (cargo) substring, or a set of matérias (e.g. the edital's). */
export type ProfileArea = { role?: string; subjectIds?: string[] };

export type Share = { id: string; name: string; count: number; share: number };
export type SubjectShare = Share & { topics: Share[] };
export type TopicShare = Share & { subject: string };

export type BancaProfile = {
  base: { questions: number; exams: number; fromYear: number | null; toYear: number | null };
  smallSample: boolean;
  /** Questions without a matéria: left out of the incidence. */
  unclassified: number;
  subjects: SubjectShare[];
  topTopics: TopicShare[];
  formats: Record<QuestionFormat, number>;
  /** Weighted median word counts. */
  length: { statementWords: number; optionWords: number | null };
  style: { negative: number; julgue: number; sharedContext: number; figure: number };
};

/**
 * Recency weight: an exam loses half its weight every 3 years, counted from the most recent exam in the sample
 * (shares are relative, so the reference year only fixes the scale).
 */
export const HALF_LIFE_YEARS = 3;
/** Below either number the page and the prompts warn that the profile may not represent the banca. */
export const SMALL_SAMPLE_QUESTIONS = 50;
export const SMALL_SAMPLE_EXAMS = 2;
const TOPICS_PER_SUBJECT = 5;
const TOP_TOPICS = 10;

export function recencyWeight(year: number, referenceYear: number) {
  return Math.pow(0.5, Math.max(0, referenceYear - year) / HALF_LIFE_YEARS);
}

export function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function wordCount(text: string) {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

// Capitalized markers are the banca stressing the trap; "exceto" and "alternativa incorreta" count in any case.
const NEGATIVE_UPPER = /(?<!\p{L})(NÃO|EXCETO|INCORRET[AO]S?|ERRAD[AO]S?|FALS[AO]S?)(?!\p{L})/u;
const NEGATIVE_ANY = /(?<!\p{L})(exceto|(alternativa|opção|opcao|afirmativa|assertiva|afirmação|afirmacao)\s+incorreta)(?!\p{L})/iu;
const JULGUE = /(?<!\p{L})julgue(?!\p{L})/iu;

export function isNegative(statement: string) {
  return NEGATIVE_UPPER.test(statement) || NEGATIVE_ANY.test(statement);
}

export function asksToJudge(question: Pick<ProfileSource, "statement" | "context">) {
  return JULGUE.test(question.statement) || (question.context !== null && JULGUE.test(question.context));
}

export function profileQuestion(source: ProfileSource): ProfileQuestion {
  return {
    examId: source.examId,
    year: source.year,
    role: source.role,
    format: source.format,
    statementWords: wordCount(source.statement),
    optionWords: source.format === "multiple_choice" ? source.options.map(wordCount) : [],
    negative: isNegative(source.statement),
    julgue: asksToJudge(source),
    sharedContext: source.context !== null,
    hasFigure: source.hasFigure,
    subject: source.subject,
    topic: source.topic,
  };
}

/**
 * The cached form of a banca's sample (src/lib/questions/profile-queries.ts): exams, matérias and assuntos once,
 * and one row of numbers per question, small enough for a shared cache entry even at 6000 questions.
 * Row: [exam, format (1 = certo/errado), statement words, flags (1 negative, 2 julgue, 4 texto-base, 8 figure),
 * matéria (-1 none), assunto (-1 none), ...option words].
 */
export type BancaSample = {
  exams: { id: string; year: number; role: string }[];
  subjects: { id: string; name: string }[];
  topics: { id: string; name: string }[];
  rows: number[][];
};

export function packSample(questions: ProfileQuestion[]): BancaSample {
  const sample: BancaSample = { exams: [], subjects: [], topics: [], rows: [] };
  const index = <T extends { id: string }>(list: T[], seen: Map<string, number>, item: T) => {
    let i = seen.get(item.id);
    if (i === undefined) {
      i = list.push(item) - 1;
      seen.set(item.id, i);
    }
    return i;
  };
  const exams = new Map<string, number>();
  const subjects = new Map<string, number>();
  const topics = new Map<string, number>();
  for (const q of questions) {
    const flags = (q.negative ? 1 : 0) | (q.julgue ? 2 : 0) | (q.sharedContext ? 4 : 0) | (q.hasFigure ? 8 : 0);
    sample.rows.push([
      index(sample.exams, exams, { id: q.examId, year: q.year, role: q.role }),
      q.format === "true_false" ? 1 : 0,
      q.statementWords,
      flags,
      q.subject ? index(sample.subjects, subjects, { id: q.subject.id, name: q.subject.name }) : -1,
      q.topic ? index(sample.topics, topics, { id: q.topic.id, name: q.topic.name }) : -1,
      ...q.optionWords,
    ]);
  }
  return sample;
}

export function unpackSample(sample: BancaSample): ProfileQuestion[] {
  return sample.rows.map(([exam, format, statementWords, flags, subject, topic, ...optionWords]) => {
    const e = sample.exams[exam];
    return {
      examId: e.id,
      year: e.year,
      role: e.role,
      format: format === 1 ? "true_false" : "multiple_choice",
      statementWords,
      optionWords,
      negative: (flags & 1) !== 0,
      julgue: (flags & 2) !== 0,
      sharedContext: (flags & 4) !== 0,
      hasFigure: (flags & 8) !== 0,
      subject: subject >= 0 ? sample.subjects[subject] : null,
      topic: topic >= 0 ? sample.topics[topic] : null,
    };
  });
}

function weightedMedian(values: { value: number; weight: number }[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a.value - b.value);
  const half = sorted.reduce((sum, v) => sum + v.weight, 0) / 2;
  let acc = 0;
  for (const v of sorted) {
    acc += v.weight;
    if (acc >= half) return v.value;
  }
  return sorted.at(-1)!.value;
}

function round(share: number) {
  return Math.round(share * 1000) / 1000;
}

export function inArea(question: ProfileQuestion, area: ProfileArea = {}) {
  if (area.role && !fold(question.role).includes(fold(area.role.trim()))) return false;
  if (area.subjectIds && (!question.subject || !area.subjectIds.includes(question.subject.id))) return false;
  return true;
}

export function computeProfile(all: ProfileQuestion[], area: ProfileArea = {}): BancaProfile {
  const questions = all.filter((q) => inArea(q, area));
  const years = questions.map((q) => q.year);
  const toYear = years.length ? Math.max(...years) : null;
  const fromYear = years.length ? Math.min(...years) : null;
  const exams = new Set(questions.map((q) => q.examId)).size;
  const weight = (q: ProfileQuestion) => recencyWeight(q.year, toYear ?? q.year);
  const totalWeight = questions.reduce((sum, q) => sum + weight(q), 0) || 1;

  const subjects = new Map<string, { name: string; count: number; weight: number; topics: Map<string, { name: string; count: number; weight: number }> }>();
  let classifiedWeight = 0;
  let unclassified = 0;
  const formats: Record<QuestionFormat, number> = { multiple_choice: 0, true_false: 0 };
  const style = { negative: 0, julgue: 0, sharedContext: 0, figure: 0 };
  const statementWords: { value: number; weight: number }[] = [];
  const optionWords: { value: number; weight: number }[] = [];

  for (const q of questions) {
    const w = weight(q);
    formats[q.format] += w;
    if (q.negative) style.negative += w;
    if (q.julgue) style.julgue += w;
    if (q.sharedContext) style.sharedContext += w;
    if (q.hasFigure) style.figure += w;
    statementWords.push({ value: q.statementWords, weight: w });
    if (q.format === "multiple_choice") for (const value of q.optionWords) optionWords.push({ value, weight: w });

    if (!q.subject) {
      unclassified += 1;
      continue;
    }
    classifiedWeight += w;
    const s = subjects.get(q.subject.id) ?? { name: q.subject.name, count: 0, weight: 0, topics: new Map() };
    s.count += 1;
    s.weight += w;
    if (q.topic) {
      const t = s.topics.get(q.topic.id) ?? { name: q.topic.name, count: 0, weight: 0 };
      t.count += 1;
      t.weight += w;
      s.topics.set(q.topic.id, t);
    }
    subjects.set(q.subject.id, s);
  }

  const byShare = <T extends { share: number; count: number; name: string }>(a: T, b: T) =>
    b.share - a.share || b.count - a.count || a.name.localeCompare(b.name, "pt-BR");

  const subjectShares: SubjectShare[] = [...subjects.entries()]
    .map(([id, s]) => ({
      id,
      name: s.name,
      count: s.count,
      share: round(s.weight / (classifiedWeight || 1)),
      topics: [...s.topics.entries()]
        .map(([topicId, t]) => ({ id: topicId, name: t.name, count: t.count, share: round(t.weight / s.weight) }))
        .sort(byShare)
        .slice(0, TOPICS_PER_SUBJECT),
    }))
    .sort(byShare);

  const topTopics: TopicShare[] = [...subjects.values()]
    .flatMap((s) =>
      [...s.topics.entries()].map(([id, t]) => ({ id, name: t.name, subject: s.name, count: t.count, share: round(t.weight / (classifiedWeight || 1)) })),
    )
    .sort(byShare)
    .slice(0, TOP_TOPICS);

  const ratio = (value: number) => (questions.length ? round(value / totalWeight) : 0);

  return {
    base: { questions: questions.length, exams, fromYear, toYear },
    smallSample: questions.length < SMALL_SAMPLE_QUESTIONS || exams < SMALL_SAMPLE_EXAMS,
    unclassified,
    subjects: subjectShares,
    topTopics,
    formats: { multiple_choice: ratio(formats.multiple_choice), true_false: ratio(formats.true_false) },
    length: { statementWords: weightedMedian(statementWords) ?? 0, optionWords: weightedMedian(optionWords) },
    style: {
      negative: ratio(style.negative),
      julgue: ratio(style.julgue),
      sharedContext: ratio(style.sharedContext),
      figure: ratio(style.figure),
    },
  };
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

/** "120 questões de 4 provas, 2023 a 2026" */
export function baseLine(base: BancaProfile["base"]) {
  if (!base.questions) return "nenhuma questão";
  const years = base.fromYear === base.toYear ? `${base.toYear}` : `${base.fromYear} a ${base.toYear}`;
  return `${plural(base.questions, "questão", "questões")} de ${plural(base.exams, "prova", "provas")}, ${years}`;
}

export function percent(share: number) {
  return `${Math.round(share * 100)}%`;
}

/** A short text of the profile for prompts (the inéditas follow it). */
export function profileSummary(profile: BancaProfile, banca: string) {
  if (!profile.base.questions) return `Perfil da banca ${banca}: ainda não há questões dela no banco.`;
  const lines = [
    `Perfil da banca ${banca} (${baseLine(profile.base)}; provas recentes pesam mais).`,
    profile.smallSample ? "Amostra pequena: use o perfil como indicação, não como regra." : null,
    `Formato: ${percent(profile.formats.true_false)} certo/errado, ${percent(profile.formats.multiple_choice)} múltipla escolha.`,
    `Enunciado: mediana de ${profile.length.statementWords} palavras` +
      (profile.length.optionWords !== null ? `; alternativas com mediana de ${profile.length.optionWords} palavras.` : "."),
    `Estilo: ${percent(profile.style.negative)} com comando negativo (NÃO, EXCETO, INCORRETA); ` +
      `${percent(profile.style.julgue)} pedem "julgue"; ${percent(profile.style.sharedContext)} partem de um texto-base; ` +
      `${percent(profile.style.figure)} têm figura ou tabela.`,
    profile.subjects.length
      ? `Matérias que mais caem: ${profile.subjects
          .slice(0, 8)
          .map((s) => `${s.name} (${percent(s.share)})`)
          .join(", ")}.`
      : null,
    profile.topTopics.length
      ? `Assuntos que mais caem: ${profile.topTopics
          .slice(0, 8)
          .map((t) => `${t.name} em ${t.subject} (${percent(t.share)})`)
          .join(", ")}.`
      : null,
  ];
  return lines.filter(Boolean).join("\n");
}
