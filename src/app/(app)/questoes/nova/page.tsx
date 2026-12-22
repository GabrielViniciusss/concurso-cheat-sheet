import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ManualQuestionForm } from "@/components/questions/manual-question-form";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { listSubjects } from "@/lib/questions/queries";
import { createManualQuestion } from "../actions";

export const metadata: Metadata = { title: "Nova questão" };

export default function NewQuestionPage() {
  return (
    <div className="max-w-reading">
      <PageHeader title="Nova questão" description="Uma questão sua, para resolver e pôr em listas. Só você a vê, até propor que entre no banco." />
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-xl" />}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  await requireUser();
  const subjects = await listSubjects();
  return <ManualQuestionForm action={createManualQuestion} subjects={subjects.map((s) => s.name)} cancelHref="/questoes" />;
}
