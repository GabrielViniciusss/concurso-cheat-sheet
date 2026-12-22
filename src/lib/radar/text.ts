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

/**
 * Highest pay in a long notice, counting only amounts near a word about pay. Keeps the registration fee
 * ("taxa de inscrição: R$ 150,00") out.
 */
export function salaryFromNotice(text: string): { max: number; text: string } | null {
  let best: { max: number; text: string } | null = null;
  const pattern = /(remunera[çc][ãa]o|vencimento|sal[áa]rio|subs[íi]dio|retribui[çc][ãa]o|proventos)([^R$]{0,160}?)R\$\s*([\d.]+,\d{2})/gi;
  for (const match of text.matchAll(pattern)) {
    if (/taxa|inscri/i.test(match[2])) continue;
    const value = moneyValue(match[3], false);
    if (value !== null && value >= 500 && (!best || value > best.max)) {
      best = { max: value, text: `R$ ${match[3]}` };
    }
  }
  return best ? { max: best.max, text: `até ${best.text}` } : null;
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
    ["superior", /\b(ensino|nivel|curso) superior\b|\bsuperior completo\b|\bgraduacao\b|\bbacharel|\blicenciatura\b|\bdiploma de curso superior\b/, /\bsuperior\b/],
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

// One date written as "05/01/2027", "5/1/27", "05/01", "2027-01-05", "5 de janeiro de 2027", "1º de março" (after
// `prepare`: folded, without "º").
const DATE = String.raw`(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|\d{1,2}\s+de\s+[a-z]+(?:\s+de\s+\d{4})?)`;
const TIME = String.raw`(?:[\dh:]+\s*(?:horas|hs|h)?\s+)?`;
const LEAD = String.raw`(?:do\s+|o\s+)?(?:dia\s+)?`;

function prepare(text: string): string {
  return fold(squash(text)).replace(/[º°]/g, "");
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

const DAY_RANGE = new RegExp(String.raw`(?:de|das|entre|periodo de)\s+(\d{1,2})\s+(?:a|e|ate)\s+(\d{1,2})\s+de\s+([a-z]+)(?:\s+de\s+(\d{4}))?`);
const RANGE = new RegExp(
  String.raw`(?:de|das|entre|periodo de|a partir de|desde)\s+${TIME}${LEAD}(${DATE})(?:\s*\([^)]*\))?(?:\s*,?\s*(?:as|a partir das)\s+[\dh:]+\s*(?:horas|hs|h)?)?\s*,?\s*(?:a|e|ate|as)\s+${TIME}${LEAD}(${DATE})`,
);
const UNTIL = new RegExp(String.raw`\bate\s+(?:as\s+)?${TIME}${LEAD}(${DATE})`);

function periodIn(window: string, refYear?: number): { opensAt: string | null; closesAt: string | null } | null {
  let match = DAY_RANGE.exec(window);
  if (match && MONTHS[match[3]]) {
    const year = match[4] ? Number(match[4]) : refYear;
    const closesAt = year ? iso(year, MONTHS[match[3]], Number(match[2])) : null;
    if (closesAt) return { opensAt: iso(year!, MONTHS[match[3]], Number(match[1])), closesAt };
  }
  match = RANGE.exec(window);
  if (match) {
    const rightYear = /(\d{4})/.exec(match[2])?.[1] ?? /[/.](\d{2})$/.exec(match[2])?.[1];
    const year = rightYear ? fullYear(rightYear) : refYear;
    const closesAt = parseDate(match[2], year);
    const opensAt = parseDate(match[1], year);
    if (closesAt) return { opensAt: opensAt && opensAt <= closesAt ? opensAt : null, closesAt };
  }
  match = UNTIL.exec(window);
  const closesAt = match ? parseDate(match[1], refYear) : null;
  return closesAt ? { opensAt: null, closesAt } : null;
}

/**
 * Registration period in a notice: "inscrições ... de 05/01/2027 a 04/02/2027", "no período de 5 a 30 de janeiro de
 * 2027", "das 10h do dia 05/01/2027 às 23h59 do dia 04/02/2027", "inscrições ... até 04/02/2027". Tries each mention
 * of "inscrições" (the first is often the fee). Dates without year take the other end's year, or `refYear`.
 */
export function registrationPeriod(text: string, refYear?: number): { opensAt: string | null; closesAt: string | null } {
  const value = prepare(text);
  let tries = 0;
  for (const mention of value.matchAll(/inscric(oes|ao)/g)) {
    const found = periodIn(value.slice(mention.index, mention.index + 400), refYear);
    if (found) return found;
    if (++tries >= 20) break;
  }
  return { opensAt: null, closesAt: null };
}

/** "Concurso público" announced in a text (accents and case ignored). */
export function mentionsConcursoPublico(text: string): boolean {
  return /\bconcurso\s+publico\b/.test(fold(text));
}

// Notices about a concurso that is not opening (results, calls, corrections, cancellations...).
const NOT_OPENING = /\b(resultado|homologa|convoca|retifica|classifica|nomea|nomeia|gabarito|prorroga|suspen|cancela|revoga|torna sem efeito|aproveitamento|recurso|reabertura de prazo|extrato|contrato|dispensa|inexigibilidade)/;

/**
 * Opening notice of a concurso público: mentions "concurso público" and registration, and its heading (identifica,
 * ementa, first lines) is not about results, calls or corrections. Plain code, no AI (the cron has no user quota).
 */
export function isConcursoOpening(heading: string, body: string): boolean {
  const head = fold(squash(heading));
  const opening = fold(squash(body)).slice(0, 1500);
  if (!mentionsConcursoPublico(`${heading} ${opening}`)) return false;
  if (NOT_OPENING.test(head)) return false;
  // The first lines say what the act does ("torna público o resultado...").
  if (/torna (publico|publica)s?\s+(o|a|os|as)\s+(resultado|homologa|convoca|classifica|gabarito|retifica)/.test(opening.slice(0, 600))) {
    return false;
  }
  if (/processo seletivo simplificado/.test(opening.slice(0, 600)) && !/concurso publico/.test(opening.slice(0, 600))) return false;
  return /inscric(oes|ao)/.test(fold(body));
}

/** Number of vacancies as written: "12 vagas", "1 (uma) vaga", "cadastro de reserva". */
export function vacanciesFromText(text: string): string | null {
  const folded = fold(text);
  const total = /\b(?:total de\s+)?(\d{1,5})\s*(?:\([^)]{1,40}\)\s*)?vagas?\b/.exec(folded);
  if (total && Number(total[1]) > 0) return Number(total[1]) === 1 ? "1 vaga" : `${Number(total[1])} vagas`;
  if (/cadastro (de )?reserva/.test(folded)) return "cadastro de reserva";
  return null;
}

/** Roles named in a notice: "cargo de Analista Judiciário", "cargos de A, B e C", "Cargo: Técnico". */
export function rolesFromNotice(text: string): string[] {
  const clean = squash(text);
  const roles = new Set<string>();
  const patterns = [
    /\b(?:para (?:o|os) )?cargos? (?:de|efetivos? de) ([^.;:()]{3,200})/gi,
    /\bcargos?:\s*([^.;()\n]{3,160})/gi,
    /\bprofessor(?:es)? (?:do |da )?(magist[ée]rio superior|ensino b[áa]sico, t[ée]cnico e tecnol[óo]gico)/gi,
  ];
  for (const pattern of patterns) {
    for (const match of clean.matchAll(pattern)) {
      const raw = match[0].toLowerCase().startsWith("professor") ? `Professor do ${match[1]}` : match[1];
      for (const piece of raw.split(/,\s*|\s+e\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/)) {
        const role = piece
          .replace(/\s+(do quadro|da carreira|do plano|integrantes?|pertencentes?|regidos?|para provimento|no [aâ]mbito|lotad|com lota|nas? (?:cidades?|unidades?|munic)).*$/i, "")
          .replace(/^(?:o|os|a|as)\s+/i, "")
          .trim();
        if (role.length >= 3 && role.length <= 160 && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(role)) roles.add(role);
        if (roles.size >= 20) return [...roles];
      }
    }
  }
  return [...roles];
}

// Bancas that run most Brazilian concursos; the first one named in a notice is taken as the banca.
const BANCAS: [RegExp, string][] = [
  [/\bcebraspe\b|\bcespe\b/i, "Cebraspe"],
  [/\bfunda[çc][ãa]o getulio vargas\b|\bFGV\b/, "FGV"],
  [/\bfunda[çc][ãa]o carlos chagas\b|\bFCC\b/, "FCC"],
  [/\bvunesp\b/i, "Vunesp"],
  [/\bcesgranrio\b/i, "Cesgranrio"],
  [/\bIBFC\b/, "IBFC"],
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
  [/\bIBADE\b/, "Ibade"],
];

export function bancaFromText(text: string): string | null {
  let best: { at: number; name: string } | null = null;
  for (const [pattern, name] of BANCAS) {
    const at = text.search(pattern);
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
