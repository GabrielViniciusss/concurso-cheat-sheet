import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { createExam } from "../actions";
import { ExamForm } from "../exam-form";

export const metadata: Metadata = { title: "Novo concurso" };

export default function NewExamPage() {
  return (
    <div className="mx-auto max-w-reading">
      <PageHeader
        title="Novo concurso"
        description="Preencha o que já sabe. Matérias, tópicos e regras da prova vêm no passo seguinte, e tudo pode ser editado depois."
      />
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-xl" />}>
        <NewExamForm />
      </Suspense>
    </div>
  );
}

async function NewExamForm() {
  const user = await requireUser();
  return <ExamForm action={createExam} userId={user.id} submitLabel="Criar concurso" cancelHref="/inicio" />;
}
