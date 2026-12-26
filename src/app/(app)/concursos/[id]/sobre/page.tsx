import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, CalendarDays, ExternalLink, FileDown, FileText, ListChecks, Pencil } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getTopics } from "@/lib/exams/queries";
import { formatDuration, rulesSummary, ANSWER_FORMATS } from "@/lib/exams/rules";
import { countdownLabel, daysBetween, formatDate, todayIn } from "@/lib/dates";
import { signedPdfUrl } from "@/lib/materials/queries";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CatalogMatchSection } from "@/components/radar/catalog-match";
import { CatalogRequestSection } from "@/components/radar/catalog-request-section";
import { loadExam } from "../exam-header";

export const metadata: Metadata = { title: "Sobre o concurso" };

export default function ExamOverviewPage({ params }: PageProps<"/concursos/[id]/sobre">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview params={params} />
    </Suspense>
  );
}

function Card({ title, icon: Icon, href, linkLabel, children }: { title: string; icon: typeof FileText; href?: string; linkLabel?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-5" aria-label={title}>
      <h2 className="flex items-center gap-2 font-sans text-base font-semibold">
        <Icon className="size-4.5 text-primary" aria-hidden />
        {title}
      </h2>
      <div className="flex-1 text-[0.95rem]">{children}</div>
      {href && linkLabel && (
        <Button variant="outline" asChild className="self-start">
          <Link href={href}>{linkLabel}</Link>
        </Button>
      )}
    </section>
  );
}

async function Overview({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const { exam, role } = myExam;
  const base = `/concursos/${myExam.id}`;
  const supabase = await createClient();
  const [topics, materials, editalUrl] = await Promise.all([
    getTopics(role.id),
    supabase.from("user_exam_materials").select("material_id", { count: "exact", head: true }).eq("user_exam_id", myExam.id),
    exam.editalPath ? signedPdfUrl("editais", exam.editalPath) : Promise.resolve(null),
  ]);
  const disciplines = new Set(topics.map((topic) => topic.discipline)).size;
  const covered = topics.filter((topic) => topic.materials.length > 0).length;
  const summary = rulesSummary(role.rules);
  const today = todayIn(user.timezone);
  const registrationDays = exam.registrationEnd ? daysBetween(today, exam.registrationEnd) : null;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap gap-2">
        {exam.canEdit && (
          <Button variant="outline" asChild>
            <Link href={`${base}/editar`}>
              <Pencil aria-hidden /> Editar concurso
            </Link>
          </Button>
        )}
        {exam.officialUrl && (
          <Button variant="outline" asChild>
            <a href={exam.officialUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden /> Página oficial
            </a>
          </Button>
        )}
        {editalUrl && (
          <Button variant="outline" asChild>
            <a href={editalUrl} target="_blank" rel="noopener noreferrer">
              <FileDown aria-hidden /> Edital em PDF
            </a>
          </Button>
        )}
      </div>

      {!exam.isPublic && <CatalogMatchSection examId={exam.id} userExamId={myExam.id} />}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Edital" icon={FileText} href={`${base}/edital`} linkLabel={topics.length ? "Ver conteúdo" : "Cadastrar conteúdo"}>
          {topics.length === 0 ? (
            <p className="text-muted-foreground">Nenhuma matéria cadastrada ainda. Copie o conteúdo programático do edital.</p>
          ) : (
            <>
              <p>
                {disciplines} {disciplines === 1 ? "matéria" : "matérias"}, {topics.length} {topics.length === 1 ? "tópico" : "tópicos"}.
              </p>
              <p className="text-muted-foreground">
                {covered} de {topics.length} com material ({Math.round((covered / topics.length) * 100)}%).
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${(covered / topics.length) * 100}%` }} />
              </div>
            </>
          )}
        </Card>

        <Card title="Materiais" icon={BookOpen} href={`${base}/materiais`} linkLabel="Abrir materiais">
          <p>
            {materials.count ?? 0} {(materials.count ?? 0) === 1 ? "material ligado" : "materiais ligados"} a este concurso.
          </p>
        </Card>

        <Card title="Prova" icon={ListChecks} href={`${base}/edital#regras`} linkLabel="Ver regras">
          {summary.questions === 0 && !role.rules.durationMinutes ? (
            <p className="text-muted-foreground">Regras da prova ainda não cadastradas.</p>
          ) : (
            <ul className="grid gap-1">
              {summary.questions > 0 && (
                <li>
                  {summary.questions} questões, {summary.formats.map((format) => ANSWER_FORMATS[format].toLowerCase()).join(" e ")}
                  {summary.hasPenalty && ", com desconto por erro"}.
                </li>
              )}
              {role.rules.durationMinutes && <li>Duração: {formatDuration(role.rules.durationMinutes)}.</li>}
              {role.rules.discursive && <li>Tem prova discursiva.</li>}
            </ul>
          )}
        </Card>

        <Card title="Datas" icon={CalendarDays}>
          <ul className="grid gap-1">
            <li>
              Inscrições:{" "}
              {exam.registrationEnd && registrationDays !== null
                ? `até ${formatDate(exam.registrationEnd)} (${registrationDays >= 0 ? countdownLabel(registrationDays) : "encerradas"})`
                : "sem data"}
            </li>
            <li>Prova: {exam.examDate ? formatDate(exam.examDate) : "sem data"}</li>
            {role.vacancies && <li>Vagas: {role.vacancies}</li>}
            {role.salary && <li>Salário: {role.salary}</li>}
          </ul>
        </Card>
      </div>

      {!exam.isPublic && <CatalogRequestSection userExamId={myExam.id} examId={exam.id} userId={user.id} timezone={user.timezone} />}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Carregando">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-44 rounded-xl" />
      ))}
    </div>
  );
}
