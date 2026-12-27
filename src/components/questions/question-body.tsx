import { Badge } from "@/components/ui/badge";
import { MarkdownView } from "@/components/materials/markdown-view";
import { FigureCrop } from "./figure-crop";
import { DIFFICULTY_LABELS, STATUS_LABELS, originLabel, sourceLine } from "@/lib/questions/model";
import type { Question } from "@/lib/questions/queries";

/** Who sees an unreviewed inédita, said next to its badge (decision 0014). */
function reviewNote(question: Question) {
  if (question.origin !== "ai") return null;
  if (question.review === "pending") {
    return question.createdByMe ? "Só você a vê até um administrador revisar." : "Aguardando revisão.";
  }
  if (question.review === "rejected") {
    return question.createdByMe ? "Só você a vê: o gabarito ou o enunciado podem ter problema." : "Fora do banco.";
  }
  return null;
}

export function QuestionSource({ question }: { question: Question }) {
  const exam = question.exam;
  const unreviewed = question.origin === "ai" && question.review !== null && question.review !== "approved";
  const note = reviewNote(question);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      <Badge
        variant={question.origin === "original" ? "secondary" : "outline"}
        className={unreviewed ? "border-highlight bg-highlight/30 text-foreground" : undefined}
      >
        {originLabel(question.origin, question.review)}
      </Badge>
      {note && <span>{note}</span>}
      {exam && (
        <span>
          {sourceLine({ banca: exam.banca?.name, year: exam.year, organization: exam.organization, role: exam.role, number: question.number })}
        </span>
      )}
      {question.origin === "ai" && question.styleBanca && <span>No estilo {question.styleBanca.name}</span>}
      {question.origin === "community" && question.author && <span>Proposta por {question.author}, conferida por um administrador</span>}
      {question.status !== "valid" && <Badge variant="destructive">{STATUS_LABELS[question.status]}</Badge>}
      {question.origin === "ai" && question.aiBasis && <span className="basis-full">Baseada em: {question.aiBasis}</span>}
    </div>
  );
}

export function QuestionTags({ question }: { question: Question }) {
  const tags = [question.subject?.name, question.topic?.name, question.difficulty ? DIFFICULTY_LABELS[question.difficulty] : null].filter(Boolean);
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <Badge key={tag} variant="outline">
          {tag}
        </Badge>
      ))}
    </div>
  );
}

/** Base text (collapsible when long), page crop when the PDF has something the text cannot carry, and the stem. */
export function QuestionText({ question, bookletUrl, openContext }: { question: Question; bookletUrl?: string | null; openContext?: boolean }) {
  const context = question.context;
  const crop = bookletUrl && question.hasFigure ? (context?.hasFigure && context.region ? context.region : question.region) : null;
  return (
    <div className="grid gap-4">
      {context && (
        <details open={openContext ?? context.text.length < 1200} className="rounded-lg border bg-muted/40 p-4 [&[open]>summary]:mb-3">
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground">Texto-base</summary>
          <MarkdownView content={context.text} className="text-[0.95rem]" />
        </details>
      )}
      {crop && <FigureCrop url={bookletUrl!} region={crop} label={`Figura da questão ${question.number ?? ""}`} />}
      <MarkdownView content={question.statement} />
      {question.statusNote && <p className="text-sm text-muted-foreground">Observação: {question.statusNote}</p>}
    </div>
  );
}
