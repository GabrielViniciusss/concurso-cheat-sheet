import Link from "next/link";
import { ExternalLink, FileUp, LifeBuoy, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HelpRequest } from "@/lib/prior-search/model";

// Spec §4.5, step 3: when the PDF could not be downloaded, say exactly which prova is missing, where it is, what to
// download, and open the upload right there. No AI needed; works on the server and inside client components.
export function PriorHelpCard({ help, title, reason }: { help: HelpRequest; title: string; reason?: string }) {
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5" aria-label={title}>
      <h3 className="flex items-center gap-2 font-semibold">
        <LifeBuoy className="size-4 text-primary" aria-hidden />
        {title}
      </h3>
      {reason && <p className="text-sm text-muted-foreground">{reason}</p>}
      <p>
        <span className="rounded-sm bg-highlight/70 px-1 font-medium text-highlight-foreground">{help.missing}</span>
        {!help.yearKnown && <span className="text-muted-foreground"> (a mais recente que você encontrar)</span>}
      </p>
      <ol className="grid list-decimal gap-1.5 pl-5 text-[0.95rem]">
        <li>
          Abra {help.link ? "a página abaixo" : "o site da banca"} ou pesquise a prova. Baixe pelo navegador: se o site pedir
          login ou um teste de robô, é você quem entra, não o site.
        </li>
        <li>
          Baixe o <strong>caderno de questões</strong> do cargo (o PDF com o texto das questões, não a imagem digitalizada) e o{" "}
          <strong>gabarito definitivo</strong> (o publicado depois dos recursos; se só houver o preliminar, envie ele e confira).
        </li>
        <li>Envie os dois aqui. As questões são extraídas do PDF como estão e você confere antes de entrarem no banco.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href={help.uploadHref}>
            <FileUp aria-hidden /> Enviar os arquivos
          </Link>
        </Button>
        {help.link && (
          <Button variant="outline" asChild>
            <a href={help.link.url} target="_blank" rel="noopener noreferrer nofollow">
              <ExternalLink aria-hidden /> {help.link.label}
            </a>
          </Button>
        )}
        <Button variant="ghost" asChild>
          <a href={help.searchUrl} target="_blank" rel="noopener noreferrer nofollow">
            <Search aria-hidden /> Pesquisar no Google
          </a>
        </Button>
      </div>
    </section>
  );
}
