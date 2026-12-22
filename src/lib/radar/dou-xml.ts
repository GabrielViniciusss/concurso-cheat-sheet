// Parser of the Diário Oficial da União XML files that INlabs (Imprensa Nacional open data) ships inside each day's
// ZIP: one file per act, `<código do jornal>_<AAAAMMDD>_<idMateria>[-n].xml`, UTF-8 with BOM. Pure: unit-tested with
// a hand-written fixture in dou-xml.test.ts.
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

import type { RadarItemInput } from "./item";
import {
  bancaFromText,
  clip,
  decodeEntities,
  educationFromText,
  fold,
  htmlToText,
  isConcursoOpening,
  mentionsConcursoPublico,
  parseDate,
  registrationPeriod,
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
const INSTITUTION = /\b(universidade|instituto|tribunal|agencia|fundacao|conselho|prefeitura|camara|banco|empresa|comando|departamento|policia|ministerio publico|defensoria|secretaria|hospital|centro federal|colegio|escola|autarquia|superintendencia)\b/;

/** The órgão from artCategory ("Ministério da Educação/Universidade Federal de X/Pró-Reitoria…"). */
export function organizationOf(category: string): string | null {
  const parts = category
    .split("/")
    .map((part) => squash(part))
    .filter((part) => part && !/^(editais e avisos|prefeituras|entidades de fiscalizacao)/.test(fold(part)));
  if (parts.length === 0) return null;
  const institution = [...parts].reverse().find((part) => INSTITUTION.test(fold(part)) && !/^(pro-reitoria|diretoria|coordena)/.test(fold(part)));
  return institution ?? parts[parts.length - 1];
}

/** An act → a Radar item when it is the opening notice of a concurso público; null otherwise. */
export function douItemFromArticle(article: DouArticle): RadarItemInput | null {
  const type = fold(article.artType);
  if (ATTACHMENTS.has(type) || OTHER_EDITAIS.test(type) || type.startsWith("resultado")) return null;
  if (!article.identifica && !article.titulo) return null;

  const text = htmlToText(article.texto);
  const heading = [article.artType, article.identifica, article.ementa, article.titulo, article.subTitulo].join(" ");
  const explicit = type === "edital de concurso publico" && mentionsConcursoPublico(`${heading} ${text}`);
  if (!explicit && !isConcursoOpening(heading, text)) return null;

  const year = article.pubDate ? Number(article.pubDate.slice(0, 4)) : undefined;
  const { opensAt, closesAt } = registrationPeriod(text, year);
  const salary = salaryFromNotice(text);
  const organization = organizationOf(article.artCategory);
  const uf = ufFromText(`${article.artCategory} ${article.identifica} ${text.slice(0, 1500)}`);
  const name = article.identifica || article.titulo;
  // The first paragraph repeats the identifica: the summary starts after it.
  const lines = text.split("\n").filter((line) => squash(line) !== squash(name));

  return {
    externalId: article.idMateria || article.id,
    title: organization ? `${organization}: ${name}` : name,
    organization,
    banca: bancaFromText(text),
    roles: rolesFromNotice(text),
    vacancies: vacanciesFromText(text),
    salaryText: salary?.text ?? null,
    salaryMax: salary?.max ?? null,
    education: educationFromText(text),
    uf,
    region: ufToRegion(uf) ?? "nacional",
    opensAt,
    closesAt,
    pageUrl: article.pdfPage,
    editalUrl: null,
    publishedOn: article.pubDate,
    summary: clip(article.ementa || lines.join(" "), 500),
  };
}
