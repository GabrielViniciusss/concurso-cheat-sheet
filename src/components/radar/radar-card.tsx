import Link from "next/link";
import { CalendarClock, ExternalLink, FileDown, Globe, Plus, SquareArrowOutUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { describeDeadlineChange } from "@/lib/radar/deadline";
import { EDUCATION_LABELS, SOURCE_LABELS, deadline, formatBrl, truncateList } from "@/lib/radar/filter";
import type { RadarItem } from "@/lib/radar/queries";
import { cn } from "@/lib/utils";

const TONE: Record<ReturnType<typeof deadline>["tone"], string> = {
  open: "text-foreground",
  soon: "rounded-sm bg-highlight/70 px-1 text-highlight-foreground",
  closed: "text-muted-foreground",
  unknown: "text-muted-foreground",
};

function joinHref(item: RadarItem): string {
  if (item.myExamId) return `/concursos/${item.myExamId}`;
  if (item.examId) return `/radar/entrar/${item.examId}`;
  return `/concursos/novo?radar=${item.id}`;
}

export function RadarCard({ item, today }: { item: RadarItem; today: string }) {
  // A schedule only in an annex the Diário Oficial text does not carry: say where to look instead of "não informado".
  const due =
    !item.closesAt && item.deadlineInAnnex
      ? { label: "Prazo de inscrição no cronograma (anexo) do edital: confira no Diário Oficial ou no site das inscrições", tone: "unknown" as const }
      : deadline(item.closesAt, today);
  const lastChange = item.deadlineChanges.at(-1);
  const roles = truncateList(item.roles, 4);
  const pay = item.salaryText ?? (item.salaryMax ? `até ${formatBrl(item.salaryMax)}` : null);
  const place = [item.uf, item.region === "nacional" && !item.uf ? "Nacional" : null].filter(Boolean).join(" · ");

  return (
    <article className="grid gap-3 rounded-xl border bg-card p-5" aria-labelledby={`radar-${item.id}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="outline">{SOURCE_LABELS[item.source]}</Badge>
        {place && <Badge variant="secondary">{place}</Badge>}
        {item.education.map((level) => (
          <Badge key={level} variant="secondary">
            {EDUCATION_LABELS[level]}
          </Badge>
        ))}
      </div>

      <div className="grid gap-1">
        <h3 id={`radar-${item.id}`} className="font-sans text-lg leading-snug font-semibold">
          {item.title}
        </h3>
        {(item.organization || item.banca) && (
          <p className="text-sm text-muted-foreground">
            {[item.organization && item.organization !== item.title ? item.organization : null, item.banca ? `Banca: ${item.banca}` : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </div>

      <dl className="grid gap-1 text-[0.95rem]">
        {roles.shown.length > 0 && (
          <div className="flex gap-1.5">
            <dt className="shrink-0 text-muted-foreground">Cargos:</dt>
            <dd className="line-clamp-2">
              {roles.shown.join(", ")}
              {roles.more > 0 && ` e mais ${roles.more}`}
            </dd>
          </div>
        )}
        {item.vacancies && item.vacancies !== pay && (
          <div className="flex gap-1.5">
            <dt className="shrink-0 text-muted-foreground">Vagas:</dt>
            <dd className="line-clamp-2">{item.vacancies}</dd>
          </div>
        )}
        {pay && (
          <div className="flex gap-1.5">
            <dt className="shrink-0 text-muted-foreground">Salário:</dt>
            <dd className="line-clamp-2">{pay}</dd>
          </div>
        )}
        <div className="flex items-start gap-1.5">
          <dt className="sr-only">Inscrições</dt>
          <dd className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <CalendarClock className="size-4 text-primary" aria-hidden />
            {item.closesAt && (
              <span>
                {item.opensAt ? `De ${formatDate(item.opensAt, { day: "numeric", month: "short" })} a ` : "Até "}
                {formatDate(item.closesAt)}
              </span>
            )}
            <strong className={cn("font-semibold", TONE[due.tone])}>{due.label}</strong>
          </dd>
        </div>
        {lastChange && (
          <div className="text-sm text-muted-foreground">
            <dt className="sr-only">Mudança no prazo</dt>
            <dd>
              {describeDeadlineChange(lastChange)}
              {lastChange.url && (
                <>
                  {" · "}
                  <a href={lastChange.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center underline underline-offset-2">
                    ver o ato
                  </a>
                </>
              )}
            </dd>
          </div>
        )}
      </dl>

      {item.summary && item.source !== "catalog" && <p className="line-clamp-3 text-sm text-muted-foreground">{item.summary}</p>}

      <div className="flex flex-wrap gap-2 pt-1">
        <Button asChild>
          <Link href={joinHref(item)}>
            {item.myExamId ? (
              <>
                <SquareArrowOutUpRight aria-hidden /> Abrir meu concurso
              </>
            ) : (
              <>
                <Plus aria-hidden /> Vou fazer esse
              </>
            )}
          </Link>
        </Button>
        {item.pageUrl && (
          <Button variant="outline" asChild>
            <a href={item.pageUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden /> {item.source === "dou" ? "Ver no Diário Oficial" : "Página do concurso"}
            </a>
          </Button>
        )}
        {item.registrationUrl && (
          <Button variant="outline" asChild>
            <a href={item.registrationUrl} target="_blank" rel="noopener noreferrer">
              <Globe aria-hidden /> Site das inscrições
            </a>
          </Button>
        )}
        {item.editalUrl && (
          <Button variant="outline" asChild>
            <a href={item.editalUrl} target="_blank" rel="noopener noreferrer">
              <FileDown aria-hidden /> Baixar edital
            </a>
          </Button>
        )}
      </div>
    </article>
  );
}
