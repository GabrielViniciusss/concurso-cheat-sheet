import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getOwnMaterial } from "@/lib/materials/queries";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { updateMaterial } from "../../actions";
import { EditMaterialForm } from "./edit-material-form";

export const metadata: Metadata = { title: "Editar material" };

export default function EditMaterialPage({ params }: PageProps<"/materiais/[id]/editar">) {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-xl" />}>
        <Edit params={params} />
      </Suspense>
    </div>
  );
}

async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const material = await getOwnMaterial(id);
  if (!material) notFound();
  // A global material is changed only by the admin; the person makes an adapted copy instead.
  if (material.global) redirect(`/materiais/${material.id}`);
  return (
    <div className={material.kind === "markdown" ? undefined : "mx-auto max-w-reading"}>
      <PageHeader
        title="Editar material"
        description={material.exams.length > 1 ? `Ligado a ${material.exams.length} concursos: a mudança vale para todos.` : undefined}
      />
      <EditMaterialForm
        action={updateMaterial.bind(null, material.id)}
        kind={material.kind}
        title={material.title}
        content={material.content}
        url={material.url}
        cancelHref={`/materiais/${material.id}`}
      />
    </div>
  );
}
