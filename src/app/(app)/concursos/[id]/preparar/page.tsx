import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarRange, CheckCheck, MessageCircle, Sparkles } from "lucide-react";
import { aiAvailable } from "@/lib/ai";
import { getTopics } from "@/lib/exams/queries";
import { getProposals } from "@/lib/proposals/apply";
import { decideProposalAt } from "@/lib/proposals/actions";
import { getSchedule } from "@/lib/schedule/queries";
import { createClient } from "@/lib/supabase/server";
import { ProposalCard } from "@/components/proposals/proposal-card";
import { ProposalPreview } from "@/components/proposals/proposal-preview";
import { SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { loadExam } from "../exam-header";
import { acceptAllMaterials } from "./actions";
import { GenerateMaterials, type TopicGroup } from "./generate-materials";

export const metadata: Metadata = { title: "Preparar com IA" };

// Each material is written inside one action call.
export const maxDuration = 300;

export default function PreparePage({ params }: PageProps<"/concursos/[id]/preparar">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Prepare params={params} />
    </Suspense>
  );
}

// Called after createClient(), which already awaited io().
function anHourAgo() {
  return new Date(Date.now() - 60 * 60 * 1000).toISOString();
}

async function Prepare({ params }: { params: Promise<{ id: string }> }) {
  const myExam = await loadExam(params);
  const base = `/concursos/${myExam.id}`;
  if (!aiAvailable()) {
    return (
      <div className="grid max-w-2xl gap-3">
        <h2 className="text-2xl font-semibold">Preparar com IA</h2>
        <p className="text-muted-foreground">
          A IA não está configurada neste site. Dá para fazer tudo na mão: materiais na aba Materiais e o cronograma em{" "}
          <Link href={`${base}/cronograma`} className="text-primary underline underline-offset-4">
            Cronograma
          </Link>
          .
        </p>
      </div>
    );
  }

  const supabase = await createClient();
  // Decided in the last hour stay visible, so accepting shows "Aceita · Abrir" instead of the card vanishing.
  const since = anHourAgo();
  const [topics, schedule, pendingRows] = await Promise.all([
    getTopics(myExam.role.id),
    getSchedule(myExam.id),
    supabase
      .from("ai_proposals")
      .select("id, kind, status, payload")
      .eq("user_exam_id", myExam.id)
      .or(`status.eq.pending,decided_at.gt.${since}`)
      .in("kind", ["material_global", "schedule_days", "material_new"])
      .order("created_at")
      .limit(200),
  ]);
  const order = (pendingRows.data ?? []).map((p) => p.id);
  const pending = (await getProposals(order)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const materialProposals = pending.filter((p) => p.kind === "material_global" || p.kind === "material_new");
  const scheduleProposals = pending.filter((p) => p.kind === "schedule_days");
  const waiting = new Set(
    (pendingRows.data ?? []).filter((p) => p.status === "pending").flatMap((p) => ((p.payload as { topicIds?: string[] } | null)?.topicIds ?? []).filter((id) => typeof id === "string")),
  );

  const groups: TopicGroup[] = [];
  for (const topic of topics) {
    if (topic.materials.length > 0 || waiting.has(topic.id)) continue;
    let group = groups.find((g) => g.discipline === topic.discipline);
    if (!group) groups.push((group = { discipline: topic.discipline, topics: [] }));
    group.topics.push({ id: topic.id, text: topic.text });
  }
  const undecided = materialProposals.filter((p) => p.status === "pending").length;
  const covered = topics.filter((t) => t.materials.length > 0).length;
  const paths = [base, "/materiais"];
  const card = (p: (typeof pending)[number]) => (
    <ProposalCard
      key={p.id}
      proposal={{ id: p.id, kind: p.kind, title: p.title, summary: p.summary, status: p.status, result: p.result, preview: <ProposalPreview proposal={p} /> }}
      action={decideProposalAt.bind(null, paths, p.id)}
    />
  );

  return (
    <div className="grid max-w-3xl gap-10">
      <div className="grid gap-2">
        <h2 className="text-2xl font-semibold">Preparar com IA</h2>
        <p className="text-muted-foreground">
          Dois passos: materiais para os tópicos do edital e um cronograma que usa esses materiais. A IA propõe; nada entra antes de você aceitar.
        </p>
      </div>

      <section aria-labelledby="materiais" className="grid gap-4">
        <div className="grid gap-1">
          <h3 id="materiais" className="flex items-center gap-2 text-xl font-semibold">
            <Sparkles className="size-5 text-primary" aria-hidden /> 1. Materiais
          </h3>
          <p className="text-sm text-muted-foreground">
            {topics.length === 0
              ? "Cadastre o conteúdo programático primeiro."
              : `${covered} de ${topics.length} tópicos já têm material. A IA escreve um material por tópico e guarda na biblioteca comum: quem estuda o mesmo assunto reaproveita, sem gastar cota.`}
          </p>
        </div>
        {topics.length > 0 && <GenerateMaterials userExamId={myExam.id} groups={groups} />}
        {materialProposals.length > 0 && (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">
                {undecided === 0
                  ? "Materiais decididos na última hora"
                  : `${undecided} ${undecided === 1 ? "material espera" : "materiais esperam"} sua decisão`}
              </p>
              {undecided > 1 && (
                <form action={acceptAllMaterials.bind(null, myExam.id)}>
                  <SubmitButton variant="outline" pendingText="Aceitando…">
                    <CheckCheck aria-hidden /> Aceitar todos
                  </SubmitButton>
                </form>
              )}
            </div>
            {materialProposals.map(card)}
          </div>
        )}
      </section>

      <section aria-labelledby="cronograma" className="grid gap-4">
        <div className="grid gap-1">
          <h3 id="cronograma" className="flex items-center gap-2 text-xl font-semibold">
            <CalendarRange className="size-5 text-primary" aria-hidden /> 2. Cronograma
          </h3>
          <p className="text-sm text-muted-foreground">
            A IA ordena os tópicos pelo peso na prova e pelos seus pontos fracos; o site distribui pelos seus dias de estudo, com as leituras dos materiais.
          </p>
        </div>
        {scheduleProposals.map(card)}
        {!scheduleProposals.some((p) => p.status === "pending") &&
          (schedule && schedule.sessions.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild>
                <Link href={`${base}/chat`}>
                  <MessageCircle aria-hidden /> Pedir mudanças no chat
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={base}>Ver o “Hoje”</Link>
              </Button>
            </div>
          ) : (
            <Button asChild className="justify-self-start">
              <Link href={`${base}/cronograma`}>
                <CalendarRange aria-hidden /> Montar o cronograma com a IA
              </Link>
            </Button>
          ))}
      </section>
    </div>
  );
}
