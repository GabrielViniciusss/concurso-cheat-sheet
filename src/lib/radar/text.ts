// Pure helpers that turn the free text of a source (Diário Oficial, PCI, the site's own catalog) into the Radar's
// structured fields. No I/O here: everything is unit-tested in text.test.ts.

import { isIsoDate } from "@/lib/dates";

export const REGIONS = ["norte", "nordeste", "centro-oeste", "sudeste", "sul", "nacional"] as const;
export type Region = (typeof REGIONS)[number];

export const EDUCATION_LEVELS = ["fundamental", "medio", "superior"] as const;
export type Education = (typeof EDUCATION_LEVELS)[number];

const UF_REGION: Record<string, Exclude<Region, "nacional">> = {
  AC: "norte", AP: "norte", AM: "norte", PA: "norte", RO: "norte", RR: "norte", TO: "norte",
  AL: "nordeste", BA: "nordeste", CE: "nordeste", MA: "nordeste", PB: "nordeste", PE: "nordeste", PI: "nordeste", RN: "nordeste", SE: "nordeste",
  DF: "centro-oeste", GO: "centro-oeste", MT: "centro-oeste", MS: "centro-oeste",
  ES: "sudeste", MG: "sudeste", RJ: "sudeste", SP: "sudeste",
  PR: "sul", RS: "sul", SC: "sul",
};

export const UFS = Object.keys(UF_REGION).sort();

const STATE_NAMES: [string, string][] = [
  ["acre", "AC"], ["alagoas", "AL"], ["amapa", "AP"], ["amazonas", "AM"], ["bahia", "BA"], ["ceara", "CE"],
  ["distrito federal", "DF"], ["espirito santo", "ES"], ["goias", "GO"], ["maranhao", "MA"], ["mato grosso do sul", "MS"],
  ["mato grosso", "MT"], ["minas gerais", "MG"], ["para", "PA"], ["paraiba", "PB"], ["parana", "PR"], ["pernambuco", "PE"],
  ["piaui", "PI"], ["rio de janeiro", "RJ"], ["rio grande do norte", "RN"], ["rio grande do sul", "RS"], ["rondonia", "RO"],
  ["roraima", "RR"], ["santa catarina", "SC"], ["sao paulo", "SP"], ["sergipe", "SE"], ["tocantins", "TO"],
];

/** Lowercase, without accents: for matching Portuguese text written either way. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function clip(text: string, max: number): string {
  const clean = squash(text);
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function ufToRegion(uf: string | null | undefined): Region | null {
  return uf ? (UF_REGION[uf.toUpperCase()] ?? null) : null;
}

/** "pe", "PE", "Pernambuco" → "PE". */
export function normalizeUf(text: string | null | undefined): string | null {
  if (!text) return null;
  const clean = squash(text);
  if (/^[a-z]{2}$/i.test(clean)) return UF_REGION[clean.toUpperCase()] ? clean.toUpperCase() : null;
  const folded = fold(clean);
  return STATE_NAMES.find(([name]) => folded === name)?.[1] ?? null;
}

/** A state named in a title or órgão: "Prefeitura de Olinda/PE", "(PE)", "- PE", "Estado de Pernambuco". */
export function ufFromText(text: string | null | undefined): string | null {
  if (!text) return null;
  for (const match of text.matchAll(/(?:[/(–-]|\bUF:?)\s*([A-Z]{2})\b(?!\.)/g)) {
    if (UF_REGION[match[1]]) return match[1];
  }
  const folded = fold(text);
  for (const [name, uf] of STATE_NAMES) {
    // "Pará" folds to "para" (also a preposition): only with "estado do".
    const pattern = name === "para" ? /\b(?:estado|federal) do para\b/ : new RegExp(`\\b(?:estado d[eao]s?|d[eao]|em|no|na)\\s+${name}\\b`);
    if (pattern.test(folded)) return uf;
  }
  return null;
}

/** "Sudeste", "centro oeste", "Nacional" → the Radar's region. */
export function regionFromText(text: string | null | undefined): Region | null {
  if (!text) return null;
  const folded = fold(squash(text)).replace(/[\s_]+/g, "-");
  if (folded.startsWith("centro-oeste") || folded === "centrooeste") return "centro-oeste";
  return (REGIONS as readonly string[]).includes(folded) ? (folded as Region) : null;
}

/** Brazilian money ("R$ 13.994,78", "R$ 5 mil", "R$ 1.200") → number. */
export function parseMoney(text: string): number | null {
  const match = /R\$\s*([\d.]+(?:,\d{1,2})?)(\s*mil\b)?/i.exec(text);
  if (!match) return null;
  return moneyValue(match[1], Boolean(match[2]));
}

function moneyValue(raw: string, thousands: boolean): number | null {
  const value = Number(raw.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(value) || value <= 0) return null;
  const result = thousands ? value * 1000 : value;
  return result < 10_000_000 ? Math.round(result * 100) / 100 : null;
}

/** Highest amount among every "R$ …" of a text written about pay (PCI's "vagas e salário"). */
export function maxMoney(text: string | null | undefined): number | null {
  if (!text) return null;
  let max: number | null = null;
  for (const match of text.matchAll(/R\$\s*([\d.]+(?:,\d{1,2})?)(\s*mil\b)?/gi)) {
    const value = moneyValue(match[1], Boolean(match[2]));
    if (value !== null && (max === null || value > max)) max = value;
  }
  return max;
}

const PAY_WORD = /\b(?:remunera[çc][ãa]o|vencimento|sal[áa]rio|subs[íi]dio|soldo|retribui[çc][ãa]o|proventos)/gi;
// The pay window ends where the fee or an unrelated amount starts.
const PAY_STOP = /taxa\s+de\s+inscri|valor\s+d[aoe]\s+(?:inscri|taxa)|isen[çc][ãa]o|multa|indeniza|aux[íi]lio|di[áa]ria/i;
const PAY_MIN = 1000;
const PAY_MAX = 100_000;

/**
 * Highest pay in a long notice, counting only amounts within 700 characters after a word about pay ("remuneração",
 * "vencimento básico", "subsídio", "soldo"…), cut where the fee starts. Pay tables of the Diário Oficial put the
 * amounts several cells after the header ("Remuneração Inicial | Total de Vagas | Auditor… | R$ 22.921,71"), and
 * some headers say "(R$)" once and leave the cells bare ("6.397,19"). Amounts outside R$ 1.000–100.000 are ignored.
 */
export function salaryFromNotice(text: string): { max: number; text: string } | null {
  let best: { max: number; raw: string } | null = null;
  for (const word of text.matchAll(PAY_WORD)) {
    let window = text.slice(word.index, word.index + 700);
    const stop = PAY_STOP.exec(window);
    if (stop) window = window.slice(0, stop.index);
    const bareCells = /\(R\$\)/.test(window);
    const amounts = bareCells
      ? /(?:R\$\s*)?(?<![\d.,])(\d{1,3}(?:\.\d{3})*,\d{2})(?!\d)/g
      : /R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})(?!\d)/g;
    for (const amount of window.matchAll(amounts)) {
      const value = moneyValue(amount[1], false);
      if (value !== null && value >= PAY_MIN && value <= PAY_MAX && (!best || value > best.max)) best = { max: value, raw: amount[1] };
    }
  }
  return best ? { max: best.max, text: `até R$ ${best.raw}` } : null;
}

/**
 * Education levels a text asks for. `loose` also accepts the bare words ("Médio, Superior"), for fields that only
 * talk about education (PCI's "formação").
 */
export function educationFromText(text: string | null | undefined, loose = false): Education[] {
  if (!text) return [];
  const folded = fold(text);
  const found = new Set<Education>();
  const levels: [Education, RegExp, RegExp][] = [
    ["fundamental", /\b(ensino|nivel) fundamental\b|\bfundamental (completo|incompleto)\b|\balfabetizad/, /\bfundamental\b/],
    ["medio", /\b(ensino|nivel) (medio|intermediario)\b|\bmedio (completo|tecnico)\b|\bnivel tecnico\b/, /\bmedio\b|\btecnico\b/],
    ["superior", /\b(ensino|nivel|curso) superior\b|\bsuperior completo\b|\b(?:diploma|curso|nivel) de graduacao\b|\bgraduacao (?:em|completa)\b|\bbacharel|\blicenciatura\b|\bmestrado\b|\bdoutorado\b|\bdiploma de curso superior\b/, /\bsuperior\b/],
  ];
  for (const [level, strict, bare] of levels) {
    if (strict.test(folded) || (loose && bare.test(folded))) found.add(level);
  }
  return EDUCATION_LEVELS.filter((level) => found.has(level));
}

const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};

function iso(year: number, month: number, day: number): string | null {
  const value = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return year >= 2000 && year <= 2100 && isIsoDate(value) ? value : null;
}

function fullYear(raw: string): number {
  const year = Number(raw);
  return raw.length === 2 ? 2000 + year : year;
}

function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function dayDiff(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

// One date written as "05/01/2027", "5/1/27", "05/01", "2027-01-05", "5 de janeiro de 2027", "1º de março" (after
// `prepare`: folded, without "º"). Never part of a bigger number ("6.397,19", "23106.124124/2024").
const DATE = String.raw`(?:\d{4}-\d{2}-\d{2}|(?<![\d.,/])\d{1,2}[/.]\d{1,2}(?:[/.](?:\d{4}|\d{2}))?(?![\d/]|\.\d)|(?<![\d.,/])\d{1,2}\s+de\s+(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de\s+\d{4})?)`;

function prepare(text: string): string {
  return fold(squash(text)).replace(/[º°]/g, "");
}

/** Folded text that keeps its line breaks (the Diário Oficial's tables come one cell per line). */
function prepareLines(text: string): string {
  return fold(text)
    .replace(/[º°]/g, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n[\s\n]*/g, "\n");
}

/** One date in any of the formats above. A date without year takes `fallbackYear`. */
export function parseDate(text: string | null | undefined, fallbackYear?: number): string | null {
  if (!text) return null;
  const value = prepare(text);
  let match = /^(\d{4})-(\d{2})-(\d{2})(?:[t\s].*)?$/.exec(value);
  if (match) return iso(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2}|\d{4}))?(?:\s.*)?$/.exec(value);
  if (match) {
    const year = match[3] ? fullYear(match[3]) : fallbackYear;
    return year ? iso(year, Number(match[2]), Number(match[1])) : null;
  }
  match = /^(\d{1,2})\s+de\s+([a-z]+)(?:\s+de\s+(\d{4}))?/.exec(value);
  if (match && MONTHS[match[2]]) {
    const year = match[3] ? Number(match[3]) : fallbackYear;
    return year ? iso(year, MONTHS[match[2]], Number(match[1])) : null;
  }
  return null;
}

function hasYear(date: string): boolean {
  return /\d{4}|\d{1,2}[/.]\d{1,2}[/.]\d{2}$/.test(date);
}

// Between the two ends of a period: times, weekdays and a connector ("a", "até", "e encerrando-se às 16h do dia").
const GAP = String.raw`[^\n\d]{0,25}?(?:[\dh:]+\s*(?:horas|hs|h|min)?[^\n\d]{0,25}?)?\b(?:a|ate|e|ao|as|encerrando-se|terminando)\b[^\n\d]{0,40}?(?:[\dh:]+\s*(?:min|horas|hs|h)?[^\n\d]{0,25}?)?`;
const RANGE = new RegExp(String.raw`(${DATE})(${GAP})(${DATE})`, "g");
const DAY_RANGE = /(?<![\d.,/])(\d{1,2})\s+(?:a|e|ate)\s+(\d{1,2})\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de\s+(\d{4}))?/g;
const UNTIL = new RegExp(String.raw`\bate\s+(?:as\s+[\dh:]+\s*(?:min|horas|hs|h)?\s+)?(?:do\s+|o\s+)?(?:dia\s+)?(${DATE})`, "g");
const DAYS_AFTER = /\bate\s+(\d{1,3})\s*(?:\([^)]{1,30}\)\s*)?dias(?:\s+corridos)?\s+(?:a partir|apos|contados?)\s+(?:d[ao]s?\s+)?(?:data\s+d[ae]\s+)?publicacao/g;

// Words that, before "inscrição" in the label of a date, say it is about something else ("isenção da taxa de
// inscrição", "pagamento da inscrição", "novo período de inscrições" when the first one is empty).
const NOT_REGISTRATION = /isencao|taxa|pagamento|boleto|\bgru\b|recurso|resultado|homolog|deferi|convoca|\bprova|titulos|desert|novo periodo|reabert|prorroga|entrevista|matricula|heteroidentifica|laudo|atendimento|condicao especial|nome social|correcao|confirmacao/;
const REGISTRATION_AFTER = /^[\s,]*(?:\([^)]*\)\s*)?,?\s*(?:(?:estarao|serao|ficarao)\s+abertas\s+as\s+inscric|as\s+inscric|para\s+(?:as\s+)?inscric|inscric)/;

type Period = { opensAt: string | null; closesAt: string | null };

/** The text right before a date, back to the sentence start; a date that starts a table row takes the row's label. */
function labelBefore(text: string, at: number): string {
  const lineStart = text.lastIndexOf("\n", at - 1) + 1;
  let label = text.slice(lineStart, at);
  if (label.trim().length < 3 && lineStart > 0) {
    const previous = text.lastIndexOf("\n", lineStart - 2) + 1;
    label = `${text.slice(previous, lineStart - 1)} ${label}`;
  }
  label = label.slice(-260);
  const boundaries = [...label.matchAll(/(?:[a-z]{3,}|\d|\))[.;]\s/g)];
  const last = boundaries.at(-1);
  return last ? label.slice(last.index + last[0].length) : label;
}

function aboutRegistration(text: string, start: number, end: number, strict: boolean): boolean {
  const label = labelBefore(text, start);
  const at = label.search(/inscric/);
  if (at >= 0) {
    const blocker = label.search(NOT_REGISTRATION);
    if (strict ? blocker < 0 : blocker < 0 || at < blocker) return true;
  }
  return REGISTRATION_AFTER.test(text.slice(end, end + 120).split("\n")[0]);
}

/**
 * Registration period in a notice: "As inscrições estarão abertas no dia 21 de dezembro de 2026 até o dia 04 de
 * fevereiro de 2027", "no período de 25/01/2027 a 24/02/2027, estarão abertas as inscrições", "iniciando-se às 08
 * horas do dia 14/01/2027 e encerrando-se às 16 horas do dia 28/01/2027", a schedule row "Período de inscrições |
 * 21/12/2026 a 04/02/2027", "Inscrições: de 5 a 30 de janeiro", "até 60 (sessenta) dias a partir da publicação".
 * The first period whose label talks about registration (not the fee exemption, payment, appeals…) wins. Dates
 * without year take the other end's year, or `refYear` (moved to the next year when that would put the end before
 * `publishedOn`). With `publishedOn`, a period that ended before it is skipped.
 */
export function registrationPeriod(text: string, refYear?: number, publishedOn?: string | null): Period {
  const value = prepareLines(text);
  const candidates: { at: number; end: number; strict: boolean; read: () => Period | null }[] = [];

  const withYear = (date: string, otherYear?: number): string | null => {
    if (hasYear(date)) return parseDate(date);
    const year = otherYear ?? refYear;
    const parsed = parseDate(date, year);
    if (parsed && publishedOn && !otherYear && dayDiff(publishedOn, parsed) < -15) return parseDate(date, (year ?? 0) + 1);
    return parsed;
  };
  const yearOf = (date: string) => (hasYear(date) ? Number(parseDate(date)?.slice(0, 4)) || undefined : undefined);

  for (const m of value.matchAll(RANGE)) {
    candidates.push({
      at: m.index,
      end: m.index + m[0].length,
      strict: false,
      read: () => {
        const closesAt = withYear(m[3]);
        const opensAt = withYear(m[1], closesAt ? Number(closesAt.slice(0, 4)) : yearOf(m[3]));
        if (!closesAt || !opensAt || opensAt > closesAt || dayDiff(opensAt, closesAt) > 200) return null;
        return { opensAt, closesAt };
      },
    });
  }
  for (const m of value.matchAll(DAY_RANGE)) {
    candidates.push({
      at: m.index,
      end: m.index + m[0].length,
      strict: false,
      read: () => {
        const month = MONTHS[m[3]];
        const closesAt = m[4] ? iso(Number(m[4]), month, Number(m[2])) : withYear(`${m[2]} de ${m[3]}`);
        const opensAt = closesAt ? iso(Number(closesAt.slice(0, 4)), month, Number(m[1])) : null;
        return closesAt && opensAt && opensAt <= closesAt ? { opensAt, closesAt } : null;
      },
    });
  }
  for (const m of value.matchAll(UNTIL)) {
    candidates.push({
      at: m.index,
      end: m.index + m[0].length,
      strict: true,
      read: () => {
        const closesAt = withYear(m[1]);
        return closesAt ? { opensAt: null, closesAt } : null;
      },
    });
  }
  if (publishedOn) {
    for (const m of value.matchAll(DAYS_AFTER)) {
      const days = Number(m[1]);
      candidates.push({
        at: m.index,
        end: m.index + m[0].length,
        strict: false,
        read: () => (days > 0 && days <= 180 ? { opensAt: publishedOn, closesAt: addDays(publishedOn, days) } : null),
      });
    }
  }

  candidates.sort((a, b) => a.at - b.at);
  for (const candidate of candidates) {
    if (!aboutRegistration(value, candidate.at, candidate.end, candidate.strict)) continue;
    const period = candidate.read();
    if (!period?.closesAt) continue;
    if (publishedOn && period.closesAt < publishedOn) continue;
    return period;
  }
  return { opensAt: null, closesAt: null };
}

// Changes to the registration period of a listed concurso ------------------------------------------------------------

export type RegistrationChangeKind = "prorrogacao" | "reabertura" | "retificacao";

/** What an act does to registrations, from its heading and first lines: prorrogação, reabertura or retificação. */
export function registrationChangeKind(heading: string, body: string): RegistrationChangeKind | null {
  const head = fold(squash(`${heading} ${body.slice(0, 1200)}`));
  if (!/inscric/.test(fold(body))) return null;
  if (/prorroga/.test(head)) return "prorrogacao";
  if (/reabert|reabre/.test(head)) return "reabertura";
  if (/retifica/.test(head)) return "retificacao";
  return null;
}

// A sentence that moves the registration period: "ficam prorrogadas as inscrições… até 20/01/2027", "o período de
// inscrição passa a ser de 05/01/2027 a 25/01/2027", "reabertura das inscrições no período de…".
const CHANGE_VERB = /prorroga|reabert|reabr|passa(?:m)? a (?:ser|vigorar)|fica(?:m)? (?:alterad|estendid|ampliad)|estend|amplia|novo prazo|nova data/;
const NOT_REGISTRATION_CHANGE = /isencao|taxa|pagamento|boleto|\bgru\b|recurso|resultado|homolog|deferi|laudo|atendimento|condicao especial|heteroidentifica|titulos|\bprova/;
const UNTIL_OR_FOR = new RegExp(String.raw`\b(?:ate|para)\s+(?:as\s+[\dh:]+\s*(?:min|horas|hs|h)?\s+)?(?:do\s+|o\s+)?(?:dia\s+)?(${DATE})`, "g");

/**
 * The new registration period in an act that changes it (prorrogação, reabertura, retificação). A retificação's
 * "leia-se" is read like an opening notice; otherwise the first sentence that moves the registrations ("ficam
 * prorrogadas as inscrições… até 20 de janeiro de 2027") gives a range or the new last day. The new last day must
 * not be before `publishedOn`. Nothing found = null (the listed date stays).
 */
export function registrationChange(text: string, refYear?: number, publishedOn?: string | null): { opensAt: string | null; closesAt: string } | null {
  const value = prepareLines(text);
  const valid = (period: Period | null) => (period?.closesAt && (!publishedOn || period.closesAt >= publishedOn) ? period : null);

  for (const m of value.matchAll(/\bleia-se\b/g)) {
    const rest = value.slice(m.index + m[0].length, m.index + 1600);
    const stop = rest.search(/\bonde se le\b/);
    const read = valid(registrationPeriod(stop >= 0 ? rest.slice(0, stop) : rest, refYear, publishedOn));
    if (read) return { opensAt: read.opensAt, closesAt: read.closesAt! };
  }

  const withYear = (date: string) => {
    if (hasYear(date)) return parseDate(date);
    const parsed = parseDate(date, refYear);
    return parsed && publishedOn && parsed < publishedOn ? parseDate(date, (refYear ?? 0) + 1) : parsed;
  };
  for (const sentence of value.split(/(?<=[a-z)])[.;]\s|\n/)) {
    const verb = sentence.search(CHANGE_VERB);
    const subject = sentence.search(/inscric/);
    if (verb < 0 || subject < 0) continue;
    const from = Math.min(verb, subject);
    const lead = sentence.slice(Math.max(0, subject - 60), subject);
    if (NOT_REGISTRATION_CHANGE.test(lead)) continue;
    const tail = sentence.slice(from);
    const range = new RegExp(RANGE.source).exec(tail);
    if (range) {
      const closesAt = withYear(range[3]);
      const opensAt = closesAt ? (hasYear(range[1]) ? parseDate(range[1]) : parseDate(range[1], Number(closesAt.slice(0, 4)))) : null;
      if (closesAt && opensAt && opensAt <= closesAt && valid({ opensAt, closesAt })) return { opensAt, closesAt };
    }
    const until = [...tail.matchAll(UNTIL_OR_FOR)].at(-1);
    const closesAt = until ? withYear(until[1]) : null;
    if (closesAt && valid({ opensAt: null, closesAt })) return { opensAt: null, closesAt };
  }
  return null;
}

/**
 * Numbers of the editais an act cites, as "206/2026": "Edital nº 206/2026", "EDITAL Nº 1, DE 17 DE DEZEMBRO DE
 * 2026", "Edital nº 160/IFAL, de 16 de dezembro de 2026", "Edital PROGEP nº 002/2026" (leading zeros dropped).
 */
export function editalRefs(text: string): string[] {
  const value = prepare(text);
  const refs = new Set<string>();
  const pattern =
    /\bedita(?:l|is)\b[^.;\n]{0,40}?\bn\s*[.o]?\s*(\d{1,4}(?:\.\d{3})?)((?:\s*[/-]\s*[a-z]{2,15})*)\s*(?:\/\s*(\d{4})\b|[^\d]{0,40}?\bde\s+\d{1,2}\s+de\s+[a-z]+\s+de\s+(\d{4}))/g;
  for (const m of value.matchAll(pattern)) {
    const year = m[3] ?? m[4];
    const number = Number(m[1].replace(".", ""));
    if (number > 0 && year) refs.add(`${number}/${year}`);
  }
  return [...refs];
}

/**
 * The notice sends the registration period to a schedule that is not in the text ("no período descrito no
 * cronograma (Anexo I)"). Called only when no period was read.
 */
export function registrationInAnnex(text: string): boolean {
  const value = prepare(text);
  // Within one sentence; a dot inside a link or a number ("ufr.edu.br", "6.1") does not end it.
  const inSentence = (max: number) => String.raw`(?:[^.;]|[.;](?!\s)){0,${max}}`;
  return new RegExp(String.raw`inscric${inSentence(160)}\b(?:cronograma|anexo [ivx\d]+)\b|\b(?:cronograma|anexo [ivx\d]+)\b${inSentence(80)}inscric`).test(value);
}

/** The registration site the notice names ("inscrições… no endereço eletrônico https://…"), if any. */
export function registrationSite(text: string): string | null {
  for (const sentence of squash(text).split(/(?<=[a-zà-ú)])[.;]\s/i)) {
    // The fee is often paid on another site (a foundation's): that one is not where people register.
    if (!/inscri[çc]/i.test(sentence) || /taxa|pagamento|boleto|\bgru\b|isen[çc]/i.test(sentence)) continue;
    const url = /\bhttps?:\/\/[^\s<>"')]+/i.exec(sentence)?.[0].replace(/[.,;:]+$/, "");
    if (url && url.length <= 300) return url;
  }
  return null;
}

/** "Concurso público" announced in a text (accents and case ignored). */
export function mentionsConcursoPublico(text: string): boolean {
  return /\bconcurso\s+publico\b/.test(fold(text));
}

// A selection for permanent posts: "concurso público", "concurso de provas e títulos", the military "concurso de
// admissão", and the "processo seletivo público" of state companies (not the "simplificado", which is temporary).
const CONCURSO = /\bconcurso\s+(?:publico|de provas|de admissao|para (?:admissao|ingresso|provimento))|\bprocesso seletivo publico(?! simplificado)/;
// Headings of acts about a concurso that is not opening.
const NOT_OPENING = /\b(resultado|homologa|convoca|retifica|classifica|nomea|nomeia|gabarito|prorroga|suspen|cancela|revoga|anula|torna sem efeito|aproveitamento|recurso|reabertura|extrato|contrato\b|dispensa|inexigibilidade|licitacao|pregao|sub judice|inclusao|exclusao|distribuicao|remanescente|validade|etapa|chamada|segunda fase)/;
// What the act does, right after "torna público" or "resolve".
const NOT_ACT = /\b(resultado|homologa|convoca|retifica|classifica|nomea|nomear|gabarito|prorroga|suspen|cancela|revoga|anula|tornar sem efeito|torna sem efeito|aproveitamento|inclusao|exclusao|alteracao|altera\b|alterar|distribuicao|relacao|lista|locais|reabertura|cronograma|chamada|validade|lotacao)/;
// Temporary hiring (Lei 8.745/1993): professor substituto/visitante, "processo seletivo simplificado".
const TEMPORARY = /processo seletivo (?:publico )?simplificado|processo de selecao simplificad|professor(?:a|\(a\)|es)? (?:substitut|visitant)|substituto do magisterio|magisterio superior substitut|contratacao temporaria|tempo determinado|necessidade temporaria|\b8\.745\b/;
// Selections that are not for a job: graduate and undergraduate courses, residency, internships, consultancy.
const NOT_A_JOB = /pos-graduacao|mestrado|doutorado|especializacao|residencia|curso de graduacao|cursos de graduacao|\bsisu\b|vestibular|ano letivo|alunos|estudantes|discentes|\bbolsas?\b|estagio|aquaviarios|consultoria|credenciamento|monitoria/;
// The same in a preamble, where "Doutorado em …" or "Residência Médica em …" are also a professor's requirements: only
// a selection *for* a course or program counts.
const NOT_A_JOB_BODY = /(?:selecao|admissao|ingresso|inscric\w*)[^.]{0,80}(?:programa de pos-graduacao|cursos? de (?:pos-graduacao|mestrado|doutorado|especializacao|graduacao|formacao de aquaviarios))|selecao de (?:alunos|estudantes|discentes|bolsistas|estagiarios)|contratacao de consultori/;
// What an opening says early on; an act about who passed ("vagas remanescentes … candidatos aprovados") does not.
const OPENING_SIGNAL = /abertura|inscric|sera realizado (?:o |um )?concurso|realizacao d[eo] concurso|serao recebidas|estarao abertas|complementar ao edital/;

/** The verdict on one act: null when it opens a concurso, otherwise why not (for the measurement script and tests). */
export function notOpeningReason(heading: string, body: string, year?: number): string | null {
  const head = fold(squash(heading));
  const start = fold(squash(body)).slice(0, 2500);
  if (!CONCURSO.test(`${head} ${start}`)) return "no concurso";
  if (NOT_OPENING.test(head)) return "heading";
  if (TEMPORARY.test(`${head} ${start.slice(0, 1500)}`)) return "temporary";
  if (NOT_A_JOB.test(head) || NOT_A_JOB_BODY.test(start.slice(0, 1500))) return "not a job";
  // The object of "torna público" / "resolve" says what the act does ("torna pública a prorrogação…").
  const act = /\btorna(?:r|m)?\s+(?:publico|publica|publicos|publicas)\b[\s,:]*(?:para (?:o )?conhecimento[^,]{0,40},\s*)?(.{0,60})/.exec(start);
  if (act && NOT_ACT.test(act[1])) return "act";
  const resolve = /\bresolve[\s,:]*(.{0,60})/.exec(start);
  if (resolve && !/^tornar publico/.test(resolve[1]) && NOT_ACT.test(resolve[1])) return "act";
  if (!OPENING_SIGNAL.test(start)) return "no opening signal";
  if (year) {
    // A heading that names an old contest ("… AFRFB - 2014") talks about that contest, not a new one.
    const years = [...head.matchAll(/(?<![\d./-])(?:19|20)\d{2}(?![\d])/g)].map((m) => Number(m[0]));
    if (years.length > 0 && Math.max(...years) < year - 1) return "old contest";
  }
  if (!/inscric(oes|ao)/.test(fold(body))) return "no registration";
  return null;
}

/**
 * Opening notice of a concurso for permanent posts, from its heading (act type, identifica, the lines before the
 * preamble) and body. Plain code, no AI (the cron has no user quota). See `notOpeningReason`.
 */
export function isConcursoOpening(heading: string, body: string, year?: number): boolean {
  return notOpeningReason(heading, body, year) === null;
}

/** Number of vacancies as written: "12 vagas", "1 (uma) vaga", "Total de vagas 3", "cadastro de reserva". */
export function vacanciesFromText(text: string): string | null {
  const folded = fold(text);
  const label = (n: number) => (n === 1 ? "1 vaga" : `${n} vagas`);
  const table = /\btotal de vagas\s*:?\s*(\d{1,5})\b/.exec(folded);
  if (table && Number(table[1]) > 0) return label(Number(table[1]));
  const total = /(?<![\d.,%])(\d{1,5})\s*(?:\([^)]{1,40}\)\s*)?vagas?\b(?!\s+(?:reservad|destinad|para (?:pessoas|candidatos)))/.exec(folded);
  if (total && Number(total[1]) > 0) return label(Number(total[1]));
  if (/cadastro (de )?reserva/.test(folded)) return "cadastro de reserva";
  return null;
}

// First words of a post's name. Keeps "Nível Superior", "Magistério Federal" and sentence fragments out.
const ROLE_HEADS = new Set(
  (
    "administrador advogado agente analista arquiteto arquivista assessor assistente atendente auditor auxiliar " +
    "bibliotecario biologo biomedico bombeiro contador consultor cozinheiro defensor delegado dentista desenhista " +
    "diplomata economista educador enfermeiro engenheiro escrivao escriturario especialista estatistico farmaceutico " +
    "fiscal fisioterapeuta fonoaudiologo geografo geologo gestor guarda inspetor instrutor interprete investigador " +
    "juiz marinheiro medico motorista musico nutricionista odontologo oficial operador papiloscopista pedagogo perito " +
    "pesquisador policial procurador professor programador promotor psicologo quimico regulador revisor secretario " +
    "sociologo soldado tecnico tecnologista terapeuta topografo tradutor vigilante zootecnista aprendiz cadete " +
    "aspirante sargento tenente capitao escrevente oficial-de-justica conselheiro"
  ).split(" "),
);
const CONNECTORS = new Set(["de", "da", "do", "das", "dos", "em", "e"]);
const LOWER_IN_TITLE = new Set(["de", "da", "do", "das", "dos", "em", "e", "a", "o", "para"]);
const EBTT = "Ensino Básico, Técnico e Tecnológico";

function titleCase(role: string): string {
  if (role !== role.toUpperCase()) return role;
  return role
    .toLowerCase()
    .split(" ")
    .map((word, i) =>
      i > 0 && LOWER_IN_TITLE.has(word) ? word : word.replace(/(^|-)(\p{L})/gu, (_, dash: string, letter: string) => dash + letter.toUpperCase()),
    )
    .join(" ");
}

const isCapitalized = (word: string) => /^\p{Lu}/u.test(word);

/** The post's name at the start of `tail`: capitalized words and the connectors between them, nothing else. */
function leadingRole(tail: string): string {
  const words = tail
    .replace(/\((?:a|as|os|es)\)/gi, "")
    .replace(/ensino b[áa]sico,\s*t[ée]cnico e tecnol[óo]gico/gi, "EBTT§")
    .split(/\s+/)
    .filter(Boolean);
  const kept: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i].replace(/[,;:.)]+$/, "");
    const punctuated = word !== words[i];
    if (word === "-" || word === "–" || /\d|[(/$]/.test(word)) break;
    if (CONNECTORS.has(word.toLowerCase()) && i > 0) {
      if (!words[i + 1] || !isCapitalized(words[i + 1]) || punctuated) break;
      kept.push(word);
      continue;
    }
    if (!isCapitalized(word)) break;
    // A one-letter capital after an ALL-CAPS heading is the next sentence ("… DADOS O Diretor-Presidente").
    if (/^[AO]$/.test(word) && i > 0) break;
    kept.push(word);
    if (punctuated) break;
  }
  while (kept.length > 0 && CONNECTORS.has(kept[kept.length - 1].toLowerCase())) kept.pop();
  return kept.join(" ");
}

function cleanRole(raw: string): string | null {
  const role = titleCase(
    raw
      .replace(/\s+\(EBTT\)/i, "")
      .replace(/\s+(?:(?:de|da|do|das|dos|e|em)\s+)?(?:N[íi]vel|Classe|Padr[ãa]o|Quadro|Carreira|Plano|Edital|Processo|Lei|Campus|[ÁA]rea|Regime|Lota[çc][ãa]o)\b.*$/i, "")
      .trim(),
  ).replace(/ebtt§/i, EBTT);
  const first = fold(role.split(/[\s-]/)[0] ?? "");
  const words = role.split(" ").length;
  if (role.length < 4 || role.length > 90 || words > 12 || !ROLE_HEADS.has(first)) return null;
  return role;
}

/** "Analista Judiciário e de Técnico Judiciário" → two posts; "Especialista em Financiamento e Execução de…" → one. */
function splitRoles(phrase: string): string[] {
  const parts = phrase.split(/(\s*,\s*|\s+[eE]\s+(?:(?:de|do|da|DE|DO|DA)\s+)?)/);
  const roles: string[] = [parts[0]];
  for (let i = 1; i < parts.length; i += 2) {
    const next = parts[i + 1] ?? "";
    if (ROLE_HEADS.has(fold(next.split(/[\s-]/)[0] ?? ""))) roles.push(next);
    else roles[roles.length - 1] += parts[i] + next;
  }
  return roles;
}

/**
 * Posts named in a notice: "cargo(s) de X e Y", "Cargo 1: X - Formação…", "com a denominação de X", "vaga(s) de
 * Professor(a) do Magistério Superior". Read line by line in the first 12.000 characters (the heading and the preamble
 * are separate lines; joined, they glue "… DADOS O Diretor-Presidente"). A name must start with a known post word
 * (Analista, Técnico, Professor…): an empty list beats junk. At most 10.
 */
export function rolesFromNotice(text: string): string[] {
  const roles: string[] = [];
  const add = (raw: string) => {
    const role = cleanRole(raw);
    if (!role) return;
    const key = fold(role);
    if (roles.some((other) => fold(other) === key || fold(other).startsWith(`${key} `))) return;
    for (let i = roles.length - 1; i >= 0; i--) if (key.startsWith(`${fold(roles[i])} `)) roles.splice(i, 1);
    roles.push(role);
  };
  // The tail is captured inside a lookahead: one line can name several posts ("30 vagas de A e 116 vagas de B").
  const patterns = [
    /\bcargos?\s+(?:efetivos?\s+|p[úu]blicos?\s+)?(?:de|do|da|para)\s+(?=(.{3,200}))/gi,
    /\bcargo\s*\d{0,2}\s*:\s*(?=(.{3,200}))/gi,
    /\bdenomina[çc][ãa]o\s+de\s+(?=(.{3,200}))/gi,
    /\bvagas?(?:\(s\))?\s+(?:de|para)\s+(?=(\p{Lu}.{2,200}))/giu,
    /\b(?=(professor(?:\(a\)|a|es)?\s+(?:do|da|de)\s+(?:magist[ée]rio superior|ensino b[áa]sico, t[ée]cnico e tecnol[óo]gico|carreira de magist[ée]rio.{0,80})))/gi,
  ];
  for (const line of text.slice(0, 12_000).split("\n")) {
    for (const pattern of patterns) {
      for (const match of line.matchAll(pattern)) {
        for (const piece of splitRoles(leadingRole(match[1]))) {
          add(piece);
          if (roles.length >= 10) return roles;
        }
      }
    }
  }
  return roles;
}

// Bancas that run most Brazilian concursos; the first one named in a notice is taken as the banca. A university that
// runs its own concurso (a commission of its own, no banca named) gets none.
const BANCAS: [RegExp, string][] = [
  [/\bcebraspe\b|\bcespe\b/i, "Cebraspe"],
  [/\bfunda[çc][ãa]o getulio vargas\b|\bFGV\b/, "FGV"],
  [/\bfunda[çc][ãa]o carlos chagas\b|\bFCC\b/, "FCC"],
  [/\bvunesp\b/i, "Vunesp"],
  [/\bcesgranrio\b/i, "Cesgranrio"],
  [/\bIBFC\b|\binstituto brasileiro de forma[çc][ãa]o e capacita/i, "IBFC"],
  [/\binstituto aocp\b|\bAOCP\b/i, "Instituto AOCP"],
  [/\bidecan\b/i, "Idecan"],
  [/\bquadrix\b/i, "Quadrix"],
  [/\bIADES\b/i, "Iades"],
  [/\bconsulplan\b/i, "Consulplan"],
  [/\bfundatec\b/i, "Fundatec"],
  [/\bfunrio\b/i, "Funrio"],
  [/\bcomperve\b/i, "Comperve"],
  [/\bibade\b/i, "Ibade"],
  [/\bselecon\b/i, "Selecon"],
  [/\bfundep\b/i, "Fundep"],
  [/\bcopese\b/i, "Copese"],
  [/\bcomvest\b/i, "Comvest"],
  [/\bcoperve\b/i, "Coperve"],
  [/\bfafipa\b/i, "Fafipa"],
  [/\bobjetiva concursos\b/i, "Objetiva"],
  [/\binstituto access\b/i, "Instituto Access"],
  [/\bfepese\b/i, "Fepese"],
  [/\bIDIB\b/, "IDIB"],
  [/\binstituto verbena\b/i, "Instituto Verbena"],
  [/\blegalle\b/i, "Legalle"],
  [/\bfunda[çc][ãa]o la salle\b/i, "Fundação La Salle"],
  [/\bavan[çc]a sp\b/i, "Avança SP"],
  [/\binstituto mais\b/i, "Instituto Mais"],
  [/\bsous[âa]ndrade\b/i, "Fundação Sousândrade"],
  [/\bfuncern\b/i, "Funcern"],
  [/\bigeduc\b/i, "Igeduc"],
  [/\bn[úu]cleo de concursos\b.{0,30}\bUFPR\b|\bNC\/UFPR\b/i, "NC/UFPR"],
];

/** The banca named first in the first 30.000 characters (later, bibliographies cite "FGV" as a publisher). */
export function bancaFromText(text: string): string | null {
  const head = text.slice(0, 30_000);
  let best: { at: number; name: string } | null = null;
  for (const [pattern, name] of BANCAS) {
    const at = head.search(pattern);
    if (at >= 0 && (!best || at < best.at)) best = { at, name };
  }
  return best?.name ?? null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ordm: "º", ordf: "ª", sect: "§", deg: "°", ndash: "–", mdash: "—" };
// Accented letters (&ccedil; &atilde; &Eacute; …), common in Portuguese HTML.
const MARKS: Record<string, string> = { acute: "\u0301", grave: "\u0300", circ: "\u0302", tilde: "\u0303", uml: "\u0308", cedil: "\u0327" };
for (const letter of "aeioucnAEIOUCN") {
  for (const [name, mark] of Object.entries(MARKS)) {
    const composed = (letter + mark).normalize("NFC");
    if (composed.length === 1) ENTITIES[letter + name] = composed;
  }
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code] ?? ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** HTML fragment → plain text with paragraph breaks kept as newlines. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
