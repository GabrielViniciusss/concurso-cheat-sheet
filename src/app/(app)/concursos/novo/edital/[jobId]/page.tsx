import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getEditalJob } from "@/lib/ai/tasks/edital";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { createClient } from "@/lib/supabase/server";
import { EditalReading } from "./edital-reading";

export const metadata: Metadata = { title: "Leitura do edital" };
// Creating the concurso runs no AI, but a slow storage or database should not cut the action.
export const maxDuration = 60;

export default function EditalReadingPage({ params }: PageProps<"/concursos/novo/edital/[jobId]">) {
  return (
    <div className="mx-auto max-w-reading">
      <PageHeader
        title="Leitura do edital"
        description="A IA lê o edital e preenche o concurso para você conferir. Nada é salvo antes de você confirmar."
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Reading params={params} />
      </Suspense>
    </div>
  );
}

async function Reading({ params }: { params: PageProps<"/concursos/novo/edital/[jobId]">["params"] }) {
  const { jobId } = await params;
  const user = await requireUser();
  if (!isUuid(jobId)) notFound();
  const job = await getEditalJob(jobId);
  if (!job) notFound();
  const supabase = await createClient();
  const { data } = await supabase.storage.from("editais").createSignedUrl(job.state.path, 60 * 60);
  return <EditalReading jobId={jobId} userId={user.id} initial={job.state} editalUrl={data?.signedUrl ?? null} />;
}
