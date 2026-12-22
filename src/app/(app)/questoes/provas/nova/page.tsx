import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { parseUploadPrefill } from "@/lib/prior-search/model";
import { UploadExamForm } from "./upload-exam-form";

export const metadata: Metadata = { title: "Enviar prova" };

export default function UploadExamPage({ searchParams }: PageProps<"/questoes/provas/nova">) {
  return (
    <div className="max-w-reading">
      <PageHeader
        title="Enviar prova anterior"
        description="Envie o caderno de prova e o gabarito oficial (de preferência o definitivo). O texto é extraído do PDF como está, sem IA. Antes de entrar no banco, você confere o resultado."
      />
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-xl" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// The search for prior exams (/concursos/[id]/questoes/provas) opens this page with the data and, when it could
// download them, the PDFs already stored in the person's folder.
async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const prefill = parseUploadPrefill(params, user.id);
  return <UploadExamForm key={JSON.stringify(prefill)} userId={user.id} prefill={prefill} />;
}
