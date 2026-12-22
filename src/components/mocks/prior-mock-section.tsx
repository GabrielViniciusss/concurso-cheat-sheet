import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createPriorMockAction } from "@/app/(app)/concursos/[id]/simulados/actions";
import { listMyExams } from "@/lib/exams/queries";
import type { PriorExam } from "@/lib/questions/queries";
import { createClient } from "@/lib/supabase/server";
import { PriorMockForm } from "./new-mock-forms";

/** "Fazer como simulado" on a published prior exam: pick one of my concursos (the one of the same banca first). */
export async function PriorMockSection({ exam }: { exam: PriorExam }) {
  const supabase = await createClient();
  const [mine, { data: last }] = await Promise.all([
    listMyExams(),
    supabase.from("questions").select("number").eq("prior_exam_id", exam.id).not("number", "is", null).order("number", { ascending: false }).limit(1).maybeSingle(),
  ]);

  return (
    <section aria-labelledby="mock-title" className="grid max-w-reading gap-3 rounded-xl border bg-card p-4 sm:p-6">
      <h2 id="mock-title" className="text-lg font-semibold">
        Fazer como simulado
      </h2>
      {mine.length === 0 ? (
        <>
          <p className="text-muted-foreground">
            O simulado fica dentro de um concurso seu, com o histórico de notas. Cadastre o concurso que você vai fazer e volte aqui.
          </p>
          <div>
            <Button asChild>
              <Link href="/concursos/novo">
                <Plus aria-hidden /> Cadastrar concurso
              </Link>
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Com cronômetro e gabarito só no fim, como no dia da prova.</p>
          <PriorMockForm
            action={createPriorMockAction}
            exams={[{ id: exam.id, label: exam.organization, format: exam.format, questions: exam.questionCount, highest: last?.number ?? exam.questionCount }]}
            concursos={mine.map((m) => ({ id: m.id, label: `${m.exam.title} · ${m.role.name}`, durationMinutes: m.role.rules.durationMinutes }))}
            defaultConcurso={(mine.find((m) => exam.banca && m.exam.banca === exam.banca.name) ?? mine[0]).id}
          />
        </>
      )}
    </section>
  );
}
