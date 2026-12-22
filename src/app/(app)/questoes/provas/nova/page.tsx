import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { UploadExamForm } from "./upload-exam-form";

export const metadata: Metadata = { title: "Enviar prova" };

export default function UploadExamPage() {
  return (
    <div className="max-w-reading">
      <PageHeader
        title="Enviar prova anterior"
        description="Envie o caderno de prova e o gabarito oficial (de preferência o definitivo). O texto é extraído do PDF como está, sem IA. Antes de entrar no banco, você confere o resultado."
      />
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-xl" />}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  const user = await requireUser();
  return <UploadExamForm userId={user.id} />;
}
