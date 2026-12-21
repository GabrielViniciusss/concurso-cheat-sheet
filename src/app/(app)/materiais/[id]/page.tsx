import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Copy, ExternalLink, FileDown, History, Link2, ListTree, Pencil, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getMaterial, MATERIAL_KINDS, signedPdfUrl, type MaterialDetail } from "@/lib/materials/queries";
import { parseSections } from "@/lib/materials/sections";
import { formatDateTime } from "@/lib/dates";
import { MarkdownView } from "@/components/materials/markdown-view";
import { KIND_ICONS } from "@/components/materials/material-list";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { copyMaterial, deleteMaterial, markReviewed } from "../actions";
import { DeleteMaterial } from "./delete-material";

export const metadata: Metadata = { title: "Material" };

export default function MaterialPage({ params }: PageProps<"/materiais/[id]">) {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={null}>
        <Notice />
      </Suspense>
      <Suspense fallback={<ReaderSkeleton />}>
        <Reader params={params} />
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

async function Body({ material }: { material: MaterialDetail }) {
  if (material.kind === "pdf" && material.file_path) {
    const [viewUrl, downloadUrl] = await Promise.all([
      signedPdfUrl("materials", material.file_path),
      signedPdfUrl("materials", material.file_path, `${material.title}.pdf`),
    ]);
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
        <MarkdownView content={content} />
      </article>
      <aside className="order-first lg:order-none">
        <div className="rounded-xl border bg-card p-3 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-auto">
          <Toc content={content} />
        </div>
      </aside>
    </div>
  );
}

async function Reader({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const material = await getMaterial(id);
  if (!material) notFound();
  const Icon = KIND_ICONS[material.kind];
  const textual = material.kind === "markdown" || material.kind === "note";
  const topics = (material.topics ?? []).filter((link) => link.topic);

  return (
    <div className="grid gap-6">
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
        {!material.reviewed && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-highlight/50 px-3 py-2 text-sm text-highlight-foreground">
            <Sparkles className="size-4" aria-hidden />
            <span className="flex-1">Gerado por IA, não revisado. Confira antes de estudar por ele.</span>
            <form action={markReviewed.bind(null, material.id)}>
              <SubmitButton size="sm" variant="outline" pendingText="Marcando…">
                Marcar como revisado
              </SubmitButton>
            </form>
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
          <Button asChild>
            <Link href={`/materiais/${material.id}/editar`}>
              <Pencil aria-hidden /> Editar
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={`/materiais/${material.id}/ligar`}>
              <Link2 aria-hidden /> Concursos e tópicos
            </Link>
          </Button>
          {textual && (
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
          <DeleteMaterial action={deleteMaterial.bind(null, material.id)} title={material.title} examCount={material.exams.length} />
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
