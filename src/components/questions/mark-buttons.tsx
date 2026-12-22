"use client";

import { useState, useTransition } from "react";
import { Bookmark, Flame, Star } from "lucide-react";
import { toast } from "sonner";
import { setMark, type MarkKind } from "@/app/(app)/questoes/actions";
import { cn } from "@/lib/utils";

const MARKS: { kind: MarkKind; label: string; icon: typeof Star }[] = [
  { kind: "difficult", label: "Difícil", icon: Flame },
  { kind: "review", label: "Revisar", icon: Bookmark },
  { kind: "favorite", label: "Favorita", icon: Star },
];

export function MarkButtons({ questionId, initial }: { questionId: string; initial: Record<MarkKind, boolean> }) {
  const [marks, setMarks] = useState(initial);
  const [, startTransition] = useTransition();

  function toggle(kind: MarkKind) {
    const value = !marks[kind];
    setMarks((m) => ({ ...m, [kind]: value }));
    startTransition(async () => {
      const result = await setMark(questionId, kind, value);
      if (result.error) {
        setMarks((m) => ({ ...m, [kind]: !value }));
        toast.error("Não foi possível salvar a marcação.");
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Marcações">
      {MARKS.map(({ kind, label, icon: Icon }) => (
        <button
          key={kind}
          type="button"
          aria-pressed={marks[kind]}
          onClick={() => toggle(kind)}
          className={cn(
            "inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2",
            marks[kind] && "border-highlight bg-highlight/50 text-highlight-foreground hover:bg-highlight/70",
          )}
        >
          <Icon className={cn("size-4", marks[kind] && "fill-current")} aria-hidden />
          {label}
        </button>
      ))}
    </div>
  );
}
