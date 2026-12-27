// Labels, filters and small rules of the question bank. Pure: used by pages, actions and tests.

export type QuestionFormat = "multiple_choice" | "true_false";
/** community: typed in by hand, proposed and accepted into the shared bank by an admin (decision 0016). */
export type QuestionOrigin = "original" | "ai" | "manual" | "community";
export type QuestionStatus = "valid" | "annulled" | "outdated";
/** Inéditas only (decision 0014): pending until an admin reviews it. */
export type ReviewStatus = "pending" | "approved" | "rejected";
export type Situation = "unanswered" | "right" | "wrong" | "difficult" | "review" | "favorite" | "doubt";
export type Option = { letter: string; text: string };

export const FORMAT_LABELS: Record<QuestionFormat, string> = {
  multiple_choice: "Múltipla escolha",
  true_false: "Certo ou errado",
};

export const ORIGIN_LABELS: Record<QuestionOrigin, string> = {
  original: "Original",
  ai: "Inédita",
  manual: "Minha",
  community: "Da comunidade",
};

export function asReviewStatus(value: string | null | undefined): ReviewStatus | null {
  return value === "pending" || value === "approved" || value === "rejected" ? value : null;
}

/** The origin badge: an inédita says whether it was reviewed. */
export function originLabel(origin: QuestionOrigin, review: ReviewStatus | null) {
  if (origin !== "ai" || review === "approved" || review === null) return ORIGIN_LABELS[origin];
  return review === "pending" ? "Inédita, não revisada" : "Inédita recusada na revisão";
}

/**
 * In the shared bank for everyone: no owner, and an inédita only once approved. Only these have a forum and count
 * in the ranking.
 */
export function inSharedBank(question: { origin: QuestionOrigin; ownerId: string | null; review: ReviewStatus | null }) {
  return question.ownerId === null && (question.origin !== "ai" || question.review === "approved");
}

export const STATUS_LABELS: Record<QuestionStatus, string> = {
  valid: "Válida",
  annulled: "Anulada",
  outdated: "Possivelmente desatualizada",
};

export const DIFFICULTY_LABELS: Record<number, string> = { 1: "Fácil", 2: "Média", 3: "Difícil" };

export const SITUATION_LABELS: Record<Situation, string> = {
  unanswered: "Não respondidas",
  right: "Acertei",
  wrong: "Errei",
  difficult: "Difíceis",
  review: "Para revisar",
  favorite: "Favoritas",
  doubt: "Com dúvida salva",
};

export const FLAG_LABELS: Record<string, string> = {
  options: "Alternativas a conferir",
  short: "Enunciado curto",
  figure: "Tem figura ou formatação",
  answer: "Sem gabarito",
};

export const TRUE_FALSE_OPTIONS: Option[] = [
  { letter: "C", text: "Certo" },
  { letter: "E", text: "Errado" },
];

/** The options to show: certo/errado items have none stored. */
export function optionsOf(format: QuestionFormat, options: unknown): Option[] {
  if (format === "true_false") return TRUE_FALSE_OPTIONS;
  if (!Array.isArray(options)) return [];
  return options.filter(
    (o): o is Option => !!o && typeof o === "object" && typeof o.letter === "string" && typeof o.text === "string",
  );
}

export function answerLabel(format: QuestionFormat, answer: string | null | undefined) {
  if (!answer) return "—";
  if (format === "true_false") return answer === "C" ? "Certo" : "Errado";
  return answer;
}

/** "FGV · 2024 · TJ-MT · Analista Judiciário · questão 12" */
export function sourceLine(source: {
  banca?: string | null;
  year?: number | null;
  organization?: string | null;
  role?: string | null;
  number?: number | null;
}) {
  return [
    source.banca,
    source.year,
    source.organization,
    source.role,
    source.number ? `questão ${source.number}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function accuracy(correct: number, total: number) {
  if (!total) return null;
  return Math.round((correct / total) * 100);
}

// Filters --------------------------------------------------------------------------------------------

export type BankFilter = {
  exam?: string;
  banca?: string;
  year?: number;
  organization?: string;
  role?: string;
  subject?: string;
  topic?: string;
  format?: QuestionFormat;
  difficulty?: number;
  origin?: QuestionOrigin;
  situation?: Situation;
  q?: string;
  /** Show annulled and possibly outdated questions too. */
  all?: boolean;
  mine?: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Query string keys, in Portuguese, for links people may share. */
export const FILTER_KEYS = {
  exam: "prova",
  banca: "banca",
  year: "ano",
  organization: "orgao",
  role: "cargo",
  subject: "materia",
  topic: "assunto",
  format: "formato",
  difficulty: "dificuldade",
  origin: "origem",
  situation: "situacao",
  q: "busca",
  all: "todas",
  mine: "minhas",
} as const satisfies Record<keyof BankFilter, string>;

type Params = Record<string, string | string[] | undefined>;

function one(params: Params, key: string) {
  const value = params[key];
  const text = Array.isArray(value) ? value[0] : value;
  return text?.trim() ? text.trim().slice(0, 200) : undefined;
}

export function parseFilter(params: Params): BankFilter {
  const filter: BankFilter = {};
  const id = (key: string) => {
    const v = one(params, key);
    return v && UUID.test(v) ? v : undefined;
  };
  filter.exam = id(FILTER_KEYS.exam);
  filter.banca = id(FILTER_KEYS.banca);
  filter.subject = id(FILTER_KEYS.subject);
  filter.topic = id(FILTER_KEYS.topic);
  const year = Number(one(params, FILTER_KEYS.year));
  if (Number.isInteger(year) && year >= 1980 && year <= 2100) filter.year = year;
  filter.organization = one(params, FILTER_KEYS.organization);
  filter.role = one(params, FILTER_KEYS.role);
  const format = one(params, FILTER_KEYS.format);
  if (format === "multiple_choice" || format === "true_false") filter.format = format;
  const difficulty = Number(one(params, FILTER_KEYS.difficulty));
  if ([1, 2, 3].includes(difficulty)) filter.difficulty = difficulty;
  const origin = one(params, FILTER_KEYS.origin);
  if (origin === "original" || origin === "ai" || origin === "manual" || origin === "community") filter.origin = origin;
  const situation = one(params, FILTER_KEYS.situation);
  if (situation && situation in SITUATION_LABELS) filter.situation = situation as Situation;
  filter.q = one(params, FILTER_KEYS.q);
  filter.all = one(params, FILTER_KEYS.all) === "1" || undefined;
  filter.mine = one(params, FILTER_KEYS.mine) === "1" || undefined;
  for (const key of Object.keys(filter) as (keyof BankFilter)[]) if (filter[key] === undefined) delete filter[key];
  return filter;
}

export function filterToParams(filter: BankFilter): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, name] of Object.entries(FILTER_KEYS) as [keyof BankFilter, string][]) {
    const value = filter[key];
    if (value === undefined || value === false || value === "") continue;
    params.set(name, value === true ? "1" : String(value));
  }
  return params;
}

/**
 * The jsonb the search_questions function takes. `subjects` narrows to a set of matérias (the concurso tab: the
 * matérias of its edital) unless one matéria is chosen.
 */
export function filterToQuery(filter: BankFilter, scope?: { subjects?: string[]; banca?: string }) {
  const query: Record<string, string | number | string[]> = {};
  if (filter.exam) query.exam = filter.exam;
  if (filter.banca) query.banca = filter.banca;
  else if (scope?.banca) query.scope_banca = scope.banca;
  if (filter.year) query.year = filter.year;
  if (filter.organization) query.organization = filter.organization;
  if (filter.role) query.role = filter.role;
  if (filter.subject) query.subjects = [filter.subject];
  else if (scope?.subjects?.length) query.subjects = scope.subjects;
  if (filter.topic) query.topic = filter.topic;
  if (filter.format) query.format = filter.format;
  if (filter.difficulty) query.difficulty = filter.difficulty;
  if (filter.origin) query.origin = filter.origin;
  if (filter.situation) query.situation = filter.situation;
  if (filter.q) query.q = filter.q;
  if (filter.mine) query.owner = "mine";
  query.statuses = filter.all ? ["valid", "annulled", "outdated"] : ["valid"];
  return query;
}

export function hasFilters(filter: BankFilter) {
  return Object.keys(filter).length > 0;
}

/** A short name for a list made from a filter: "Errei · Direito Administrativo · FGV". */
export function filterName(filter: BankFilter, names: { subject?: string; banca?: string; exam?: string }) {
  const parts = [
    filter.situation ? SITUATION_LABELS[filter.situation] : null,
    names.subject,
    names.banca,
    names.exam,
    filter.year ? String(filter.year) : null,
    filter.q ? `“${filter.q}”` : null,
  ].filter(Boolean);
  return (parts.length ? parts.join(" · ") : "Questões do banco").slice(0, 120);
}

/** Title Case for headings printed in capitals ("LÍNGUA PORTUGUESA" → "Língua Portuguesa"). */
export function tidyHeading(text: string) {
  const small = new Set(["a", "e", "o", "as", "os", "da", "de", "do", "das", "dos", "em", "na", "no", "para", "com"]);
  if (text !== text.toUpperCase()) return text.trim();
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((word, i) => (i > 0 && small.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

/** Headings that name a block of the exam rather than a matéria. */
export function isGenericHeading(text: string) {
  return /conhecimentos?\s+(b[áa]sicos|gerais|espec[íi]ficos|complementares)|\bbloco\b|\bparte\b|\bprova\b|\bm[óo]dulo\b/i.test(
    text,
  );
}

// Ranking --------------------------------------------------------------------------------------------

/** Time left until the season ends, as "12 dias e 5 horas" / "5 horas e 3 minutos". */
export function countdown(endsAt: Date, now: Date) {
  const ms = Math.max(0, endsAt.getTime() - now.getTime());
  const minutes = Math.floor(ms / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (days > 0) return `${plural(days, "dia", "dias")} e ${plural(hours, "hora", "horas")}`;
  if (hours > 0) return `${plural(hours, "hora", "horas")} e ${plural(mins, "minuto", "minutos")}`;
  return plural(mins, "minuto", "minutos");
}

export const RANKING_MIN_ANSWERS = 10;

// Extracted text --------------------------------------------------------------------------------------

/**
 * Plain text from a PDF made safe to render as Markdown, so it shows exactly as printed: "R$ 7,00 … R$ 2,00" must not
 * become a formula, nor "*" emphasis, nor "1." at the start of a line a numbered list. Paragraph breaks stay.
 */
export function escapeMarkdown(text: string) {
  return text
    .split("\n\n")
    .map((paragraph) =>
      paragraph
        .replace(/([\\`*_[\]<>$|~])/g, "\\$1")
        .replace(/^(\s*)([#+\->])/gm, "$1\\$2")
        .replace(/^(\s*\d+)([.)])/gm, "$1\\$2"),
    )
    .join("\n\n");
}

/** The text as printed, for editing: escapeMarkdown undone. */
export function unescapeMarkdown(text: string) {
  return text.replace(/\\([\\`*_[\]<>$|~#+\-.)])/g, "$1");
}
