import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { formatDaysOff } from "@/lib/schedule/preferences";
import { getPreferences, getSchedule } from "@/lib/schedule/queries";
import { Skeleton } from "@/components/ui/skeleton";
import { loadExam } from "../../exam-header";
import { deleteSchedule, savePreferences } from "../actions";
import { DeleteScheduleForm, PreferencesForm } from "../schedule-forms";

export const metadata: Metadata = { title: "Preferências de estudo" };

export default function PreferencesPage({ params }: PageProps<"/concursos/[id]/cronograma/preferencias">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 max-w-2xl rounded-xl" />}>
      <Preferences params={params} />
    </Suspense>
  );
}

async function Preferences({ params }: { params: Promise<{ id: string }> }) {
  const myExam = await loadExam(params);
  const base = `/concursos/${myExam.id}`;
  const [preferences, schedule] = await Promise.all([getPreferences(myExam.id), getSchedule(myExam.id)]);

  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <Link href={`${base}/cronograma`} className="flex min-h-10 items-center gap-1.5 self-start text-sm text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Cronograma
        </Link>
        <h2 className="text-2xl font-semibold">Preferências de estudo</h2>
        <p className="max-w-2xl text-muted-foreground">Seus dias de estudo e folgas neste concurso. O plano é sempre por conteúdo: o que estudar em cada dia.</p>
      </div>
      <PreferencesForm
        action={savePreferences.bind(null, myExam.id)}
        defaults={{
          weekdays: preferences.weekdays,
          daysOff: formatDaysOff(preferences.daysOff),
          notes: preferences.notes,
        }}
      />
      {schedule && (
        <section aria-labelledby="excluir-cronograma" className="grid max-w-2xl gap-3 rounded-xl border border-destructive/40 p-5">
          <h3 id="excluir-cronograma" className="font-sans text-base font-semibold">
            Excluir o cronograma
          </h3>
          <p className="text-sm text-muted-foreground">
            Apaga todos os dias, blocos e o que já foi marcado como concluído. Os materiais e o edital continuam. Não dá para desfazer.
          </p>
          <DeleteScheduleForm action={deleteSchedule.bind(null, myExam.id)} />
        </section>
      )}
    </div>
  );
}
