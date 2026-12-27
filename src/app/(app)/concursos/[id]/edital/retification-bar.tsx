import Link from "next/link";
import { FilePlus2, History, MessagesSquare } from "lucide-react";
import type { MyExam } from "@/lib/exams/queries";
import { getDraft, retiredTopics } from "@/lib/exams/retification-server";
import { createClient } from "@/lib/supabase/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

// Pieces of the retificação shown on the Edital page and on its sub-pages.

/** "O que mudou" and "Enviar retificação" on the Edital page, or the retificação under way. */
export async function EditalVersionsBar({ myExam }: { myExam: MyExam }) {
  const supabase = await createClient();
  const base = `/concursos/${myExam.id}/edital`;
  const [published, draft] = await Promise.all([
    supabase.from("exam_edital_versions").select("id", { count: "exact", head: true }).eq("exam_id", myExam.exam.id).eq("status", "published"),
    myExam.exam.canEdit ? getDraft(supabase, myExam.exam.id) : Promise.resolve(null),
  ]);
  const versions = published.count ?? 0;
  if (versions === 0 && !myExam.exam.canEdit) return null;

  return (
    <div className="grid gap-3">
      {draft && (
        <Alert>
          <FilePlus2 aria-hidden />
          <AlertTitle>Retificação em andamento</AlertTitle>
          <AlertDescription>
            <p>Edite o que mudou e conclua: só então quem estuda este concurso é avisado.</p>
            <Button asChild className="mt-2">
              <Link href={`${base}/retificacao`}>Continuar a retificação</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        {versions > 0 && (
          <Button variant="outline" asChild>
            <Link href={`${base}/versoes`}>
              <History aria-hidden /> O que mudou no edital
            </Link>
          </Button>
        )}
        {myExam.exam.canEdit && !draft && (
          <Button variant="outline" asChild>
            <Link href={`${base}/retificacao`}>
              <FilePlus2 aria-hidden /> Enviar retificação
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}

/** For whoever cannot edit a catalog concurso: retificações go through the administration. */
export function ReportRetification({ userExamId, isPublic }: { userExamId: string; isPublic: boolean }) {
  return (
    <div className="grid gap-3 rounded-xl border bg-card p-5 text-[0.95rem]">
      <p>
        Só a administração registra retificações deste concurso. Viu uma retificação que ainda não está aqui? Avise no
        fórum do concurso, com o link do edital novo.
      </p>
      {isPublic && (
        <Button variant="outline" asChild className="justify-self-start">
          <Link href={`/concursos/${userExamId}/forum`}>
            <MessagesSquare aria-hidden /> Abrir o fórum do concurso
          </Link>
        </Button>
      )}
    </div>
  );
}

/** Topics a retificação took out of the edital while materials or schedule blocks still link to them. */
export async function RetiredTopics({ roleId }: { roleId: string }) {
  const topics = await retiredTopics(await createClient(), roleId);
  if (topics.length === 0) return null;
  return (
    <details className="rounded-xl border bg-card p-5">
      <summary className="min-h-10 cursor-pointer content-center font-semibold">Retirados do edital ({topics.length})</summary>
      <p className="mt-2 text-sm text-muted-foreground">
        Saíram do conteúdo numa retificação. Materiais e blocos do cronograma ligados a eles continuam ligados; eles só não
        contam mais na cobertura. Quando nada mais estiver ligado a um deles, ele sai desta lista.
      </p>
      <ul className="mt-3 grid gap-1.5 text-[0.95rem]">
        {topics.map((topic) => (
          <li key={topic.id}>
            <span className="text-muted-foreground">{topic.discipline}:</span> {topic.text}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function ChangeGroups({ groups }: { groups: { title: string; items: string[] }[] }) {
  return (
    <div className="grid gap-4">
      {groups.map((group) => (
        <div key={group.title} className="grid gap-1.5">
          <h4 className="font-sans text-[0.95rem] font-semibold">{group.title}</h4>
          <ul className="grid list-disc gap-1 pl-5 text-[0.95rem]">
            {group.items.map((item, i) => (
              <li key={i} className="break-words">
                {item}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
