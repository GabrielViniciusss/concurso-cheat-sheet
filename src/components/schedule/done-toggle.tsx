"use client";

import { useOptimistic, useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// The "concluído" box of a block. Flips at once and rolls back if the server refuses.
export function DoneToggle({ done, label, action }: { done: boolean; label: string; action: (done: boolean) => Promise<{ ok: boolean }> }) {
  const [optimistic, setOptimistic] = useOptimistic(done);
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={optimistic}
      aria-label={`Concluído: ${label}`}
      aria-busy={pending}
      onClick={() =>
        startTransition(async () => {
          setOptimistic(!optimistic);
          const result = await action(!optimistic);
          if (!result.ok) toast.error("Não foi possível salvar. Tente de novo.");
        })
      }
      className={cn(
        "flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        optimistic ? "border-success bg-success text-success-foreground" : "bg-background hover:bg-muted",
      )}
    >
      <span
        aria-hidden
        className={cn("grid size-5 place-items-center rounded-md border", optimistic ? "border-success-foreground/60" : "border-muted-foreground/50")}
      >
        {optimistic && <Check className="size-4" />}
      </span>
      {optimistic ? "Concluído" : "Concluir"}
    </button>
  );
}
