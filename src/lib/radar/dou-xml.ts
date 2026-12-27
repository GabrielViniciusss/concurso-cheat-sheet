// Parser of the Diário Oficial da União XML files that INlabs (Imprensa Nacional open data) ships inside each day's
// ZIP: one file per act, `<código do jornal>_<AAAAMMDD>_<idMateria>[-n].xml` (long acts split in parts -1, -2…), UTF-8
// with BOM. Pure: unit-tested with short snippets in dou-xml.test.ts and text.test.ts; the rules were calibrated on
// the real section 3 ZIPs of 17, 18 and 21/12/2026 (docs/features/radar/sync.md has the measurement).
//
// Schema (element and attribute names, pubDate as dd/mm/aaaa, HTML inside the Texto CDATA, pdfPage as the link):
// - Imprensa Nacional's "Dicionário de Dados do XML" (LAI request NUP 00137.009396/2023-18), reproduced in
//   B. Calderon, TCC UFSC 2023, pp. 25-26 and 34-36:
//   https://repositorio.ufsc.br/bitstream/handle/123456789/253322/TCC%20-%20Barbara%20Calderon.pdf
// - gestaogovbr/Ro-dou @ 29d9b2e: dag_load_inlabs/ro_dou_inlabs_load_pg_dag.py L199-208 (read_xml, pubdate
//   "%d/%m/%Y"); src/hooks/inlabs_hook.py L29 (attachments ANEXO/QUADRO/TABELA) and L544-551 (pdfPage as the href).
// - Real INlabs files: argalvao/DOU_NOTIFICATION @ fbc948f (DB/DOWNLOAD/S02022026/529_20260202_23561397.xml) and
//   zebook-ia/agrfoi @ a2a534a (xml_filtrados/530_20250602_22720758.xml).
// - artType values of concurso notices: HugoCBB/bot-concurso @ ed177bc, app/modules/sources/dou.py L49-106.
//
//   <xml><article id="…" name="EDITAL 7" idOficio="…" pubName="DO3" artType="Edital" pubDate="02/02/2026"
//     artClass="…" artCategory="Ministério da Educação/Universidade Federal de …" artSize="12" artNotes=""
//     numberPage="115" pdfPage="http://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=…&amp;jornal=530&amp;pagina=115"
//     editionNumber="22" highlightType="" highlightPriority="" highlight="" highlightimage="" highlightimagename=""
//     idMateria="23561397">
//     <body><Identifica><![CDATA[Edital Nº 7/2026]]></Identifica><Data><![CDATA[]]></Data><Ementa /><Titulo />
//       <SubTitulo /><Texto><![CDATA[<p class="identifica">…</p><p>…</p>]]></Texto></body><Midias /></article></xml>
//
// The XML has no friendly www.in.gov.br URL (the slug exists only in the portal's search); pdfPage is the link.

import type { DeadlineUpdate } from "./deadline";
import type { RadarItemInput } from "./item";
import {
  bancaFromText,
  clip,
  decodeEntities,
  editalRefs,
  educationFromText,
  fold,
  htmlToText,
  isConcursoOpening,
  parseDate,
  registrationChange,
  registrationChangeKind,
  registrationInAnnex,
  registrationPeriod,
  registrationSite,
  rolesFromNotice,
  salaryFromNotice,
  squash,
  ufFromText,
  ufToRegion,
  vacanciesFromText,
} from "./text";

export type DouArticle = {
  idMateria: string;
  id: string;
  name: string;
  pubName: string;
  artType: string;
  pubDate: string | null; // ISO
  artCategory: string;
  pdfPage: string | null;
  identifica: string;
  ementa: string;
  titulo: string;
  subTitulo: string;
  texto: string; // HTML
};

function attributes(tag: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) result[match[1].toLowerCase()] = decodeEntities(match[2]);
  return result;
}

function unwrap(content: string): string {
  if (content.includes("<![CDATA[")) {
    return [...content.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)].map((m) => m[1]).join("");
  }
  return decodeEntities(content);
}

function element(xml: string, name: string): string {
  const match = new RegExp(`<${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</${name}\\s*>)`, "i").exec(xml);
  return match?.[1] ? unwrap(match[1]).trim() : "";
}

/** One INlabs act file → its fields, or null when it is not an `<article>`. */
export function parseDouArticle(xml: string): DouArticle | null {
  const source = xml.replace(/^\uFEFF/, "");
  const open = /<article\b([^>]*)>/i.exec(source);
  if (!open) return null;
  const attrs = attributes(open[1]);
  const body = source.slice(open.index + open[0].length);
  const pdfPage = attrs.pdfpage?.trim() ?? "";
  return {
    idMateria: attrs.idmateria?.trim() ?? "",
    id: attrs.id?.trim() ?? "",
    name: attrs.name?.trim() ?? "",
    pubName: attrs.pubname?.trim() ?? "",
    artType: squash(attrs.arttype ?? ""),
    pubDate: parseDate(attrs.pubdate ?? ""),
    artCategory: squash(attrs.artcategory ?? ""),
    pdfPage: /^https?:\/\//i.test(pdfPage) ? pdfPage : null,
    identifica: squash(htmlToText(element(body, "Identifica"))),
    ementa: squash(htmlToText(element(body, "Ementa"))),
    titulo: squash(htmlToText(element(body, "Titulo"))),
    subTitulo: squash(htmlToText(element(body, "SubTitulo"))),
    texto: element(body, "Texto"),
  };
}

const ATTACHMENTS = new Set(["anexo", "quadro", "tabela"]);
// Frequent "Edital de …" acts that are never a concurso (bot-concurso counted 388 notifications in 6 days).
const OTHER_EDITAIS = /^edital de (notificacao|intimacao|citacao|leilao|credenciamento|chamamento)/;
// Act types that never open a concurso (seen in real section 3 files, December 2026).
const NOT_OPENING_TYPES = /^(resultado|retificacao|aviso de (prorrogacao|anulacao|licitacao|suspensao|revogacao)|extrato|ratificacao|edital de convocacao|homologacao)/;
const INSTITUTION = /\b(universidade|instituto|tribunal|agencia|fundacao|conselho|prefeitura|camara|banco|empresa|companhia|comando|departamento|policia|ministerio publico|defensoria|secretaria|receita federal|hospital|centro federal|colegio|escola|autarquia|superintendencia|petroleo|caixa)\b/;
// Units inside an órgão that sign its editais but are not who hires.
const SUBUNIT = /^(pro-reitoria|diretoria|coordena|secretaria-adjunta|subsecretaria|secretaria de gestao|departamento de (administracao|gestao|pessoal)|divisao|setor|gabinete|reitoria|campus|comissao|servico de|presidencia|centro de (ciencias|educacao)|faculdade|escola de|instituto de (?!pesquisa)|vice-diretor|\d)/;

/** The órgão from artCategory ("Ministério da Educação/Universidade Federal de X/Pró-Reitoria…"). */
export function organizationOf(category: string): string | null {
  const parts = category
    .split("/")
    .map((part) => squash(part))
    .filter((part) => part && !/^(editais e avisos|prefeituras|entidades de fiscalizacao|poder judiciario|estado d)/.test(fold(part)));
  if (parts.length === 0) return null;
  const institution = [...parts].reverse().find((part) => INSTITUTION.test(fold(part)) && !SUBUNIT.test(fold(part)));
  return institution ?? parts.find((part) => !SUBUNIT.test(fold(part))) ?? parts[parts.length - 1];
}

/**
 * Long acts come split in several files ("…_24776346-1.xml", "-2", …) with the same idMateria; only the first has the
 * identifica. Joins them in page order, so the schedule in the last part is read with the first.
 */
export function mergeDouParts(parts: DouArticle[]): DouArticle {
  const ordered = [...parts].sort((a, b) => Number(a.id) - Number(b.id) || 0);
  const first = ordered.find((part) => part.identifica) ?? ordered[0];
  return { ...first, pdfPage: ordered[0].pdfPage ?? first.pdfPage, texto: ordered.map((part) => part.texto).join("\n") };
}

/** The INlabs links are http; the same viewer answers on https (checked on 2026-12-22). */
function secureLink(url: string | null): string | null {
  return url ? url.replace(/^http:\/\/(pesquisa|www)\.in\.gov\.br\//i, "https://$1.in.gov.br/") : null;
}

/** Lines before the preamble ("O Reitor da Universidade…, no uso de suas atribuições"): the act's own heading. */
function headingLines(lines: string[]): string[] {
  const heading: string[] = [];
  for (const line of lines.slice(0, 5)) {
    if (line.length > 300 || /\bno uso d|\btorna(?:r|m)? p[úu]blic|\bresolve\b|\bfaz saber\b/i.test(line)) break;
    heading.push(line);
  }
  return heading;
}

const MAX_TITLE_NAME = 140;

/** "CONCURSO PÚBLICO DE ADMISSÃO" → "Concurso público de admissão"; mixed case stays. */
function sentenceCase(line: string): string {
  const clean = squash(line);
  if (clean !== clean.toUpperCase()) return clean;
  // Codes keep their capitals: "(CPAEAM/2027)", "CPNU-2".
  const lower = clean
    .split(" ")
    .map((word) => (/[\d/]/.test(word) ? word : word.toLowerCase()))
    .join(" ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** An act → a Radar item when it is the opening notice of a concurso for permanent posts; null otherwise. */
export function douItemFromArticle(article: DouArticle): RadarItemInput | null {
  const type = fold(article.artType);
  if (ATTACHMENTS.has(type) || OTHER_EDITAIS.test(type) || NOT_OPENING_TYPES.test(type)) return null;
  if (!article.identifica && !article.titulo) return null;
  if (!/concurso|processo seletivo/i.test(article.texto)) return null;

  const text = htmlToText(article.texto);
  const name = article.identifica || article.titulo;
  // The first paragraph repeats the identifica.
  const lines = text.split("\n").filter((line) => squash(line) !== squash(name));
  const heading = headingLines(lines);
  const year = article.pubDate ? Number(article.pubDate.slice(0, 4)) : undefined;
  const headingText = [article.artType, article.identifica, article.ementa, article.titulo, article.subTitulo, ...heading].join("\n");
  if (!isConcursoOpening(headingText, text, year)) return null;

  const { opensAt, closesAt } = registrationPeriod(text, year, article.pubDate);
  const salary = salaryFromNotice(text);
  const organization = organizationOf(article.artCategory);
  const place = `${article.artCategory}\n${article.identifica}\n${text.slice(0, 3000)}`.replace(/hor[áa]rio\s+(?:oficial\s+)?de\s+bras[íi]lia(?:\s*[/-]\s*DF)?/gi, "");
  const uf = ufFromText(place);
  // "EDITAL DE 17 DE DEZEMBRO DE 2026" says nothing alone: the heading line names the concurso.
  const numbered = /\bn\s*[.o]?\s*\d/.test(fold(name).replace(/[º°]/g, ""));
  const subject = !numbered && heading[0] && !/^processo n/i.test(fold(heading[0])) ? ` (${clip(sentenceCase(heading[0]), 110)})` : "";
  const shortName = clip(name, MAX_TITLE_NAME) + subject;

  return {
    externalId: article.idMateria || article.id,
    title: organization ? `${organization}: ${shortName}` : shortName,
    organization,
    banca: bancaFromText(text),
    roles: rolesFromNotice([...heading, ...lines.slice(heading.length)].join("\n")),
    vacancies: vacanciesFromText(text.slice(0, 20_000)),
    salaryText: salary?.text ?? null,
    salaryMax: salary?.max ?? null,
    education: educationFromText(text.slice(0, 30_000)),
    uf,
    region: ufToRegion(uf) ?? "nacional",
    opensAt,
    closesAt,
    // The schedule of some notices is an annex the XML does not carry (UFR 19, 21/12/2026): say so instead of nothing.
    deadlineInAnnex: !closesAt && registrationInAnnex(text),
    registrationUrl: registrationSite(text),
    pageUrl: secureLink(article.pdfPage),
    editalUrl: null,
    publishedOn: article.pubDate,
    summary: summaryOf(article.ementa, heading, lines.slice(heading.length)),
  };
}

/**
 * An act that changes the registration period of an earlier edital (prorrogação, reabertura, retificação), with the
 * editais it cites (not its own number) to find the Radar item; null when it is not one or no new date was read.
 */
export function douDeadlineUpdate(article: DouArticle): DeadlineUpdate | null {
  const type = fold(article.artType);
  if (ATTACHMENTS.has(type) || OTHER_EDITAIS.test(type)) return null;
  if (!/concurso|processo seletivo/i.test(article.texto)) return null;
  const text = htmlToText(article.texto);
  const heading = [article.artType, article.identifica, article.ementa, article.titulo, article.subTitulo].join("\n");
  const kind = registrationChangeKind(heading, text);
  if (!kind) return null;
  const year = article.pubDate ? Number(article.pubDate.slice(0, 4)) : undefined;
  const period = registrationChange(text, year, article.pubDate);
  if (!period) return null;
  const own = new Set(editalRefs(article.identifica || article.titulo));
  const refs = editalRefs(`${article.ementa}\n${text.slice(0, 4000)}`).filter((ref) => !own.has(ref));
  if (refs.length === 0) return null;
  return {
    actId: article.idMateria || article.id,
    kind,
    organization: organizationOf(article.artCategory),
    refs,
    publishedOn: article.pubDate,
    opensAt: period.opensAt,
    closesAt: period.closesAt,
    url: secureLink(article.pdfPage),
  };
}

/** Every registration change among one day's acts (split acts joined first). */
export function douDeadlineUpdates(articles: DouArticle[]): DeadlineUpdate[] {
  const byMateria = new Map<string, DouArticle[]>();
  for (const article of articles) {
    const key = article.idMateria || article.id;
    byMateria.set(key, [...(byMateria.get(key) ?? []), article]);
  }
  return [...byMateria.values()].flatMap((parts) => douDeadlineUpdate(mergeDouParts(parts)) ?? []);
}

/** The heading plus what the preamble says the act does ("torna pública a realização de concurso…"), without the legal basis. */
function summaryOf(ementa: string, heading: string[], body: string[]): string {
  if (ementa) return clip(ementa, 500);
  const preamble = body.slice(0, 3).join(" ");
  const act = /\b(?:resolve\s+)?torna(?:r|m)?\s+p[úu]blic[oa]s?\b[^.]{10,400}/i.exec(preamble)?.[0];
  const parts = [...heading.filter((line) => !/^processo n/i.test(fold(line))).map(sentenceCase)];
  if (act) parts.push(act.charAt(0).toUpperCase() + act.slice(1));
  return clip(parts.length > 0 ? parts.join(". ") : body.join(" "), 500);
}

function editalNumber(text: string): string | null {
  const match = /\bn\s*[.o]?\s*(\d{1,4}(?:\.\d{3})?)\s*\/\s*(\d{4})\b/.exec(fold(text).replace(/[º°]/g, ""));
  return match ? `${match[1].replace(".", "")}/${match[2]}` : null;
}

/** "Complementar ao Edital PROGEP nº 206/2026" → "206/2026": one edital per vacancy area, all under the main one. */
function complementOf(article: DouArticle): string | null {
  const heading = fold(htmlToText(article.texto).slice(0, 600));
  const match = /complementar ao edital([^\n]{0,60})/.exec(heading);
  return match ? editalNumber(match[1]) : null;
}

/**
 * Every Radar item among one day's acts. Split acts are joined first. Universities publish a main concurso edital
 * plus one "edital complementar" per vacancy area on the same day (UFU: 1 + 15): the complementary ones are folded
 * into the main item (registration from the earliest opening to the latest closing, posts and vacancies added up),
 * or into the first of them when the main edital is not in the batch.
 */
export function douItemsFromArticles(articles: DouArticle[]): RadarItemInput[] {
  const byMateria = new Map<string, DouArticle[]>();
  for (const article of articles) {
    const key = article.idMateria || article.id;
    byMateria.set(key, [...(byMateria.get(key) ?? []), article]);
  }
  const items: RadarItemInput[] = [];
  const groups = new Map<string, { main?: RadarItemInput; parts: RadarItemInput[] }>();
  for (const parts of byMateria.values()) {
    const article = mergeDouParts(parts);
    const item = douItemFromArticle(article);
    if (!item) continue;
    const complement = complementOf(article);
    const own = editalNumber(article.identifica);
    const key = (number: string) => `${item.organization ?? ""}|${number}`;
    if (complement) {
      const group = groups.get(key(complement)) ?? { parts: [] };
      group.parts.push(item);
      groups.set(key(complement), group);
    } else {
      if (own) {
        const group = groups.get(key(own)) ?? { parts: [] };
        group.main = item;
        groups.set(key(own), group);
      }
      items.push(item);
    }
  }
  for (const { main, parts } of groups.values()) {
    if (parts.length === 0) continue;
    const target = main ?? parts[0];
    if (!main) items.push(target);
    foldComplements(target, main ? parts : parts.slice(1));
  }
  return items;
}

function foldComplements(target: RadarItemInput, parts: RadarItemInput[]) {
  if (parts.length === 0) return;
  const all = [target, ...parts];
  const opens = all.map((item) => item.opensAt).filter((date): date is string => Boolean(date)).sort();
  const closes = all.map((item) => item.closesAt).filter((date): date is string => Boolean(date)).sort();
  target.opensAt = opens[0] ?? null;
  target.closesAt = closes.at(-1) ?? null;
  target.roles = [...new Set(all.flatMap((item) => item.roles ?? []))].slice(0, 10);
  const counts = parts.map((item) => Number(/^(\d+) vagas?$/.exec(item.vacancies ?? "")?.[1] ?? NaN));
  if (counts.every(Number.isFinite)) {
    const total = counts.reduce((sum, n) => sum + n, 0);
    target.vacancies = total === 1 ? "1 vaga" : `${total} vagas`;
  }
  const best = all.reduce<RadarItemInput | null>((top, item) => ((item.salaryMax ?? 0) > (top?.salaryMax ?? 0) ? item : top), null);
  if (best?.salaryMax) {
    target.salaryMax = best.salaryMax;
    target.salaryText = best.salaryText;
  }
  target.education = [...new Set(all.flatMap((item) => item.education ?? []))];
  const placed = all.find((item) => item.uf);
  if (!target.uf && placed) {
    target.uf = placed.uf;
    target.region = placed.region;
  }
  target.summary = clip(`${target.summary ?? ""} (+${parts.length} editais complementares no mesmo dia.)`, 500);
}
