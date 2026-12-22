import Link from "next/link";
import { BookOpenText, ListChecks, PenLine, Timer } from "lucide-react";
import type { Block } from "@/lib/schedule/queries";
import type { ListProgress } from "@/lib/questions/queries";
import { formatSectionList, parseSectionList } from "@/lib/materials/sections";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { DoneToggle } from "./done-toggle";

export function sectionsLabel(sections: string | null): string | null {
  if (!sections) return null;
  const numbers = parseSectionList(sections);
  if (!numbers?.length) return null;
  return `${numbers.length === 1 ? "seção" : "seções"} ${formatSectionList(numbers)}`;
}

export function listLabel(progress: ListProgress | undefined, count: number) {
  if (!progress || progress.answered === 0) return `Resolver ${count} ${count === 1 ? "questão" : "questões"}`;
  if (progress.answered < progress.total) return `${progress.answered}/${progress.total} respondidas · continuar`;
  return `${progress.correct}/${progress.total} certas · rever`;
}

// A block about a simulado or a discursiva (the AI schedule writes those) links to where it is done.
export function practiceLink(block: Pick<Block, "discipline" | "title">, sessionKind: string, base: string) {
  const text = `${block.discipline} ${block.title}`.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (/discursiva|redacao/.test(text)) return { href: `${base}/discursiva`, label: "Treinar a discursiva", icon: PenLine };
  if (sessionKind === "mock" || /simulado/.test(text)) return { href: `${base}/simulados/novo`, label: "Fazer um simulado", icon: Timer };
  return null;
}

export function BlockCard({
  block,
  onDone,
  listProgress,
  practice,
}: {
  block: Block;
  onDone?: (done: boolean) => Promise<{ ok: boolean }>;
  listProgress?: ListProgress;
  practice?: ReturnType<typeof practiceLink>;
}) {
  return (
    <article
      aria-label={block.title}
      className={cn("grid gap-3 rounded-xl border bg-card p-4 md:p-5", block.done && "border-success/50 bg-success/5")}
    >
      <Badge variant="secondary">{block.discipline}</Badge>
      <h3 className={cn("text-lg leading-snug font-semibold", block.done && "text-muted-foreground line-through decoration-1")}>{block.title}</h3>
      {block.focus && <p className="text-[0.95rem] text-muted-foreground">{block.focus}</p>}
      {block.readings.length > 0 && (
        <ul className="grid gap-2" aria-label="Leituras">
          {block.readings.map((reading) => {
            const sections = sectionsLabel(reading.sections);
            return (
              <li key={reading.id} className="grid gap-1">
                <Link
                  href={`/materiais/${reading.material.id}?leitura=${reading.id}`}
                  className="flex min-h-10 items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:border-ring/60 hover:bg-muted"
                >
                  <BookOpenText className="size-4 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1">
                    {reading.material.title}
                    {sections && <span className="font-normal text-muted-foreground"> · {sections}</span>}
                  </span>
                </Link>
                {reading.note && <p className="px-1 text-sm text-muted-foreground">{reading.note}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {block.list && (
        <Link
          href={`/questoes/listas/${block.list.id}`}
          className="flex min-h-10 items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:border-ring/60 hover:bg-muted"
        >
          <ListChecks className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 flex-1">
            {listLabel(listProgress, block.list.count)}
            <span className="font-normal text-muted-foreground"> · {block.list.name}</span>
          </span>
        </Link>
      )}
      {practice && (
        <Link
          href={practice.href}
          className="flex min-h-10 items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:border-ring/60 hover:bg-muted"
        >
          <practice.icon className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 flex-1">{practice.label}</span>
        </Link>
      )}
      {onDone && (
        <div className="flex justify-end">
          <DoneToggle done={block.done} label={block.title} action={onDone} />
        </div>
      )}
    </article>
  );
}
