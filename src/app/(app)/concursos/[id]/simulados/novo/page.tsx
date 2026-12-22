import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, FileUp } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { BankMockForm, PriorMockForm, SheetMockForm } from "@/components/mocks/new-mock-forms";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import type { MyExam } from "@/lib/exams/queries";
import { defaultDisciplines } from "@/lib/mocks/build";
import { editalDisciplines } from "@/lib/mocks/create";
import { sourceLine } from "@/lib/questions/model";
import { listPriorExams } from "@/lib/questions/queries";
import { loadExam } from "../../exam-header";
import { createBankMockAction, createPriorMockAction, createSheetMockAction } from "../actions";

export const metadata: Metadata = { title: "Novo simulado" };

const MODES = {
  banco: "Do banco, pelas regras",
  prova: "Prova anterior",
  pdf: "Prova em PDF",
} as const;
type Mode = keyof typeof MODES;

export default function NewMockPage({ params, searchParams }: PageProps<"/concursos/[id]/simulados/novo">) {
  return (
    <Suspense fallback={<NewMockSkeleton />}>
      <NewMock params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function NewMockSkeleton() {
  return (
    <div className="grid max-w-reading gap-4" aria-label="Carregando">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

async function NewMock({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, myExam, query] = await Promise.all([requireUser(), loadExam(params), searchParams]);
  const mode: Mode = query.modo === "prova" || query.modo === "pdf" ? query.modo : "banco";
  const base = `/concursos/${myExam.id}/simulados/novo`;

  return (
    <div className="grid max-w-reading gap-6">
      <Link href={`/concursos/${myExam.id}/simulados`} className="inline-flex min-h-10 w-fit items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Simulados
      </Link>
      <h2 className="text-2xl font-semibold">Novo simulado</h2>
      <nav aria-label="Tipo de simulado" className="flex flex-wrap gap-2">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <Link
            key={m}
            href={m === "banco" ? base : `${base}?modo=${m}`}
            aria-current={mode === m ? "page" : undefined}
            className="inline-flex min-h-10 items-center rounded-full border px-3 text-sm font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
          >
            {MODES[m]}
          </Link>
        ))}
      </nav>
      {mode === "banco" && <BankMode myExam={myExam} />}
      {mode === "prova" && <PriorMode myExam={myExam} />}
      {mode === "pdf" && (
        <>
          <p className="text-muted-foreground">
            Para uma prova que não está no banco: você lê o PDF e marca as respostas numa folha ao lado, com cronômetro. O gabarito pode
            ser digitado agora ou depois.
          </p>
          <SheetMockForm key={myExam.id} action={createSheetMockAction.bind(null, myExam.id)} userId={user.id} />
        </>
      )}
    </div>
  );
}

async function BankMode({ myExam }: { myExam: MyExam }) {
  const disciplines = (await editalDisciplines(myExam.role.id)).map((d) => d.name);
  const rules = myExam.role.rules;
  return (
    <>
      <p className="text-muted-foreground">
        Questões do banco, no formato e na divisão de blocos do edital, com peso, desconto por erro e mínimos. Primeiro as da banca do
        concurso e as que você ainda não resolveu.
      </p>
      <BankMockForm
        key={myExam.id}
        action={createBankMockAction.bind(null, myExam.id)}
        rules={{ blocks: rules.blocks, minTotal: rules.minTotal, durationMinutes: rules.durationMinutes }}
        disciplines={disciplines}
        defaults={defaultDisciplines(
          rules.blocks.map((b) => b.name),
          disciplines,
        )}
        banca={myExam.exam.banca}
      />
    </>
  );
}

async function PriorMode({ myExam }: { myExam: MyExam }) {
  const all = await listPriorExams();
  const banca = myExam.exam.banca;
  const exams = all
    .filter((e) => e.status === "published" && !e.hidden)
    .sort((a, b) => Number(b.banca?.name === banca && !!banca) - Number(a.banca?.name === banca && !!banca) || b.year - a.year);

  if (!exams.length) {
    return (
      <EmptyState
        icon={FileUp}
        title="Nenhuma prova anterior no banco"
        action={
          <Button asChild>
            <Link href="/questoes/provas/nova">
              <FileUp aria-hidden /> Enviar prova
            </Link>
          </Button>
        }
      >
        Envie o PDF de uma prova anterior: as questões são extraídas e você pode fazê-la como simulado. Ou use “Prova em PDF” para
        responder numa folha ao lado do arquivo.
      </EmptyState>
    );
  }

  return (
    <>
      <p className="text-muted-foreground">
        Uma prova anterior inteira, corrigida pelo gabarito oficial.{banca ? ` As da ${banca} aparecem primeiro.` : ""}
      </p>
      <PriorMockForm
        key={myExam.id}
        action={createPriorMockAction}
        exams={exams.map((e) => ({
          id: e.id,
          label: `${sourceLine({ banca: e.banca?.name, year: e.year })} · ${e.organization} · ${e.role}`,
          format: e.format,
          questions: e.questionCount,
          highest: e.questionCount,
        }))}
        concursos={[{ id: myExam.id, label: myExam.exam.title, durationMinutes: myExam.role.rules.durationMinutes }]}
      />
    </>
  );
}
