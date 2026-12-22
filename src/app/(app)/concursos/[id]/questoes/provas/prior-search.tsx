"use client";

import { useActionState, useRef, useState, type ChangeEvent } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Download, ExternalLink, Globe, Search } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { PriorHelpCard } from "@/components/questions/prior-help-card";
import { Button } from "@/components/ui/button";
import { importPublicPdfAction, searchPriorExamsAction, type ImportState, type PciResult, type WebSearchState } from "./actions";

type Defaults = { banca: string; organization: string; role: string };

// The model's answer is data: Markdown only, raw HTML skipped, no images (no requests to hosts it picked).
/* eslint-disable @typescript-eslint/no-unused-vars */
const markdownComponents: Components = {
  a: ({ node, href, ...props }) => <a href={href} {...props} target="_blank" rel="noopener noreferrer nofollow" />,
};
/* eslint-enable @typescript-eslint/no-unused-vars */

function fileOf(url: string) {
  const last = url.split("?")[0].split("/").pop() ?? url;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function WebResults({ state, onPick }: { state: WebSearchState; onPick: (url: string, as: "booklet" | "answerKey") => void }) {
  const { web, pci } = state;
  return (
    <div className="grid gap-4">
      {web && (
        <div className="grid gap-3 rounded-lg border bg-background p-4">
          <div className="md text-[0.95rem]">
            <Markdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img"]} unwrapDisallowed components={markdownComponents}>
              {web.text || "A busca não trouxe resposta."}
            </Markdown>
          </div>
          {web.pdfLinks.length > 0 && (
            <div className="grid gap-2">
              <h4 className="text-sm font-semibold">PDFs citados na resposta</h4>
              <ul className="grid gap-2">
                {web.pdfLinks.map((url) => (
                  <li key={url} className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2">
                    <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 flex-1 truncate text-sm text-primary hover:underline">
                      {fileOf(url)} <span className="text-muted-foreground">({hostOf(url)})</span>
                    </a>
                    <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={() => onPick(url, "booklet")}>
                      Usar como caderno
                    </Button>
                    <Button type="button" size="sm" variant="ghost" className="min-h-10" onClick={() => onPick(url, "answerKey")}>
                      Usar como gabarito
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {web.sources.length > 0 && (
            <div className="grid gap-1">
              <h4 className="text-sm font-semibold">Fontes</h4>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {web.sources.map((s, i) => (
                  <li key={`${s.url}-${i}`}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-10 items-center gap-1 text-primary hover:underline">
                      <ExternalLink className="size-3.5" aria-hidden /> {s.title || hostOf(s.url)}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {web.suggestionsHtml && (
            // Google's Search Suggestions, shown as delivered, isolated: no scripts, links open in a new tab.
            <iframe
              title="Sugestões da Pesquisa Google"
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              srcDoc={web.suggestionsHtml}
              className="h-24 w-full rounded-md border-0"
            />
          )}
          <p className="text-xs text-muted-foreground">Resultado da busca mostrado só para você; o site não guarda.</p>
        </div>
      )}
      {pci && (
        <div className="grid gap-2">
          <h4 className="text-sm font-semibold">Na PCI Concursos</h4>
          {pci.length ? (
            <ul className="divide-y rounded-lg border bg-background">
              {pci.map((p) => (
                <PciRow key={p.id} prova={p} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhuma prova encontrada na PCI.</p>
          )}
        </div>
      )}
      {state.pciError && <p className="text-sm text-muted-foreground">{state.pciError}</p>}
    </div>
  );
}

function PciRow({ prova }: { prova: PciResult }) {
  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2">
      <span className="min-w-0 flex-1 text-sm">
        <span className="font-medium">{prova.descricao}</span>
        <span className="text-muted-foreground"> · {[prova.organizadora, prova.ano, prova.orgao].filter(Boolean).join(" · ")}</span>
      </span>
      <a href={prova.link} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-10 items-center gap-1 text-sm text-primary hover:underline">
        <ExternalLink className="size-3.5" aria-hidden /> Abrir na PCI
      </a>
    </li>
  );
}

export function PriorSearch({ userExamId, withSearch, defaults }: { userExamId: string; withSearch: boolean; defaults: Defaults }) {
  const [searchState, searchAction] = useActionState<WebSearchState, FormData>(searchPriorExamsAction.bind(null, userExamId), {});
  const [importState, importAction] = useActionState<ImportState, FormData>(importPublicPdfAction.bind(null, userExamId), {});
  const [fields, setFields] = useState({ bookletUrl: "", answerKeyUrl: "", pageUrl: "", year: "", ...defaults });
  const importRef = useRef<HTMLFormElement>(null);
  const errors = importState.fieldErrors ?? {};
  const set = (name: keyof typeof fields) => (event: ChangeEvent<HTMLInputElement>) => setFields((f) => ({ ...f, [name]: event.target.value }));

  const pick = (url: string, as: "booklet" | "answerKey") => {
    setFields((f) => ({ ...f, [as === "booklet" ? "bookletUrl" : "answerKeyUrl"]: url }));
    importRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="grid gap-6">
      {withSearch && (
        <section aria-labelledby="web-title" className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
          <h3 id="web-title" className="flex items-center gap-2 font-semibold">
            <Globe className="size-4 text-primary" aria-hidden /> Procurar na web
          </h3>
          <p className="max-w-prose text-sm text-muted-foreground">
            A IA pesquisa provas anteriores da banca para o seu cargo e traz os links da página da prova e dos PDFs, quando são
            públicos. Gasta a sua cota de IA.
          </p>
          <form action={searchAction}>
            <SubmitButton variant="outline" pendingText="Procurando… (pode levar um minuto)">
              <Search aria-hidden /> Procurar provas
            </SubmitButton>
          </form>
          {searchState.error && (
            <p role="alert" className="text-sm text-destructive">
              {searchState.error}
            </p>
          )}
          {(searchState.web || searchState.pci || searchState.pciError) && <WebResults state={searchState} onPick={pick} />}
        </section>
      )}

      <section aria-labelledby="import-title" className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
        <h3 id="import-title" className="flex items-center gap-2 font-semibold">
          <Download className="size-4 text-primary" aria-hidden /> Importar PDF público
        </h3>
        <p className="max-w-prose text-sm text-muted-foreground">
          Cole o link direto do PDF (de preferência do site da banca ou do órgão). O site baixa só se o arquivo for público: sem
          login, sem teste de robô e com as regras do site para robôs permitindo. Depois você confere os dados e envia para extrair.
        </p>
        <form ref={importRef} action={importAction} className="grid scroll-mt-20 gap-4" noValidate>
          <Field
            label="Link do caderno de prova (PDF)"
            name="bookletUrl"
            type="url"
            inputMode="url"
            required
            placeholder="https://…/caderno.pdf"
            value={fields.bookletUrl}
            onChange={set("bookletUrl")}
            errors={errors.bookletUrl}
          />
          <Field
            label="Link do gabarito definitivo (PDF, opcional)"
            name="answerKeyUrl"
            type="url"
            inputMode="url"
            placeholder="https://…/gabarito.pdf"
            value={fields.answerKeyUrl}
            onChange={set("answerKeyUrl")}
            errors={errors.answerKeyUrl}
          />
          <Field
            label="Página da prova (opcional)"
            name="pageUrl"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={fields.pageUrl}
            onChange={set("pageUrl")}
            errors={errors.pageUrl}
            hint="Vira o link oficial da prova no banco. Sem ela, usamos o link do caderno."
          />
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <Field label="Banca" name="banca" maxLength={80} value={fields.banca} onChange={set("banca")} errors={errors.banca} />
            <Field label="Ano" name="year" inputMode="numeric" maxLength={4} value={fields.year} onChange={set("year")} errors={errors.year} />
          </div>
          <Field label="Órgão" name="organization" maxLength={160} value={fields.organization} onChange={set("organization")} errors={errors.organization} />
          <Field label="Cargo" name="role" maxLength={200} value={fields.role} onChange={set("role")} errors={errors.role} />
          <FormMessage state={importState} />
          <div className="flex justify-end">
            <SubmitButton pendingText="Baixando…">
              <Download aria-hidden /> Baixar e continuar
            </SubmitButton>
          </div>
        </form>
        {importState.help && (
          <PriorHelpCard
            help={importState.help}
            title="Não deu para baixar: envie você mesmo"
            reason="O site não entregou o arquivo para o nosso robô. Com o navegador, você consegue:"
          />
        )}
      </section>
    </div>
  );
}
