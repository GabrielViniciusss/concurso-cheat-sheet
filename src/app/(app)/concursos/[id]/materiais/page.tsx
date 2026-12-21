import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, LibraryBig, Unlink } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { listMaterials } from "@/lib/materials/queries";
import { MaterialList, NewMaterialLinks } from "@/components/materials/material-list";
import { EmptyState } from "@/components/empty-state";
import { SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { setExamLink } from "@/app/(app)/materiais/actions";
import { loadExam } from "../exam-header";

export const metadata: Metadata = { title: "Materiais do concurso" };

export default function ExamMaterialsPage({ params }: PageProps<"/concursos/[id]/materiais">) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
      <ExamMaterials params={params} />
    </Suspense>
  );
}

async function ExamMaterials({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const items = await listMaterials({ userExamId: myExam.id });
  const back = `/concursos/${myExam.id}/materiais`;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <h2 className="text-2xl font-semibold">Materiais</h2>
          <NewMaterialLinks userExamId={myExam.id} />
        </div>
        <Button variant="outline" asChild>
          <Link href={`${back}/adicionar`}>
            <LibraryBig aria-hidden /> Adicionar da biblioteca
          </Link>
        </Button>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={BookOpen} title="Nenhum material neste concurso">
          Crie um material aqui ou traga um da sua biblioteca. Depois ligue cada um aos tópicos do edital para ver a cobertura.
        </EmptyState>
      ) : (
        <MaterialList
          items={items}
          timezone={user.timezone}
          actions={(item) => (
            <form action={setExamLink.bind(null, item.id, myExam.id, false, back)}>
              <SubmitButton variant="ghost" size="icon" aria-label={`Tirar “${item.title}” deste concurso`} title="Tirar deste concurso">
                <Unlink aria-hidden />
              </SubmitButton>
            </form>
          )}
        />
      )}
      <p className="text-sm text-muted-foreground">
        Tirar um material daqui não o apaga: ele continua na biblioteca. Para ter um conteúdo diferente só neste concurso,
        abra o material e use “Cópia adaptada”.
      </p>
    </div>
  );
}
