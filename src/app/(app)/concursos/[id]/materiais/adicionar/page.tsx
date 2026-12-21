import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Library, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { listMaterials } from "@/lib/materials/queries";
import { MaterialList } from "@/components/materials/material-list";
import { EmptyState } from "@/components/empty-state";
import { SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { setExamLink } from "@/app/(app)/materiais/actions";
import { loadExam } from "../../exam-header";

export const metadata: Metadata = { title: "Adicionar da biblioteca" };

export default function AddFromLibraryPage({ params }: PageProps<"/concursos/[id]/materiais/adicionar">) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
      <AddFromLibrary params={params} />
    </Suspense>
  );
}

async function AddFromLibrary({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const all = await listMaterials();
  const items = all.filter((item) => !item.exams.some((exam) => exam.id === myExam.id));
  const here = `/concursos/${myExam.id}/materiais/adicionar`;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-semibold">Adicionar da biblioteca</h2>
        <Button variant="outline" asChild>
          <Link href={`/concursos/${myExam.id}/materiais`}>
            <ArrowLeft aria-hidden /> Voltar
          </Link>
        </Button>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={Library} title="Nada para adicionar">
          {all.length === 0 ? "Sua biblioteca está vazia." : "Todos os seus materiais já estão neste concurso."}
        </EmptyState>
      ) : (
        <MaterialList
          items={items}
          timezone={user.timezone}
          actions={(item) => (
            <form action={setExamLink.bind(null, item.id, myExam.id, true, here)}>
              <SubmitButton variant="outline" size="sm" aria-label={`Adicionar “${item.title}”`}>
                <Plus aria-hidden /> Adicionar
              </SubmitButton>
            </form>
          )}
        />
      )}
    </div>
  );
}
