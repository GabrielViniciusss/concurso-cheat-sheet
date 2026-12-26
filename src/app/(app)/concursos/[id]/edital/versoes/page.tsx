import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, FilePlus2, FileText, History } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { groupChanges, readChanges } from "@/lib/exams/retification";
import { getDraft, listVersions } from "@/lib/exams/retification-server";
import { signedPdfUrl } from "@/lib/materials/queries";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { loadExam } from "../../exam-header";
import { ChangeGroups, ReportRetification } from "../retification-bar";

export const metadata: Metadata = { title: "O que mudou no edital" };

export default function VersionsPage({ params }: PageProps<"/concursos/[id]/edital/versoes">) {
  return (
    <div className="mx-auto grid max-w-reading gap-6">
      <Suspense fallback={<VersionsSkeleton />}>
        <Versions params={params} />
      </Suspense>
    </div>
  );
}

async function Versions({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const { exam } = myExam;
  const base = `/concursos/${myExam.id}/edital`;
  const supabase = await createClient();
  const [versions, draft] = await Promise.all([
    listVersions(supabase, exam.id),
    exam.canEdit ? getDraft(supabase, exam.id) : Promise.resolve(null),
  ]);
  const urls = await Promise.all(versions.map((v) => (v.editalPath ? signedPdfUrl("editais", v.editalPath) : Promise.resolve(null))));
  const oldest = versions.at(-1);

  return (
    <>
      <div className="grid gap-2">
        <Link href={base} className="inline-flex min-h-10 items-center gap-1.5 justify-self-start text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Edital
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-semibold">O que mudou no edital</h2>
          {exam.canEdit && (
            <Button asChild variant={draft ? "default" : "outline"}>
              <Link href={`${base}/retificacao`}>
                <FilePlus2 aria-hidden /> {draft ? "Continuar a retificação" : "Enviar retificação"}
              </Link>
            </Button>
          )}
        </div>
      </div>

      {versions.length === 0 ? (
        <EmptyState icon={History} title="Nenhuma retificação registrada">
          {exam.canEdit
            ? "Quando sair uma retificação, envie o novo PDF: o site mostra aqui o que mudou e avisa quem estuda este concurso."
            : "Quando a administração registrar uma retificação, ela aparece aqui e você recebe um aviso."}
        </EmptyState>
      ) : (
        <ol className="grid gap-5">
          {versions.map((version, index) => {
            const groups = groupChanges(readChanges(version.changes));
            const original = version === oldest && versions.length > 1 && groups.length === 0 && !version.note;
            return (
              <li key={version.id} id={`versao-${version.version}`} className="scroll-mt-24">
                <article className="grid gap-4 rounded-xl border bg-card p-5 sm:p-6" aria-labelledby={`versao-${version.version}-titulo`}>
                  <header className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 id={`versao-${version.version}-titulo`} className="flex items-center gap-2 font-heading text-lg font-semibold">
                      Versão {version.version}
                      {index === 0 && <Badge variant="secondary">atual</Badge>}
                    </h3>
                    {version.publishedAt && (
                      <p className="text-sm text-muted-foreground">
                        {original ? "Cadastrado em" : "Publicada em"} {formatDateTime(version.publishedAt, user.timezone)}
                      </p>
                    )}
                  </header>
                  {version.note && <p className="whitespace-pre-line text-[0.95rem]">{version.note}</p>}
                  {original ? (
                    <p className="text-[0.95rem] text-muted-foreground">Edital antes da primeira retificação.</p>
                  ) : groups.length > 0 ? (
                    <ChangeGroups groups={groups} />
                  ) : (
                    <p className="text-[0.95rem] text-muted-foreground">Nenhuma mudança nos dados do site: veja a nota e o PDF.</p>
                  )}
                  {urls[index] ? (
                    <Button variant="outline" asChild className="justify-self-start">
                      <a href={urls[index]!} target="_blank" rel="noopener noreferrer">
                        <FileText aria-hidden /> PDF da versão {version.version}
                      </a>
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground">Sem PDF nesta versão.</p>
                  )}
                </article>
              </li>
            );
          })}
        </ol>
      )}

      {!exam.canEdit && <ReportRetification userExamId={myExam.id} isPublic={exam.isPublic} />}
    </>
  );
}

function VersionsSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-8 w-72" />
      <Skeleton className="h-48 rounded-xl" />
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}
