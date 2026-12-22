import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { aiAvailable } from "@/lib/ai";
import { createExam } from "../actions";
import { ExamForm } from "../exam-form";
import { StartReadingForm } from "./start-reading-form";

export const metadata: Metadata = { title: "Novo concurso" };

export default function NewExamPage() {
  return (
    <div className="mx-auto max-w-reading">
      <PageHeader
        title="Novo concurso"
        description="Envie o edital para a IA ler, ou preencha o que já sabe. Tudo pode ser editado depois."
      />
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-xl" />}>
        <NewExamForm />
      </Suspense>
    </div>
  );
}

async function NewExamForm() {
  const user = await requireUser();
  const withAi = aiAvailable();
  return (
    <div className="grid gap-8">
      {withAi ? (
        <StartReadingForm userId={user.id} />
      ) : (
        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          A leitura do edital pela IA não está disponível agora. Preencha na mão: matérias, tópicos e regras vêm no passo
          seguinte.
        </p>
      )}
      <section aria-labelledby="manual-title" className="grid gap-4">
        <h2 id="manual-title" className="font-heading text-xl font-semibold">
          {withAi ? "Ou preencha na mão" : "Preencher na mão"}
        </h2>
        <ExamForm action={createExam} userId={user.id} submitLabel="Criar concurso" cancelHref="/inicio" />
      </section>
    </div>
  );
}
