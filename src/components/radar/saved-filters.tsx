import Link from "next/link";
import { Bell, BellOff, Trash2 } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { Button } from "@/components/ui/button";
import type { SavedRadarFilter } from "@/lib/radar/queries";
import { cn } from "@/lib/utils";

type Props = {
  filters: SavedRadarFilter[];
  /** radarHref of the filter on screen, to mark the saved one that is applied. */
  currentHref: string;
  setNotify: (id: string, notify: boolean) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

/** The person's saved Radar filters: apply, turn the notice on or off, delete. */
export function SavedFilters({ filters, currentHref, setNotify, remove }: Props) {
  if (filters.length === 0) return null;
  return (
    <ul className="grid gap-1">
      {filters.map((saved) => {
        const applied = saved.href === currentHref;
        return (
          <li key={saved.id} className="flex items-center gap-1">
            <Link
              href={saved.href}
              aria-current={applied ? "page" : undefined}
              className={cn(
                "flex min-h-10 min-w-0 flex-1 items-center rounded-md px-2 text-sm hover:bg-accent hover:text-accent-foreground",
                applied && "bg-primary/10 font-medium text-primary",
              )}
            >
              <span className="truncate">{saved.name}</span>
            </Link>
            <form action={setNotify.bind(null, saved.id, !saved.notify)}>
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                className={cn("size-10", saved.notify ? "text-primary" : "text-muted-foreground")}
                aria-pressed={saved.notify}
                aria-label={`Avisar de concursos novos em “${saved.name}”`}
                title={saved.notify ? "Avisos ligados: toque para desligar" : "Avisos desligados: toque para ligar"}
              >
                {saved.notify ? <Bell aria-hidden /> : <BellOff aria-hidden />}
              </Button>
            </form>
            <ConfirmAction
              action={remove.bind(null, saved.id)}
              trigger={
                <>
                  <Trash2 aria-hidden />
                  <span className="sr-only">Apagar o filtro “{saved.name}”</span>
                </>
              }
              className="size-10 px-0"
              title="Apagar este filtro?"
              description={`O filtro “${saved.name}” sai da lista e você deixa de receber avisos dele.`}
              confirm="Apagar filtro"
              pending="Apagando…"
            />
          </li>
        );
      })}
    </ul>
  );
}
