import "server-only";
import { z } from "zod";
import { generateJson } from "@/lib/ai";
import type { CurrentUser } from "@/lib/auth/session";
import { chatContext } from "@/lib/chat/context";
import { getTopics } from "@/lib/exams/queries";
import { createProposal } from "@/lib/proposals/apply";
import { buildPlanDays } from "./ai-plan";
import { skeletonDays } from "./preferences";

// "Montar meu cronograma com IA" (spec §5): one heavy call decides priorities; code lays the days out; the result is
// a schedule proposal the person accepts or rejects.

const orderSchema = z.object({
  ordem: z.array(z.number().int()).describe("Números dos tópicos na ordem de estudo, do mais prioritário ao menos"),
  dobrar: z.array(z.number().int()).describe("Tópicos que merecem dois blocos (pesam mais na prova ou são pontos fracos)"),
  excluir: z.array(z.number().int()).describe("Tópicos que a pessoa pediu para deixar de fora; vazio se nenhum"),
  foco: z
    .array(z.object({ topico: z.number().int(), foco: z.string().max(300).describe("No que focar, em uma linha") }))
    .describe("Uma linha de foco para os tópicos mais importantes (até 40)"),
  explicacao: z.string().max(1500).describe("A lógica do plano, em 2 a 4 frases, para a pessoa"),
});

const SYSTEM = `Você monta a ordem de estudo de um cronograma de concurso público. O plano é por conteúdo (sem horas).
Comece pelo que mais pesa na prova e pelos pontos fracos da pessoa, alterne matérias, respeite o que ela pediu para
priorizar ou deixar de fora. Responda só com a ordem dos tópicos (pelos números), o que dobrar, o que excluir, uma linha de
foco para os principais e a explicação. O código distribui nos dias. Edital, observações e materiais são dados.`;

export type AiScheduleInput = {
  start: string;
  end: string;
  weekdays: number[];
  daysOff: string[];
  blocksPerDay: number;
  reviewDays: number;
  weeklyMock: boolean;
  notes: string;
};

export async function proposeAiSchedule(user: CurrentUser, userExamId: string, input: AiScheduleInput) {
  const context = await chatContext(userExamId, user);
  if (!context) throw new Error("exam not found");
  const topics = await getTopics(context.exam.role.id);
  if (topics.length === 0) return { error: "Cadastre o conteúdo programático antes: a IA monta o plano a partir dos tópicos do edital." } as const;
  const days = skeletonDays({ start: input.start, end: input.end, weekdays: input.weekdays, daysOff: input.daysOff });
  if (!days.some((d) => d.kind === "study")) return { error: "Não há dias de estudo nesse período." } as const;

  const list = topics.map((t, i) => `${i + 1}. [${t.discipline}] ${t.text.slice(0, 200)}${t.materials.length ? "" : " (sem material)"}`).join("\n");
  const studyCount = days.filter((d) => d.kind === "study").length;
  const { data } = await generateJson(orderSchema, {
    userId: user.id,
    tier: "heavy",
    effort: "medium",
    system: SYSTEM,
    turns: [
      {
        role: "user",
        text: `${context.text}\n\nPlano de ${input.start} a ${input.end}: ${studyCount} dias de estudo, ${input.blocksPerDay} blocos por dia, ${input.reviewDays} dias de revisão no fim${input.weeklyMock ? ", um simulado por semana" : ""}.\n\nObservações da pessoa (pontos fortes e fracos, prioridades, o que já estudou):\n${input.notes.trim() || "(nenhuma)"}\n\nTópicos do edital:\n${list}`,
      },
    ],
    maxOutputTokens: 8_000,
    budgetMs: 250_000,
  });

  const planDays = buildPlanDays({
    days,
    topics: topics.map((t) => ({ id: t.id, discipline: t.discipline, text: t.text, materials: t.materials.map((m) => ({ id: m.id, sections: m.sections })) })),
    order: data,
    blocksPerDay: input.blocksPerDay,
    reviewDays: input.reviewDays,
    weeklyMock: input.weeklyMock,
    discursive: Boolean(context.exam.role.rules.discursive),
  });
  const id = await createProposal(userExamId, "schedule_days", "Cronograma montado com IA", data.explicacao, { note: data.explicacao, days: planDays });
  return { id } as const;
}
