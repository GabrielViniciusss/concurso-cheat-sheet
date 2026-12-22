import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { NewTopicForm } from "@/components/forum/post-forms";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/server";
import { loadExam } from "../../exam-header";

export const metadata: Metadata = { title: "Novo tópico" };

export default function NewTopicPage({ params }: PageProps<"/concursos/[id]/forum/novo">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <NewTopic params={params} />
    </Suspense>
  );
}

async function NewTopic({ params }: { params: Promise<{ id: string }> }) {
  const myExam = await loadExam(params);
  if (!myExam.exam.isPublic) notFound();
  const supabase = await createClient();
  const { data: roles } = await supabase.from("exam_roles").select("id, name").eq("exam_id", myExam.exam.id).order("position");
  return (
    <div className="grid max-w-reading gap-6">
      <Link
        href={`/concursos/${myExam.id}/forum`}
        className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Fórum do concurso
      </Link>
      <div className="grid gap-1">
        <h2 className="text-2xl font-semibold">Novo tópico</h2>
        <p className="text-muted-foreground">Todo mundo que acompanha este concurso vê o tópico, com seu nome de exibição.</p>
      </div>
      <NewTopicForm examId={myExam.exam.id} roles={roles ?? []} defaultRoleId={null} />
    </div>
  );
}
