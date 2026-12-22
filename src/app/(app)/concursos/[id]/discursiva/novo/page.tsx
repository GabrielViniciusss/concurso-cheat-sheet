import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PromptForm } from "@/components/essays/prompt-form";
import { Skeleton } from "@/components/ui/skeleton";
import { rulesHint } from "@/lib/essays/model";
import { loadExam } from "../../exam-header";
import { createPrompt } from "../actions";

export const metadata: Metadata = { title: "Novo tema de discursiva" };

export default function NewEssayPromptPage({ params }: PageProps<"/concursos/[id]/discursiva/novo">) {
  return (
    <Suspense fallback={<Skeleton className="h-[70dvh] rounded-xl" />}>
      <NewPrompt params={params} />
    </Suspense>
  );
}

async function NewPrompt({ params }: { params: Promise<{ id: string }> }) {
  const myExam = await loadExam(params);
  const d = myExam.role.rules.discursive;
  const back = `/concursos/${myExam.id}/discursiva`;
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <Link href={back} className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Discursiva
        </Link>
        <h2 className="text-2xl font-semibold">Novo tema</h2>
        <p className="text-muted-foreground">Copie um tema de prova anterior ou escreva o seu, no formato do edital.</p>
      </div>
      <PromptForm
        action={createPrompt.bind(null, myExam.id)}
        defaults={{ title: "", statement: "", minLines: null, maxLines: d?.lines ?? null, maxScore: d?.maxScore ?? null, rubric: [] }}
        submitLabel="Criar tema"
        cancelHref={back}
        rulesHint={rulesHint(myExam.role.rules)}
      />
    </div>
  );
}
