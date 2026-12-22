import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { aiAvailable } from "@/lib/ai";
import { createExam } from "../actions";
import { ExamForm, type ExamFormDefaults } from "../exam-form";
import { getRadarItem } from "@/lib/radar/queries";
import { StartReadingForm } from "./start-reading-form";

export const metadata: Metadata = { title: "Novo concurso" };

export default function NewExamPage({ searchParams }: PageProps<"/concursos/novo">) {
  return (
    <div className="mx-auto max-w-reading">
      <PageHeader
        title="Novo concurso"
        description="Envie o edital para a IA ler, ou preencha o que já sabe. Tudo pode ser editado depois."
      />
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-xl" />}>
        <NewExamForm searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewExamForm({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const withAi = aiAvailable();
  // "Vou fazer esse" on a Radar item that is not in the catalog: the form starts with what the Radar knows.
  const radarId = typeof params.radar === "string" ? params.radar : null;
  const fromRadar = radarId ? await getRadarItem(radarId) : null;
  const defaults = fromRadar ? radarDefaults(fromRadar) : undefined;
  return (
    <div className="grid gap-8">
      {withAi ? (
        <StartReadingForm userId={user.id} />
      ) : (
        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          A leitura do edital pela IA não está disponível agora. Preencha na mão: matérias, tópicos e regras vêm no passo
          seguinte.
        </p>
      )}
      <section aria-labelledby="manual-title" className="grid gap-4">
        <h2 id="manual-title" className="font-heading text-xl font-semibold">
          {withAi ? "Ou preencha na mão" : "Preencher na mão"}
        </h2>
        {fromRadar && (
          <p className="rounded-xl border bg-highlight/30 p-4 text-sm">
            Preenchido com o que o Radar sabe de “{fromRadar.title}”. Confira com o edital antes de criar.
          </p>
        )}
        <ExamForm action={createExam} userId={user.id} defaults={defaults} submitLabel="Criar concurso" cancelHref={fromRadar ? "/radar" : "/inicio"} />
      </section>
    </div>
  );
}

function radarDefaults(item: NonNullable<Awaited<ReturnType<typeof getRadarItem>>>): ExamFormDefaults {
  const cut = (value: string | null, max: number) => (value ? value.slice(0, max) : "");
  const oneRole = item.roles.length === 1;
  return {
    title: cut(item.title, 120),
    organization: cut(item.organization, 160),
    banca: cut(item.banca, 80),
    officialUrl: item.page_url ?? "",
    registrationEnd: item.closes_at ?? "",
    roleName: oneRole ? cut(item.roles[0], 160) : "",
    vacancies: oneRole ? cut(item.vacancies, 120) : "",
    salary: oneRole ? cut(item.salary_text, 120) : "",
  };
}
