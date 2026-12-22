import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Bot, RotateCcw, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getOwnMaterial } from "@/lib/materials/queries";
import { formatDateTime } from "@/lib/dates";
import { MarkdownView } from "@/components/materials/markdown-view";
import { SubmitButton } from "@/components/forms";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { restoreVersion } from "../../actions";

export const metadata: Metadata = { title: "Histórico do material" };

export default function HistoryPage({ params, searchParams }: PageProps<"/materiais/[id]/historico">) {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <History params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function History({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireUser()]);
  const material = await getOwnMaterial(id);
  if (!material || (material.kind !== "markdown" && material.kind !== "note") || material.global) notFound();

  const supabase = await createClient();
  const { data: versions } = await supabase
    .from("material_versions")
    .select("version, author_kind, created_at")
    .eq("material_id", id)
    .order("version", { ascending: false })
    .limit(200);
  const selected = Number(query.versao) || material.current_version;
  const { data: shown } = await supabase.from("material_versions").select("version, content").eq("material_id", id).eq("version", selected).maybeSingle();

  return (
    <>
      <PageHeader
        title="Histórico"
        description={`“${material.title}”: ${versions?.length ?? 0} ${versions?.length === 1 ? "versão" : "versões"}. Voltar a uma versão cria uma versão nova; nada se perde.`}
        actions={
          <Button variant="outline" asChild>
            <Link href={`/materiais/${id}`}>
              <ArrowLeft aria-hidden /> Voltar ao material
            </Link>
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ol className="grid content-start gap-1.5" aria-label="Versões">
          {(versions ?? []).map((version) => {
            const active = version.version === selected;
            return (
              <li key={version.version}>
                <Link
                  href={`/materiais/${id}/historico?versao=${version.version}`}
                  aria-current={active ? "true" : undefined}
                  scroll={false}
                  className={`flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors ${active ? "border-ring bg-accent text-accent-foreground" : "bg-card hover:bg-muted"}`}
                >
                  {version.author_kind === "ai" ? <Bot className="size-4 shrink-0" aria-label="Feita pela IA" /> : <UserRound className="size-4 shrink-0" aria-label="Feita por você" />}
                  <span className="flex-1">
                    <span className="font-semibold">Versão {version.version}</span>
                    <span className="block text-muted-foreground">{formatDateTime(version.created_at, user.timezone)}</span>
                  </span>
                  {version.version === material.current_version && <Badge variant="secondary">atual</Badge>}
                </Link>
              </li>
            );
          })}
        </ol>
        <section className="grid content-start gap-4 rounded-xl border bg-card p-5" aria-label={`Versão ${selected}`}>
          {shown ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">Versão {shown.version}</h2>
                {shown.version !== material.current_version && (
                  <form action={restoreVersion.bind(null, id, shown.version)}>
                    <SubmitButton variant="outline" pendingText="Restaurando…">
                      <RotateCcw aria-hidden /> Voltar para esta versão
                    </SubmitButton>
                  </form>
                )}
              </div>
              <MarkdownView content={shown.content} />
            </>
          ) : (
            <p className="text-muted-foreground">Versão não encontrada.</p>
          )}
        </section>
      </div>
    </>
  );
}
