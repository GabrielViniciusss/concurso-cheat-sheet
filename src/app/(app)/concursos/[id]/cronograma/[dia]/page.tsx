import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, CalendarDays, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { getTopics } from "@/lib/exams/queries";
import { formatDate, isIsoDate } from "@/lib/dates";
import { listMaterials } from "@/lib/materials/queries";
import { MAX_BLOCKS_PER_DAY } from "@/lib/schedule/model";
import { getSchedule } from "@/lib/schedule/queries";
import { sectionsLabel } from "@/components/schedule/block-card";
import { SubmitButton } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { loadExam } from "../../exam-header";
import { deleteBlock, deleteSession, moveBlock, saveBlock, saveSession } from "../actions";
import { BlockForm, EMPTY_BLOCK, type BlockValue } from "./block-form";
import { ConfirmDelete, SessionForm } from "./session-form";

export const metadata: Metadata = { title: "Dia do cronograma" };

export default function SessionPage({ params }: PageProps<"/concursos/[id]/cronograma/[dia]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <SessionEditor params={params} />
    </Suspense>
  );
}

async function SessionEditor({ params }: { params: Promise<{ id: string; dia: string }> }) {
  const { dia } = await params;
  if (!isIsoDate(dia)) notFound();
  const myExam = await loadExam(params);
  const base = `/concursos/${myExam.id}`;
  const [schedule, materials, topics] = await Promise.all([getSchedule(myExam.id), listMaterials(), getTopics(myExam.role.id)]);
  if (!schedule) notFound();
  const index = schedule.sessions.findIndex((session) => session.date === dia);
  const session = schedule.sessions[index];
  if (!session) notFound();
  const previous = schedule.sessions[index - 1]?.date;
  const next = schedule.sessions[index + 1]?.date;

  const materialOptions = materials
    .map((material) => ({ id: material.id, title: material.title, linked: material.exams.some((exam) => exam.id === myExam.id) }))
    .sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
  const topicOptions = topics.map((topic) => ({
    id: topic.id,
    discipline: topic.discipline,
    text: topic.text,
    materials: topic.materials.map((material) => ({ id: material.id, sections: material.sections })),
  }));
  const disciplines = [
    ...new Set([...topics.map((topic) => topic.discipline), ...schedule.sessions.flatMap((item) => item.blocks.map((block) => block.discipline))]),
  ];
  const formProps = { materials: materialOptions, topics: topicOptions, disciplines };

  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href={`${base}/cronograma`} className="flex min-h-10 items-center gap-1.5 text-sm text-primary hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> Cronograma
          </Link>
          <nav aria-label="Dias" className="flex gap-1.5">
            {previous && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`${base}/cronograma/${previous}`}>
                  <ChevronLeft aria-hidden /> Anterior
                </Link>
              </Button>
            )}
            {next && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`${base}/cronograma/${next}`}>
                  Próximo <ChevronRight aria-hidden />
                </Link>
              </Button>
            )}
          </nav>
        </div>
        <h2 className="text-2xl font-semibold first-letter:uppercase">{formatDate(dia, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2>
        <Button variant="outline" asChild className="justify-self-start">
          <Link href={`${base}?dia=${dia}`}>
            <CalendarDays aria-hidden /> Ver no “Hoje”
          </Link>
        </Button>
      </div>

      <section aria-labelledby="dados-do-dia" className="grid gap-4 rounded-xl border bg-card p-5">
        <h3 id="dados-do-dia" className="font-sans text-base font-semibold">
          O dia
        </h3>
        <SessionForm action={saveSession.bind(null, myExam.id, session.id)} title={session.title} kind={session.kind} />
      </section>

      {session.kind !== "rest" && (
        <section aria-labelledby="blocos" className="grid gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="blocos" className="font-sans text-lg font-semibold">
              Temas do dia
            </h3>
            <p className="text-sm text-muted-foreground">
              {session.blocks.length} de até {MAX_BLOCKS_PER_DAY}, de preferência de matérias diferentes.
            </p>
          </div>

          {session.blocks.map((block, position) => {
            const initial: BlockValue = {
              discipline: block.discipline,
              title: block.title,
              focus: block.focus ?? "",
              readings: block.readings.map((reading) => ({ materialId: reading.material.id, sections: reading.sections ?? "", note: reading.note ?? "" })),
              topicIds: block.topics.map((topic) => topic.id),
            };
            return (
              <details key={block.id} className="group rounded-xl border bg-card">
                <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                  <Badge variant="secondary">{block.discipline}</Badge>
                  <span className="min-w-0 flex-1 font-medium">{block.title}</span>
                  {block.done && <Badge variant="outline">Concluído</Badge>}
                  <span className="w-full text-sm text-muted-foreground">
                    {block.readings.length
                      ? block.readings.map((reading) => [reading.material.title, sectionsLabel(reading.sections)].filter(Boolean).join(" · ")).join("; ")
                      : "Sem leituras"}
                  </span>
                </summary>
                <div className="grid gap-4 border-t p-4">
                  <BlockForm {...formProps} action={saveBlock.bind(null, myExam.id, session.id, block.id)} initial={initial} submitLabel="Salvar bloco" />
                  <div className="flex flex-wrap gap-2 border-t pt-4">
                    <form action={moveBlock.bind(null, myExam.id, session.id, block.id, -1)}>
                      <SubmitButton variant="outline" size="sm" disabled={position === 0} pendingText="Movendo…">
                        <ArrowUp aria-hidden /> Subir
                      </SubmitButton>
                    </form>
                    <form action={moveBlock.bind(null, myExam.id, session.id, block.id, 1)}>
                      <SubmitButton variant="outline" size="sm" disabled={position === session.blocks.length - 1} pendingText="Movendo…">
                        <ArrowDown aria-hidden /> Descer
                      </SubmitButton>
                    </form>
                    <ConfirmDelete
                      action={deleteBlock.bind(null, myExam.id, block.id)}
                      trigger="Excluir bloco"
                      title={`Excluir “${block.title}”?`}
                      description="O bloco e as leituras dele saem deste dia. Os materiais continuam na biblioteca."
                    />
                  </div>
                </div>
              </details>
            );
          })}

          {session.blocks.length < MAX_BLOCKS_PER_DAY ? (
            <section aria-labelledby="novo-bloco" className="grid gap-4 rounded-xl border border-dashed bg-card/60 p-5">
              <h4 id="novo-bloco" className="font-sans text-base font-semibold">
                Novo bloco
              </h4>
              <BlockForm {...formProps} action={saveBlock.bind(null, myExam.id, session.id, null)} initial={EMPTY_BLOCK} submitLabel="Adicionar bloco" resetOnSuccess />
            </section>
          ) : (
            <p className="text-sm text-muted-foreground">Este dia já tem {MAX_BLOCKS_PER_DAY} temas. Para incluir outro, exclua um ou use outro dia.</p>
          )}
        </section>
      )}

      <div className="border-t pt-6">
        <ConfirmDelete
          action={deleteSession.bind(null, myExam.id, session.id)}
          trigger="Excluir este dia"
          title="Excluir este dia do cronograma?"
          description={
            session.blocks.length === 0
              ? "O dia sai do cronograma. Não dá para desfazer."
              : session.blocks.length === 1
                ? "O bloco deste dia também sai. Não dá para desfazer."
                : `Os ${session.blocks.length} blocos deste dia também saem. Não dá para desfazer.`
          }
          icon={<Trash2 aria-hidden />}
        />
      </div>
    </div>
  );
}
