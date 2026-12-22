import { formatDate } from "@/lib/dates";
import { MarkdownView } from "@/components/materials/markdown-view";
import { SESSION_KINDS } from "@/lib/schedule/model";
import { formatSectionList } from "@/lib/materials/sections";
import { PROPOSAL_KINDS, type ProposalView } from "@/lib/proposals/schemas";

// What a proposal would change, shown before the person decides. Server-rendered.
export function ProposalPreview({ proposal }: { proposal: ProposalView }) {
  const parsed = PROPOSAL_KINDS[proposal.kind].payload.safeParse(proposal.payload);
  if (!parsed.success) return <p className="text-sm text-destructive">Esta proposta está num formato inválido e não pode ser aplicada.</p>;

  switch (proposal.kind) {
    case "schedule_days": {
      const { days } = PROPOSAL_KINDS.schedule_days.payload.parse(proposal.payload);
      const list = (
        <ol className="grid gap-2">
          {days.map((day) => (
            <li key={day.date} className="rounded-lg border bg-background/60 px-3 py-2 text-sm">
              <p className="font-medium">
                {formatDate(day.date, { weekday: "short", day: "2-digit", month: "2-digit" })} · {SESSION_KINDS[day.kind]}
                {day.title && <span className="font-normal text-muted-foreground"> · {day.title}</span>}
              </p>
              {day.blocks.length > 0 && (
                <ul className="mt-1 grid gap-0.5 text-muted-foreground">
                  {day.blocks.map((block, i) => (
                    <li key={i}>
                      <span className="font-medium text-foreground">{block.discipline}</span> — {block.title}
                      {block.readings.length > 0 && (
                        <span>
                          {" "}
                          · {block.readings.length} {block.readings.length === 1 ? "leitura" : "leituras"}
                          {block.readings.some((r) => r.sections.length) &&
                            ` (seções ${block.readings
                              .filter((r) => r.sections.length)
                              .map((r) => formatSectionList(r.sections))
                              .join("; ")})`}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      );
      return days.length > 7 ? (
        <details className="group">
          <summary className="cursor-pointer text-sm font-medium text-primary">Ver os {days.length} dias</summary>
          <div className="mt-2">{list}</div>
        </details>
      ) : (
        list
      );
    }
    case "material_new": {
      const payload = PROPOSAL_KINDS.material_new.payload.parse(proposal.payload);
      return (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-primary">Ver o texto ({Math.ceil(payload.content.length / 1000)} mil caracteres)</summary>
          <div className="mt-2 max-h-96 overflow-y-auto rounded-lg border bg-background/60 p-3">
            <MarkdownView content={payload.content} />
          </div>
        </details>
      );
    }
    case "material_append": {
      const payload = PROPOSAL_KINDS.material_append.payload.parse(proposal.payload);
      return (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            Em “{payload.materialTitle}”, {payload.afterSection ? `depois da seção ${payload.afterSection}` : "no fim"}. Nada do texto atual muda.
          </p>
          <details>
            <summary className="cursor-pointer text-sm font-medium text-primary">Ver o acréscimo</summary>
            <div className="mt-2 max-h-96 overflow-y-auto rounded-lg border bg-background/60 p-3">
              <MarkdownView content={payload.text} />
            </div>
          </details>
        </div>
      );
    }
    case "material_global": {
      const payload = PROPOSAL_KINDS.material_global.payload.parse(proposal.payload);
      return (
        <p className="text-sm text-muted-foreground">
          {payload.reused ? "Já existia na biblioteca comum: não gastou cota." : "Escrito agora pela IA e guardado na biblioteca comum."} Ao aceitar, “
          {payload.title}” entra nos seus materiais, ligado a {payload.topicIds.length === 1 ? "1 tópico" : `${payload.topicIds.length} tópicos`} do edital.{" "}
          <a href={`/materiais/comum/${payload.globalId}`} className="text-primary underline underline-offset-4">
            Ler antes
          </a>
        </p>
      );
    }
    case "question_list": {
      const payload = PROPOSAL_KINDS.question_list.payload.parse(proposal.payload);
      return (
        <p className="text-sm text-muted-foreground">
          {payload.questionIds.length} {payload.questionIds.length === 1 ? "questão" : "questões"} na lista “{payload.name}”.
        </p>
      );
    }
    case "mock_exam": {
      const payload = PROPOSAL_KINDS.mock_exam.payload.parse(proposal.payload);
      const time =
        payload.durationMinutes === null ? "sem cronômetro" : payload.durationMinutes ? `${payload.durationMinutes} minutos` : "tempo do edital";
      return (
        <p className="text-sm text-muted-foreground">
          {payload.questions === null ? "Prova completa pelas regras do edital" : `${payload.questions} questões, na proporção do edital`} · {time}.
          Questões do banco, distribuídas pelas matérias como a banca cobra.
        </p>
      );
    }
  }
}
