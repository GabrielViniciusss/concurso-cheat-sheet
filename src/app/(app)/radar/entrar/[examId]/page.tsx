import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { JoinForm } from "@/components/radar/join-form";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/dates";
import { isUuid } from "@/lib/exams/queries";
import { createClient } from "@/lib/supabase/server";
import { joinPublicExam } from "../../actions";

export const metadata: Metadata = { title: "Vou fazer esse" };

export default function JoinExamPage({ params }: PageProps<"/radar/entrar/[examId]">) {
  return (
    <div className="mx-auto max-w-reading">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <JoinExam params={params} />
      </Suspense>
    </div>
  );
}

type ExamRow = {
  id: string;
  title: string;
  organization: string | null;
  registration_end: string | null;
  exam_date: string | null;
  is_public: boolean;
  banca: { name: string } | null;
  roles: { id: string; name: string; vacancies: string | null; salary: string | null; position: number }[];
};

async function JoinExam({ params }: { params: Promise<{ examId: string }> }) {
  const [, { examId }] = await Promise.all([requireUser(), params]);
  if (!isUuid(examId)) notFound();
  const supabase = await createClient();
  const { data } = await supabase
    .from("exams")
    .select(
      "id, title, organization, registration_end, exam_date, is_public, banca:bancas ( name ), roles:exam_roles!exam_roles_exam_id_fkey ( id, name, vacancies, salary, position )",
    )
    .eq("id", examId)
    .eq("is_public", true)
    .maybeSingle();
  const exam = data as unknown as ExamRow | null;
  if (!exam) notFound();
  const roles = [...exam.roles].sort((a, b) => a.position - b.position);
  const mine = await supabase.from("user_exams").select("role_id").eq("exam_id", exam.id);
  const myRoles = new Set((mine.data ?? []).map((row) => row.role_id));
  const facts = [
    exam.organization,
    exam.banca ? `Banca: ${exam.banca.name}` : null,
    exam.registration_end ? `Inscrições até ${formatDate(exam.registration_end)}` : null,
    exam.exam_date ? `Prova em ${formatDate(exam.exam_date)}` : null,
  ].filter(Boolean);

  return (
    <>
      <PageHeader title={exam.title} description={facts.join(" · ") || undefined} />
      <div className="rounded-xl border bg-card p-5 sm:p-6">
        {roles.length === 0 ? (
          <p className="text-muted-foreground">Este concurso ainda não tem cargos cadastrados no catálogo. Volte mais tarde.</p>
        ) : (
          <JoinForm
            action={joinPublicExam.bind(null, exam.id)}
            roles={roles.map((role) => ({
              id: role.id,
              name: role.name,
              detail: [role.vacancies ? `Vagas: ${role.vacancies}` : null, role.salary ? `Salário: ${role.salary}` : null].filter(Boolean).join(" · ") || null,
              mine: myRoles.has(role.id),
            }))}
          />
        )}
      </div>
    </>
  );
}
