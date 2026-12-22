import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ManualQuestionForm } from "@/components/questions/manual-question-form";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { getQuestion, listSubjects } from "@/lib/questions/queries";
import { updateManualQuestion } from "../../actions";

export const metadata: Metadata = { title: "Editar questão" };

export default function EditQuestionPage({ params }: PageProps<"/questoes/[id]/editar">) {
  return (
    <div className="max-w-reading">
      <PageHeader title="Editar questão" />
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-xl" />}>
        <Form params={params} />
      </Suspense>
    </div>
  );
}

async function Form({ params }: { params: Promise<{ id: string }> }) {
  const [, { id }] = await Promise.all([requireUser(), params]);
  if (!isUuid(id)) notFound();
  const [question, subjects] = await Promise.all([getQuestion(id), listSubjects()]);
  if (!question || question.origin !== "manual" || !question.isMine) notFound();
  return (
    <ManualQuestionForm
      action={updateManualQuestion.bind(null, question.id)}
      subjects={subjects.map((s) => s.name)}
      cancelHref={`/questoes/${question.id}`}
      lockFormat
      defaults={{
        format: question.format,
        statement: question.statement,
        options: question.options.map((o) => o.text),
        answer: question.key?.answer ?? "",
        subject: question.subject?.name ?? "",
        topic: question.topic?.name ?? "",
        difficulty: question.difficulty ? String(question.difficulty) : "",
        explanation: question.key?.explanation ?? "",
      }}
    />
  );
}
