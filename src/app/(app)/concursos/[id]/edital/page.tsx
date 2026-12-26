import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, CircleDashed, ListChecks, Pencil } from "lucide-react";
import { getTopics } from "@/lib/exams/queries";
import { groupTopics } from "@/lib/exams/topics";
import { ANSWER_FORMATS, formatDuration, rulesSummary, type ExamRules } from "@/lib/exams/rules";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { saveRules, saveTopics } from "../../actions";
import { loadExam } from "../exam-header";
import { EditalVersionsBar, RetiredTopics } from "./retification-bar";
import { RulesEditor } from "./rules-editor";
import { TopicsEditor } from "./topics-editor";

export const metadata: Metadata = { title: "Edital" };

export default function EditalPage({ params, searchParams }: PageProps<"/concursos/[id]/edital">) {
  return (
    <Suspense fallback={<EditalSkeleton />}>
      <Edital params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const num = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

function RulesView({ rules }: { rules: ExamRules }) {
  const summary = rulesSummary(rules);
  if (rules.blocks.length === 0 && !rules.durationMinutes && !rules.discursive && !rules.minTotal && !rules.notes) {
    return <p className="text-muted-foreground">Nenhuma regra cadastrada. Elas servem para montar simulados e calcular a nota como na prova.</p>;
  }
  return (
    <div className="grid gap-4">
      {rules.blocks.length > 0 && (
        <div className="overflow-x-auto rounded-lg border" tabIndex={0} role="region" aria-label="Blocos da prova">
          <table className="w-full min-w-[34rem] text-left text-[0.95rem]">
            <thead className="bg-muted">
              <tr>
                {["Bloco", "Questões", "Peso", "Formato", "Desconto", "Mínimo"].map((head) => (
                  <th key={head} className="px-3 py-2 font-semibold">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rules.blocks.map((block, index) => (
                <tr key={index} className="border-t">
                  <td className="px-3 py-2">{block.name}</td>
                  <td className="px-3 py-2">{block.questions}</td>
                  <td className="px-3 py-2">{num(block.weight)}</td>
                  <td className="px-3 py-2">{ANSWER_FORMATS[block.format]}</td>
                  <td className="px-3 py-2">{block.penalty > 0 ? num(block.penalty) : "—"}</td>
                  <td className="px-3 py-2">{block.minScore !== null ? num(block.minScore) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ul className="grid gap-1 text-[0.95rem]">
        {summary.questions > 0 && (
          <li>
            Total: {summary.questions} questões, até {num(summary.maxScore)} pontos.
          </li>
        )}
        {rules.minTotal !== null && <li>Mínimo no total: {num(rules.minTotal)} pontos.</li>}
        {rules.durationMinutes && <li>Duração: {formatDuration(rules.durationMinutes)}.</li>}
        {rules.discursive && (
          <li>
            Discursiva
            {rules.discursive.lines ? `: até ${rules.discursive.lines} linhas` : ""}
            {rules.discursive.maxScore !== null ? `, nota até ${num(rules.discursive.maxScore)}` : ""}
            {rules.discursive.minScore !== null ? `, mínimo ${num(rules.discursive.minScore)}` : ""}.
          </li>
        )}
      </ul>
      {rules.notes && <p className="whitespace-pre-line text-[0.95rem] text-muted-foreground">{rules.notes}</p>}
    </div>
  );
}

async function Edital({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [myExam, query] = await Promise.all([loadExam(params), searchParams]);
  const { exam, role } = myExam;
  const base = `/concursos/${myExam.id}/edital`;
  const editing = exam.canEdit ? query.editar : undefined;
  const onlyMissing = query.cobertura === "sem-material";
  const topics = await getTopics(role.id);
  const groups = groupTopics(topics);
  const covered = topics.filter((topic) => topic.materials.length > 0).length;

  return (
    <div className="grid gap-10">
      <EditalVersionsBar myExam={myExam} />

      <section id="conteudo" aria-labelledby="conteudo-titulo" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="conteudo-titulo" className="text-2xl font-semibold">
              Conteúdo programático
            </h2>
            {topics.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {covered} de {topics.length} tópicos com material.
              </p>
            )}
          </div>
          {editing !== "conteudo" && (
            <div className="flex flex-wrap gap-2">
              {topics.length > 0 && (
                <Button variant="outline" asChild>
                  <Link href={onlyMissing ? `${base}#conteudo` : `${base}?cobertura=sem-material#conteudo`} scroll={false}>
                    {onlyMissing ? "Mostrar todos" : "Só sem material"}
                  </Link>
                </Button>
              )}
              {exam.canEdit && (
                <Button asChild>
                  <Link href={`${base}?editar=conteudo#conteudo`}>
                    <Pencil aria-hidden /> {topics.length ? "Editar conteúdo" : "Cadastrar conteúdo"}
                  </Link>
                </Button>
              )}
            </div>
          )}
        </div>

        {editing === "conteudo" ? (
          <TopicsEditor
            groups={groups.map((group) => ({ discipline: group.discipline, topics: group.topics.map((topic) => topic.text) }))}
            action={saveTopics.bind(null, myExam.id)}
            onDone={`${base}#conteudo`}
          />
        ) : topics.length === 0 ? (
          <EmptyState icon={ListChecks} title="Nenhuma matéria cadastrada">
            {exam.canEdit
              ? "Copie as matérias e os tópicos do conteúdo programático do edital. Eles ligam materiais, cronograma e questões."
              : "O conteúdo deste concurso ainda não foi cadastrado."}
          </EmptyState>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {groups.map((group) => {
              const shown = onlyMissing ? group.topics.filter((topic) => topic.materials.length === 0) : group.topics;
              if (shown.length === 0) return null;
              const groupCovered = group.topics.filter((topic) => topic.materials.length > 0).length;
              return (
                <section key={group.discipline} className="rounded-xl border bg-card p-5" aria-label={group.discipline}>
                  <h3 className="flex flex-wrap items-baseline justify-between gap-2 font-sans text-base font-semibold">
                    {group.discipline}
                    <span className="text-sm font-normal text-muted-foreground">
                      {groupCovered}/{group.topics.length} com material
                    </span>
                  </h3>
                  <ul className="mt-3 grid gap-2.5">
                    {shown.map((topic) => (
                      <li key={topic.id} className="grid gap-1 text-[0.95rem]">
                        <span>{topic.text}</span>
                        {topic.materials.length > 0 ? (
                          <span className="flex flex-wrap gap-1.5">
                            {topic.materials.map((material) => (
                              <Link
                                key={material.id}
                                href={`/materiais/${material.id}`}
                                className="inline-flex items-center gap-1 rounded-md bg-accent px-2 py-0.5 text-sm text-accent-foreground hover:underline"
                              >
                                <BookOpen className="size-3.5" aria-hidden />
                                {material.title}
                                {material.sections && <span className="text-accent-foreground/80">· seções {material.sections}</span>}
                              </Link>
                            ))}
                          </span>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground">
                            <CircleDashed aria-hidden /> Sem material
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
        {editing !== "conteudo" && <RetiredTopics roleId={role.id} />}
      </section>

      <section id="regras" aria-labelledby="regras-titulo" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="regras-titulo" className="text-2xl font-semibold">
            Regras da prova
          </h2>
          {exam.canEdit && editing !== "regras" && (
            <Button variant="outline" asChild>
              <Link href={`${base}?editar=regras#regras`}>
                <Pencil aria-hidden /> Editar regras
              </Link>
            </Button>
          )}
        </div>
        <div className="rounded-xl border bg-card p-5">
          {editing === "regras" ? (
            <RulesEditor rules={role.rules} action={saveRules.bind(null, myExam.id)} onDone={`${base}#regras`} />
          ) : (
            <RulesView rules={role.rules} />
          )}
        </div>
      </section>

      {!exam.canEdit && (
        <p className="text-sm text-muted-foreground">
          Este concurso é compartilhado entre os usuários. Correções no edital passam pela administração: viu um erro ou
          uma retificação que ainda não está aqui?{" "}
          {exam.isPublic ? (
            <Link href={`/concursos/${myExam.id}/forum`} className="underline underline-offset-2 hover:text-foreground">
              Avise no fórum do concurso
            </Link>
          ) : (
            "Avise a administração"
          )}
          .
        </p>
      )}
    </div>
  );
}

function EditalSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </div>
  );
}
