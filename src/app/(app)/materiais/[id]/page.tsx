import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, BookMarked, CircleAlert, Copy, ExternalLink, FileDown, Globe, History, Link2, ListTree, LogOut, Pencil, Share2, Sparkles } from "lucide-react";
import { aiAvailable } from "@/lib/ai";
import { pendingForMaterial } from "@/lib/proposals/apply";
import { decideProposalAt } from "@/lib/proposals/actions";
import { ProposalCard } from "@/components/proposals/proposal-card";
import { ProposalPreview } from "@/components/proposals/proposal-preview";
import { requireUser } from "@/lib/auth/session";
import { getMaterial, MATERIAL_KINDS, materialPdfUrl, type MaterialDetail } from "@/lib/materials/queries";
import { listShares, myShareOf } from "@/lib/materials/sharing";
import { formatSectionList, parseSectionList, parseSections, sectionShare } from "@/lib/materials/sections";
import { formatDate, formatDateTime } from "@/lib/dates";
import { isUuid } from "@/lib/exams/queries";
import { getReading } from "@/lib/schedule/queries";
import { MarkdownView } from "@/components/materials/markdown-view";
import { KIND_ICONS } from "@/components/materials/material-list";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/forms";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  copyMaterial,
  deleteMaterial,
  improveWithAi,
  leaveShare,
  markGlobalReviewed,
  markReviewed,
  materialFromSourceWithAi,
  shareMaterial,
  unshareMaterial,
} from "../actions";
import { DeleteMaterial } from "./delete-material";
import { ShareMaterial } from "./share-material";
import { ImproveWithAi, MaterialFromSource } from "./material-ai";

export const metadata: Metadata = { title: "Material" };

// "Melhorar com IA" and "Transformar em material" wait for the AI inside the action.
export const maxDuration = 300;

export default function MaterialPage({ params, searchParams }: PageProps<"/materiais/[id]">) {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={null}>
        <Notice />
      </Suspense>
      <Suspense fallback={<ReaderSkeleton />}>
        <Reader params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function Toc({ content }: { content: string }) {
  const sections = parseSections(content).filter((section) => section.number);
  if (sections.length < 2) return null;
  return (
    <nav aria-label="Índice" className="text-sm">
      <p className="mb-2 flex items-center gap-2 font-semibold">
        <ListTree className="size-4 text-primary" aria-hidden /> Índice
      </p>
      <ol className="grid gap-0.5">
        {sections.map((section) => {
          const level = (section.number?.split(".").length ?? 1) - 1;
          return (
            <li key={section.id} style={{ paddingLeft: `${level * 0.9}rem` }}>
              <a href={`#${section.id}`} className="flex min-h-8 items-baseline gap-2 rounded-md px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                <span className="font-mono text-xs tabular-nums">{section.number}</span>
                <span>{section.title}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

async function Body({ material, focus }: { material: MaterialDetail; focus?: number[] }) {
  if (material.kind === "pdf" && material.file_path) {
    const [viewUrl, downloadUrl] = await Promise.all([materialPdfUrl(material), materialPdfUrl(material, true)]);
    if (!viewUrl) return <p className="text-destructive">Não foi possível abrir o PDF agora. Tente recarregar a página.</p>;
    return (
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <a href={viewUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden /> Abrir PDF
            </a>
          </Button>
          {downloadUrl && (
            <Button variant="outline" asChild>
              <a href={downloadUrl}>
                <FileDown aria-hidden /> Baixar
              </a>
            </Button>
          )}
        </div>
        <iframe src={viewUrl} title={material.title} className="hidden h-[80dvh] w-full rounded-xl border bg-card md:block" />
        <p className="text-sm text-muted-foreground md:hidden">No celular, o PDF abre no leitor do aparelho.</p>
      </div>
    );
  }
  if (material.kind === "link" && material.url) {
    return (
      <div className="grid gap-4 rounded-xl border bg-card p-5">
        <a href={material.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2 font-medium break-all text-primary underline underline-offset-3">
          <ExternalLink className="size-4 shrink-0" aria-hidden />
          {material.url}
        </a>
        {material.content && <MarkdownView content={material.content} />}
      </div>
    );
  }
  const content = material.content ?? "";
  if (!content.trim()) return <p className="text-muted-foreground">Este material ainda está vazio. Use “Editar” para escrever.</p>;
  if (material.kind === "note") {
    return (
      <div className="max-w-reading rounded-xl border bg-card p-5">
        <MarkdownView content={content} />
      </div>
    );
  }
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <article className="max-w-reading min-w-0">
        <MarkdownView content={content} focus={focus} />
      </article>
      <aside className="order-first lg:order-none">
        <div className="rounded-xl border bg-card p-3 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-auto">
          <Toc content={content} />
        </div>
      </aside>
    </div>
  );
}

// Opened from a block of the schedule (?leitura=…): which sections are for today, how much of the
// text that is, links to each one, and the sections highlighted in the text.
function ReadingBanner({ material, reading }: { material: MaterialDetail; reading: NonNullable<Awaited<ReturnType<typeof getReading>>> }) {
  const tops = reading.sections ? (parseSectionList(reading.sections) ?? []) : [];
  const markdown = material.kind === "markdown" || material.kind === "note" ? (material.content ?? "") : null;
  const sections = markdown ? parseSections(markdown).filter((section) => section.number && tops.includes(Number(section.number))) : [];
  const share = markdown && tops.length ? sectionShare(markdown, tops).share : null;

  return (
    <section aria-label="Leitura desta sessão" className="grid gap-2 rounded-xl border border-highlight bg-highlight/25 p-4">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
        <BookMarked className="size-4 text-highlight-foreground dark:text-highlight" aria-hidden />
        <span>
          Para esta sessão: {tops.length ? `${tops.length === 1 ? "seção" : "seções"} ${formatSectionList(tops)}` : "o material inteiro"}
          {share !== null && share > 0 && <span className="font-normal text-muted-foreground"> (cerca de {Math.max(1, Math.round(share * 100))}% do arquivo)</span>}
        </span>
      </p>
      {sections.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Seções do dia">
          {sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`} className="flex min-h-9 items-center gap-1.5 rounded-md border bg-background px-2.5 text-sm hover:bg-muted">
                <span className="font-mono text-xs tabular-nums">{section.number}</span> {section.title}
              </a>
            </li>
          ))}
        </ul>
      )}
      {reading.note && <p className="text-sm">{reading.note}</p>}
      <Link href={`/concursos/${reading.userExamId}?dia=${reading.date}`} className="flex min-h-9 items-center gap-1.5 self-start text-sm text-primary hover:underline">
        <ArrowLeft className="size-3.5" aria-hidden /> {reading.blockTitle} · {formatDate(reading.date, { weekday: "short", day: "numeric", month: "short" })}
      </Link>
    </section>
  );
}

async function Reader({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, user, query] = await Promise.all([params, requireUser(), searchParams]);
  const readingId = typeof query.leitura === "string" && isUuid(query.leitura) ? query.leitura : null;
  const [material, found] = await Promise.all([getMaterial(id), readingId ? getReading(readingId) : null]);
  if (!material) notFound();
  // Someone else's material shared with this person: read-only (stage 8).
  if (!material.isOwner) return <SharedReader material={material} copyFailed={query.erro === "copia"} />;
  const reading = found && found.materialId === material.id ? found : null;
  const focus = reading?.sections ? (parseSectionList(reading.sections) ?? undefined) : undefined;
  const Icon = KIND_ICONS[material.kind];
  const textual = material.kind === "markdown" || material.kind === "note";
  const topics = (material.topics ?? []).filter((link) => link.topic);
  const global = material.global;
  const withAi = aiAvailable();
  const [proposals, shares] = await Promise.all([pendingForMaterial(material.id), listShares(material.id)]);
  const here = `/materiais/${material.id}`;

  return (
    <div className="grid gap-6">
      {reading && <ReadingBanner material={material} reading={reading} />}
      <header className="grid gap-3 border-b pb-5">
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Icon className="size-4" aria-hidden />
          {MATERIAL_KINDS[material.kind].label}
          {textual && <span>· versão {material.current_version}</span>}
          <span>· atualizado {formatDateTime(material.updated_at, user.timezone)}</span>
        </p>
        <h1 className="text-3xl font-semibold md:text-4xl">{material.title}</h1>
        {material.source && (
          <p className="text-sm text-muted-foreground">
            Cópia adaptada de{" "}
            <Link href={`/materiais/${material.source.id}`} className="text-primary underline underline-offset-3">
              {material.source.title}
            </Link>
          </p>
        )}
        {global && (
          <p className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
            <Globe className="size-4 text-primary" aria-hidden />
            <span className="flex-1">
              Da <strong>biblioteca comum</strong>: escrito pela IA e compartilhado com todos que estudam este assunto. Para mudar o texto, faça uma
              cópia adaptada; acréscimos pedidos aqui vão para o administrador aprovar.
            </span>
          </p>
        )}
        {!material.reviewed && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-highlight/50 px-3 py-2 text-sm text-highlight-foreground">
            <Sparkles className="size-4" aria-hidden />
            <span className="flex-1">
              {global ? "Gerado por IA, ainda não revisado pelo administrador. Confira antes de estudar por ele." : "Gerado por IA, não revisado. Confira antes de estudar por ele."}
            </span>
            {!global ? (
              <form action={markReviewed.bind(null, material.id)}>
                <SubmitButton size="sm" variant="outline" pendingText="Marcando…">
                  Marcar como revisado
                </SubmitButton>
              </form>
            ) : (
              user.isAdmin && (
                <form action={markGlobalReviewed.bind(null, global.id, here)}>
                  <SubmitButton size="sm" variant="outline" pendingText="Marcando…">
                    Marcar como revisado (admin)
                  </SubmitButton>
                </form>
              )
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5" aria-label="Ligações">
          {material.exams.length === 0 && topics.length === 0 ? (
            <span className="text-sm text-muted-foreground">Não está ligado a nenhum concurso.</span>
          ) : (
            <>
              {material.exams.map((exam) => (
                <Badge key={exam.id} variant="secondary" asChild>
                  <Link href={`/concursos/${exam.id}/materiais`}>{exam.title}</Link>
                </Badge>
              ))}
              {topics.map((link) => (
                <Badge key={link.topic!.id} variant="outline">
                  {link.topic!.text}
                  {link.sections ? ` · seções ${link.sections}` : ""}
                </Badge>
              ))}
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {!global && (
            <Button asChild>
              <Link href={`/materiais/${material.id}/editar`}>
                <Pencil aria-hidden /> Editar
              </Link>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href={`/materiais/${material.id}/ligar`}>
              <Link2 aria-hidden /> Concursos e tópicos
            </Link>
          </Button>
          {textual && !global && (
            <Button variant="outline" asChild>
              <Link href={`/materiais/${material.id}/historico`}>
                <History aria-hidden /> Histórico
              </Link>
            </Button>
          )}
          <form action={copyMaterial.bind(null, material.id, null)}>
            <SubmitButton variant="outline" pendingText="Copiando…">
              <Copy aria-hidden /> Cópia adaptada
            </SubmitButton>
          </form>
          <ShareMaterial
            action={shareMaterial.bind(null, material.id)}
            shares={shares.map((share) => ({ id: share.id, name: share.name, unshare: unshareMaterial.bind(null, material.id, share.id) }))}
          />
          <DeleteMaterial action={deleteMaterial.bind(null, material.id)} title={material.title} examCount={material.exams.length} />
          {withAi && textual && material.content && <ImproveWithAi action={improveWithAi.bind(null, material.id)} global={Boolean(global)} />}
        </div>
        {withAi && (material.kind === "note" || material.kind === "pdf") && (
          <MaterialFromSource action={materialFromSourceWithAi.bind(null, material.id)} kindLabel={material.kind === "pdf" ? "o PDF" : "a anotação"} />
        )}
      </header>
      {proposals.length > 0 && (
        <section aria-labelledby="propostas-material" className="grid gap-3">
          <h2 id="propostas-material" className="font-sans text-base font-semibold">
            Propostas da IA para este material
          </h2>
          {proposals.map((p) => (
            <ProposalCard
              key={p.id}
              proposal={{ id: p.id, kind: p.kind, title: p.title, summary: p.summary, status: p.status, result: p.result, preview: <ProposalPreview proposal={p} /> }}
              action={decideProposalAt.bind(null, [here, "/materiais"], p.id)}
            />
          ))}
        </section>
      )}
      <Body material={material} focus={focus} />
    </div>
  );
}

// What a recipient sees: the text or file, who shared it, and only "make my copy" and "leave".
async function SharedReader({ material, copyFailed }: { material: MaterialDetail; copyFailed: boolean }) {
  const [user, share] = await Promise.all([requireUser(), myShareOf(material.id)]);
  const Icon = KIND_ICONS[material.kind];
  const global = material.global;
  return (
    <div className="grid gap-6">
      <header className="grid gap-3 border-b pb-5">
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Icon className="size-4" aria-hidden />
          {MATERIAL_KINDS[material.kind].label}
          <span>· atualizado {formatDateTime(material.updated_at, user.timezone)}</span>
        </p>
        <h1 className="text-3xl font-semibold md:text-4xl">{material.title}</h1>
        <p className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
          <Share2 className="size-4 text-primary" aria-hidden />
          <span className="flex-1">
            Compartilhado por <strong>{share?.ownerName ?? "outra pessoa"}</strong>. Você lê a versão atual; para mudar, faça sua
            própria cópia.
          </span>
        </p>
        {global && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Globe className="size-4 text-primary" aria-hidden /> Da biblioteca comum: “Adicionar à minha biblioteca” liga o mesmo texto à sua.
          </p>
        )}
        {!material.reviewed && (
          <p className="flex items-center gap-2 rounded-lg bg-highlight/50 px-3 py-2 text-sm text-highlight-foreground">
            <Sparkles className="size-4" aria-hidden /> Gerado por IA, não revisado. Confira antes de estudar por ele.
          </p>
        )}
        {copyFailed && (
          <Alert variant="destructive">
            <CircleAlert aria-hidden />
            <AlertDescription>Não deu para fazer a cópia agora. Tente de novo em instantes.</AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap gap-2">
          <form action={copyMaterial.bind(null, material.id, null)}>
            <SubmitButton pendingText="Copiando…">
              <Copy aria-hidden /> {global ? "Adicionar à minha biblioteca" : "Fazer minha cópia"}
            </SubmitButton>
          </form>
          <form action={leaveShare.bind(null, material.id)}>
            <SubmitButton variant="ghost" pendingText="Saindo…">
              <LogOut aria-hidden /> Sair do compartilhamento
            </SubmitButton>
          </form>
        </div>
      </header>
      <Body material={material} />
    </div>
  );
}

function ReaderSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-10 w-96 max-w-full" />
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
