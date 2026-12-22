"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AI_ERROR_MESSAGES, aiErrorMessage, webSearch, webSearchAvailable, type WebSource } from "@/lib/ai";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, keepValues, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { getMyExam } from "@/lib/exams/queries";
import { pciEnabled, searchPciProvas } from "@/lib/pci/client";
import { importErrorMessage } from "@/lib/prior-search/errors";
import { fetchPublicPdf, type DownloadedPdf } from "@/lib/prior-search/fetch";
import { helpRequest, pdfLinksIn, uploadHref, webSearchPrompt, type HelpRequest } from "@/lib/prior-search/model";
import { bancaByName, bancaPriorExams } from "@/lib/prior-search/queries";
import { sha256 } from "@/lib/questions/import";
import { createClient } from "@/lib/supabase/server";

export type PciResult = { id: string; descricao: string; orgao: string | null; ano: string | null; organizadora: string | null; link: string };

export type WebSearchState = {
  error?: string;
  /** Shown once to the person who asked and never stored (Google's grounding terms). */
  web?: { text: string; sources: WebSource[]; suggestionsHtml: string | null; pdfLinks: string[] };
  pci?: PciResult[];
  pciError?: string;
};

/** Web search with the AI provider's own search, and the PCI when authorized (spec §4.5, step 1). */
export async function searchPriorExamsAction(userExamId: string): Promise<WebSearchState> {
  const user = await requireUser();
  const withWeb = webSearchAvailable();
  const withPci = pciEnabled();
  if (!withWeb && !withPci) return { error: AI_ERROR_MESSAGES.not_configured };
  const myExam = await getMyExam(userExamId);
  if (!myExam) return { error: GENERIC_ERROR };
  const banca = await bancaByName(myExam.exam.banca);
  const known = banca ? await bancaPriorExams(banca.id) : [];

  const target = {
    banca: myExam.exam.banca,
    role: myExam.role.name,
    organization: myExam.exam.organization,
    examTitle: myExam.exam.title,
  };
  const [web, pci] = await Promise.all([
    withWeb
      ? (async () => {
          const prompt = webSearchPrompt(target, known);
          const result = await webSearch({
            userId: user.id,
            tier: "light",
            system: prompt.system,
            turns: [{ role: "user", text: prompt.user }],
            maxOutputTokens: 4_096,
            budgetMs: 120_000,
          });
          return { text: result.text, sources: result.grounding.sources, suggestionsHtml: result.grounding.suggestionsHtml, pdfLinks: pdfLinksIn(result.text) };
        })().catch((error: unknown) => ({ error: aiErrorMessage(error) }))
      : null,
    withPci
      ? searchPciProvas([target.banca, target.role].filter(Boolean).join(" "))
          .then((rows) =>
            rows
              .filter((r) => r.link && /^https:\/\//i.test(r.link))
              .slice(0, 20)
              .map((r) => ({
                id: r.id,
                descricao: r.descricao,
                orgao: r.orgao ?? null,
                ano: r.ano == null ? null : String(r.ano),
                organizadora: r.organizadora ?? null,
                link: r.link!,
              })),
          )
          .catch(() => ({ error: "A busca na PCI Concursos não respondeu agora." }))
      : null,
  ]);

  const state: WebSearchState = {};
  if (web && "error" in web) state.error = web.error;
  else if (web) state.web = web;
  if (pci && "error" in pci) state.pciError = pci.error;
  else if (pci) state.pci = pci;
  return state;
}

export type ImportState = FormState & { help?: HelpRequest };

const optionalUrl = z.string().trim().max(2000, "Link longo demais.").default("");
const importSchema = z.object({
  bookletUrl: z.string().trim().min(1, "Cole o link do PDF do caderno de prova.").max(2000, "Link longo demais."),
  answerKeyUrl: optionalUrl,
  pageUrl: optionalUrl,
  banca: z.string().trim().max(80).default(""),
  year: z.string().trim().max(4).default(""),
  organization: z.string().trim().max(160).default(""),
  role: z.string().trim().max(200).default(""),
});

const FIELDS = ["bookletUrl", "answerKeyUrl", "pageUrl", "banca", "year", "organization", "role"];

/**
 * Downloads the public PDFs of a prova (spec §4.5, step 2) into the person's folder of the provas bucket, the same
 * place the browser upload uses, and opens the usual upload and review with them attached. A file already in the
 * bank opens that prova instead. When the download is not allowed, the answer carries the help request (step 3).
 */
export async function importPublicPdfAction(userExamId: string, _prev: ImportState, formData: FormData): Promise<ImportState> {
  const user = await requireUser();
  const values = keepValues(formData, FIELDS);
  const parsed = importSchema.safeParse(Object.fromEntries(FIELDS.map((f) => [f, formData.get(f) ?? ""])));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;
  const myExam = await getMyExam(userExamId);
  if (!myExam) return { error: GENERIC_ERROR, values };
  const banca = await bancaByName(myExam.exam.banca);
  const help = (url: string) =>
    helpRequest({
      banca: form.banca || myExam.exam.banca,
      year: /^\d{4}$/.test(form.year) ? form.year : null,
      organization: form.organization || myExam.exam.organization,
      role: form.role || myExam.role.name,
      pageUrl: form.pageUrl || url,
      bancaWebsite: banca?.website,
    });

  let booklet: DownloadedPdf;
  try {
    booklet = await fetchPublicPdf(form.bookletUrl);
  } catch (error) {
    return { fieldErrors: { bookletUrl: [importErrorMessage(error)] }, values, help: help(form.bookletUrl) };
  }

  const supabase = await createClient();
  const hash = sha256(booklet.bytes);
  // "Reconheça arquivo repetido": the same file is not processed again, as in the browser upload.
  const { data: existing } = await supabase.from("prior_exams").select("id").eq("booklet_sha256", hash).maybeSingle();
  if (existing) redirect(`/questoes/provas/${existing.id}?aviso=prova-repetida`);

  let answerKey: DownloadedPdf | null = null;
  if (form.answerKeyUrl) {
    try {
      answerKey = await fetchPublicPdf(form.answerKeyUrl);
    } catch (error) {
      return {
        fieldErrors: { answerKeyUrl: [`${importErrorMessage(error)} Você pode deixar o gabarito em branco e anexá-lo depois.`] },
        values,
        help: help(form.answerKeyUrl),
      };
    }
  }

  const stored: string[] = [];
  const store = async (file: DownloadedPdf) => {
    const path = `${user.id}/${randomUUID()}.pdf`;
    const { error } = await supabase.storage.from("provas").upload(path, file.bytes, { contentType: "application/pdf", upsert: false });
    if (error) throw error;
    stored.push(path);
    return path;
  };
  let bookletPath: string;
  let answerKeyPath: string | undefined;
  try {
    bookletPath = await store(booklet);
    if (answerKey) answerKeyPath = await store(answerKey);
  } catch {
    if (stored.length) await supabase.storage.from("provas").remove(stored);
    return { error: "Baixamos o arquivo, mas não conseguimos guardá-lo. Tente de novo.", values };
  }

  // The upload page attaches these files; left unused, the daily cleanup of orphan uploads removes them.
  redirect(
    uploadHref({
      banca: form.banca || myExam.exam.banca || undefined,
      year: /^\d{4}$/.test(form.year) ? form.year : undefined,
      organization: form.organization || myExam.exam.organization || undefined,
      role: form.role || undefined,
      officialUrl: form.pageUrl || booklet.finalUrl,
      bookletPath,
      bookletName: booklet.fileName,
      answerKeyPath,
      answerKeyName: answerKey?.fileName,
    }),
  );
}
