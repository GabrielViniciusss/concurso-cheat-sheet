import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, ChevronRight, FileStack } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PriorHelpCard } from "@/components/questions/prior-help-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { webSearchAvailable } from "@/lib/ai";
import { pciEnabled } from "@/lib/pci/client";
import { helpRequest, rankPriorExams, ROLE_MATCH_LABELS } from "@/lib/prior-search/model";
import { bancaByName, bancaPriorExams } from "@/lib/prior-search/queries";
import { FORMAT_LABELS } from "@/lib/questions/model";
import { loadExam } from "../../exam-header";
import { PriorSearch } from "./prior-search";

export const metadata: Metadata = { title: "Provas anteriores do concurso" };
// "Procurar na web" waits for an AI call with web search (120 s budget); the PDF import, for up to two 60 s downloads.
export const maxDuration = 300;

export default function PriorExamsPage({ params }: PageProps<"/concursos/[id]/questoes/provas">) {
  return (
    <Suspense fallback={<PriorExamsSkeleton />}>
      <PriorExams params={params} />
    </Suspense>
  );
}

function PriorExamsSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-5 w-full max-w-prose" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

async function PriorExams({ params }: { params: Promise<{ id: string }> }) {
  const myExam = await loadExam(params);
  const banca = await bancaByName(myExam.exam.banca);
  const exams = banca && !banca.originalsHidden ? await bancaPriorExams(banca.id) : [];
  const ranked = rankPriorExams(exams, { role: myExam.role.name, organization: myExam.exam.organization });
  const published = ranked.filter((e) => !e.inReview);
  const questions = published.reduce((sum, e) => sum + e.questionCount, 0);
  const help = helpRequest({
    banca: myExam.exam.banca,
    organization: myExam.exam.organization,
    role: myExam.role.name,
    bancaWebsite: banca?.website,
  });

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button variant="ghost" asChild className="w-fit">
          <Link href={`/concursos/${myExam.id}/questoes`}>
            <ArrowLeft aria-hidden /> Questões
          </Link>
        </Button>
        <h2 className="text-2xl font-semibold">Provas anteriores</h2>
        <p className="max-w-prose text-muted-foreground">
          {myExam.exam.banca
            ? `Provas da ${myExam.exam.banca} no banco, as mais próximas do cargo ${myExam.role.name} primeiro. Falta alguma? Procure na web, importe o PDF público ou envie você mesmo.`
            : "Este concurso ainda não tem banca definida: as provas do banco aparecem aqui quando ela for informada. Você já pode importar ou enviar uma prova."}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="bank-title" className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="bank-title" className="text-lg font-semibold">
              No banco
            </h3>
            {published.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {plural(published.length, "prova", "provas")} · {plural(questions, "questão", "questões")}
              </p>
            )}
          </div>
          {banca?.originalsHidden ? (
            <p className="text-muted-foreground">As questões originais da {banca.name} estão ocultas no banco pela administração.</p>
          ) : ranked.length ? (
            <ul className="divide-y rounded-xl border bg-card">
              {ranked.map((exam) => (
                <li key={exam.id}>
                  <Link href={`/questoes/provas/${exam.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted">
                    <div className="grid min-w-0 flex-1 gap-1">
                      <span className="font-medium">
                        {exam.year} · {exam.organization}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {exam.role} · {FORMAT_LABELS[exam.format]} · {plural(exam.questionCount, "questão", "questões")}
                      </span>
                      <span className="flex flex-wrap gap-1.5">
                        {exam.roleMatch && <Badge variant={exam.roleMatch === "same" ? "default" : "secondary"}>{ROLE_MATCH_LABELS[exam.roleMatch]}</Badge>}
                        {exam.sameOrganization && <Badge variant="secondary">Mesmo órgão</Badge>}
                        {exam.inReview && <Badge variant="outline">Em conferência (sua)</Badge>}
                      </span>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={FileStack} title={myExam.exam.banca ? `Nenhuma prova da ${myExam.exam.banca} ainda` : "Nenhuma prova ainda"}>
              Quando alguém envia e confere uma prova desta banca, ela aparece aqui para todos. Seja a primeira pessoa: procure,
              importe ou envie o PDF.
            </EmptyState>
          )}
          <PriorHelpCard help={help} title="Não achou o PDF? Envie você mesmo" />
        </section>

        <PriorSearch
          userExamId={myExam.id}
          withSearch={webSearchAvailable() || pciEnabled()}
          defaults={{ banca: myExam.exam.banca ?? "", organization: myExam.exam.organization ?? "", role: myExam.role.name }}
        />
      </div>
    </div>
  );
}
