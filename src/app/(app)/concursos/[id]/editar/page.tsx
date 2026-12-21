import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { Skeleton } from "@/components/ui/skeleton";
import { deleteMyExam, updateExam } from "../../actions";
import { ExamForm } from "../../exam-form";
import { loadExam } from "../exam-header";
import { DeleteExamForm } from "./delete-exam-form";

export const metadata: Metadata = { title: "Editar concurso" };

export default function EditExamPage({ params }: PageProps<"/concursos/[id]/editar">) {
  return (
    <div className="mx-auto max-w-reading">
      <h2 className="mb-6 text-2xl font-semibold">Editar concurso</h2>
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-xl" />}>
        <EditExam params={params} />
      </Suspense>
    </div>
  );
}

async function EditExam({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const { exam, role } = myExam;
  if (!exam.canEdit) redirect(`/concursos/${myExam.id}`);

  return (
    <div className="grid gap-10">
      <ExamForm
        action={updateExam.bind(null, myExam.id)}
        userId={user.id}
        hasEdital={Boolean(exam.editalPath)}
        submitLabel="Salvar"
        cancelHref={`/concursos/${myExam.id}`}
        defaults={{
          title: exam.title,
          organization: exam.organization ?? "",
          banca: exam.banca ?? "",
          officialUrl: exam.officialUrl ?? "",
          registrationEnd: exam.registrationEnd ?? "",
          examDate: exam.examDate ?? "",
          roleName: role.name,
          vacancies: role.vacancies ?? "",
          salary: role.salary ?? "",
        }}
      />
      <DeleteExamForm action={deleteMyExam.bind(null, myExam.id)} title={exam.title} />
    </div>
  );
}
