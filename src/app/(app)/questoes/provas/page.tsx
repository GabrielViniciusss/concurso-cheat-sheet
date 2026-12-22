import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, FileStack, FileUp } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ListSkeleton } from "@/components/questions/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FORMAT_LABELS, sourceLine } from "@/lib/questions/model";
import { listPriorExams, type PriorExam } from "@/lib/questions/queries";

export const metadata: Metadata = { title: "Provas anteriores" };

export default function ExamsPage() {
  return (
    <>
      <PageHeader
        title="Provas anteriores"
        description="Cada prova enviada vira questões no banco depois da conferência. Um mesmo arquivo não é processado duas vezes."
        actions={
          <Button asChild>
            <Link href="/questoes/provas/nova">
              <FileUp aria-hidden /> Enviar prova
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <Exams />
      </Suspense>
    </>
  );
}

function ExamRow({ exam }: { exam: PriorExam }) {
  return (
    <li>
      <Link href={`/questoes/provas/${exam.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted">
        <div className="grid min-w-0 flex-1 gap-1">
          <span className="font-medium">{sourceLine({ banca: exam.banca?.name, year: exam.year, organization: exam.organization })}</span>
          <span className="text-sm text-muted-foreground">
            {exam.role} · {FORMAT_LABELS[exam.format]} · {exam.questionCount} {exam.questionCount === 1 ? "questão" : "questões"}
          </span>
        </div>
        {exam.status === "review" && <Badge variant="outline">Em conferência</Badge>}
        {exam.hidden && <Badge variant="destructive">Oculta</Badge>}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}

async function Exams() {
  const exams = await listPriorExams();
  if (!exams.length) {
    return (
      <EmptyState
        icon={FileStack}
        title="Nenhuma prova ainda"
        action={
          <Button asChild>
            <Link href="/questoes/provas/nova">
              <FileUp aria-hidden /> Enviar a primeira
            </Link>
          </Button>
        }
      >
        Envie o caderno e o gabarito de uma prova anterior da sua banca. As questões entram no banco para todos depois
        que você conferir a extração.
      </EmptyState>
    );
  }
  const review = exams.filter((e) => e.status === "review");
  const published = exams.filter((e) => e.status === "published");
  return (
    <div className="grid gap-8">
      {review.length > 0 && (
        <section aria-labelledby="review-title" className="grid gap-3">
          <h2 id="review-title" className="text-lg font-semibold">
            Em conferência
          </h2>
          <ul className="divide-y rounded-xl border bg-card">
            {review.map((exam) => (
              <ExamRow key={exam.id} exam={exam} />
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="published-title" className="grid gap-3">
        <h2 id="published-title" className="text-lg font-semibold">
          No banco
        </h2>
        {published.length ? (
          <ul className="divide-y rounded-xl border bg-card">
            {published.map((exam) => (
              <ExamRow key={exam.id} exam={exam} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Nenhuma prova publicada ainda.</p>
        )}
      </section>
    </div>
  );
}
