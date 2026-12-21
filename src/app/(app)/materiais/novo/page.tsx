import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { getMyExam } from "@/lib/exams/queries";
import { MATERIAL_KINDS, type MaterialKind } from "@/lib/materials/queries";
import { NewMaterialLinks } from "@/components/materials/material-list";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { NewMaterialForm } from "./new-material-form";

export const metadata: Metadata = { title: "Novo material" };

export default function NewMaterialPage({ searchParams }: PageProps<"/materiais/novo">) {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-xl" />}>
        <NewMaterial searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function NewMaterial({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const kindParam = first(params.tipo);
  const examParam = first(params.concurso);
  const myExam = examParam ? await getMyExam(examParam) : null;

  if (!(kindParam in MATERIAL_KINDS)) {
    return (
      <>
        <PageHeader title="Novo material" description="Escolha o tipo." />
        <NewMaterialLinks userExamId={myExam?.id} />
      </>
    );
  }
  const kind = kindParam as MaterialKind;
  return (
    <div className={kind === "markdown" ? undefined : "mx-auto max-w-reading"}>
      <PageHeader
        title={`Novo material: ${MATERIAL_KINDS[kind].label.toLowerCase()}`}
        description={myExam ? `Vai ficar ligado a “${myExam.exam.title}”.` : MATERIAL_KINDS[kind].description}
      />
      <NewMaterialForm
        kind={kind}
        userId={user.id}
        userExamId={myExam?.id}
        cancelHref={myExam ? `/concursos/${myExam.id}/materiais` : "/materiais"}
      />
    </div>
  );
}
