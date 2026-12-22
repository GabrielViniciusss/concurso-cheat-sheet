import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart3, FileStack, ListChecks, Repeat, Trophy } from "lucide-react";
import { Bank } from "@/components/questions/bank";
import { BankSkeleton } from "@/components/questions/skeletons";
import { Button } from "@/components/ui/button";
import { aiAvailable } from "@/lib/ai";
import { ineditaSubjects } from "@/lib/questions/ineditas";
import { bancaId, editalSubjects } from "@/lib/questions/queries";
import { loadExam } from "../exam-header";
import { IneditaForm } from "./inedita-form";

export const metadata: Metadata = { title: "Questões do concurso" };
// Server actions here include "Perguntar à IA" on each question (AI call budget 50 s) and "Gerar questões
// inéditas" (two AI calls, 270 s in all).
export const maxDuration = 300;

export default function ExamQuestionsPage({ params, searchParams }: PageProps<"/concursos/[id]/questoes">) {
  return (
    <Suspense fallback={<BankSkeleton />}>
      <ExamQuestions params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ExamQuestions({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [myExam, query] = await Promise.all([loadExam(params), searchParams]);
  const withAi = aiAvailable();
  const [subjects, banca, aiSubjects] = await Promise.all([
    editalSubjects(myExam.role.id),
    bancaId(myExam.exam.banca),
    withAi ? ineditaSubjects(myExam.role.id) : Promise.resolve([]),
  ]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h2 className="text-2xl font-semibold">Questões</h2>
          <p className="text-muted-foreground">
            {subjects.length
              ? `Das matérias do edital${myExam.exam.banca ? ` e da ${myExam.exam.banca}` : ""}.`
              : "Cadastre as matérias do edital para filtrar as questões deste concurso."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {banca && myExam.exam.banca && (
            <Button variant="outline" asChild>
              <Link href={`/questoes/bancas/${banca}?concurso=${myExam.id}`}>
                <BarChart3 aria-hidden /> Perfil da banca {myExam.exam.banca}
              </Link>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href="/questoes/listas">
              <ListChecks aria-hidden /> Listas
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/questoes/erros">
              <Repeat aria-hidden /> Erros
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/questoes/ranking">
              <Trophy aria-hidden /> Ranking
            </Link>
          </Button>
          <Button asChild>
            <Link href={`/concursos/${myExam.id}/questoes/provas`}>
              <FileStack aria-hidden /> Provas anteriores
            </Link>
          </Button>
        </div>
      </div>
      {withAi && aiSubjects.length > 0 && (
        <IneditaForm userExamId={myExam.id} subjects={aiSubjects} bancaName={banca ? myExam.exam.banca : null} />
      )}
      <Bank
        params={query}
        scope={{
          path: `/concursos/${myExam.id}/questoes`,
          userExamId: myExam.id,
          subjects: subjects.length ? subjects : undefined,
          banca: banca && myExam.exam.banca ? { id: banca, name: myExam.exam.banca } : null,
        }}
      />
    </div>
  );
}
