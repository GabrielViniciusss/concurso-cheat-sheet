import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PromptForm } from "@/components/essays/prompt-form";
import { Skeleton } from "@/components/ui/skeleton";
import { rulesHint } from "@/lib/essays/model";
import { getPrompt } from "@/lib/essays/queries";
import { loadExam } from "../../../exam-header";
import { updatePrompt } from "../../actions";

export const metadata: Metadata = { title: "Editar tema de discursiva" };

export default function EditEssayPromptPage({ params }: PageProps<"/concursos/[id]/discursiva/[promptId]/editar">) {
  return (
    <Suspense fallback={<Skeleton className="h-[70dvh] rounded-xl" />}>
      <EditPrompt params={params} />
    </Suspense>
  );
}

async function EditPrompt({ params }: { params: Promise<{ id: string; promptId: string }> }) {
  const { promptId } = await params;
  const [myExam, prompt] = await Promise.all([loadExam(params), getPrompt(promptId)]);
  if (!prompt || prompt.userExamId !== myExam.id) notFound();
  const back = `/concursos/${myExam.id}/discursiva/${prompt.id}`;
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <Link href={back} className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> {prompt.title}
        </Link>
        <h2 className="text-2xl font-semibold">Editar tema</h2>
        {prompt.attempts.some((a) => a.correction) && (
          <p className="text-muted-foreground">As correções já feitas continuam como estão; as próximas usam o tema e o espelho novos.</p>
        )}
      </div>
      <PromptForm
        action={updatePrompt.bind(null, prompt.id)}
        defaults={{
          title: prompt.title,
          statement: prompt.statement,
          minLines: prompt.minLines,
          maxLines: prompt.maxLines,
          maxScore: prompt.maxScore,
          rubric: prompt.rubric ?? [],
        }}
        submitLabel="Salvar tema"
        cancelHref={back}
        rulesHint={rulesHint(myExam.role.rules)}
      />
    </div>
  );
}
