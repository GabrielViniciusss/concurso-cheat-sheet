import Link from "next/link";
import { Check, CircleAlert } from "lucide-react";
import { formatDate, startOfWeek } from "@/lib/dates";
import { isComplete, SESSION_KINDS } from "@/lib/schedule/model";
import type { Session } from "@/lib/schedule/queries";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Every day of the schedule, week by week. `href` decides where a day opens (the "Hoje" view or the editor).
export function ScheduleList({ sessions, today, href, current }: { sessions: Session[]; today: string; href: (date: string) => string; current?: string }) {
  const weeks = new Map<string, Session[]>();
  for (const session of sessions) {
    const monday = startOfWeek(session.date);
    weeks.set(monday, [...(weeks.get(monday) ?? []), session]);
  }

  return (
    <div className="grid min-w-0 gap-5">
      {[...weeks].map(([monday, days]) => (
        <section key={monday} aria-label={`Semana de ${formatDate(monday, { day: "numeric", month: "long" })}`} className="grid min-w-0 gap-1.5">
          <h3 className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Semana de {formatDate(monday, { day: "numeric", month: "short" })}
          </h3>
          <ul className="min-w-0 divide-y rounded-xl border bg-card">
            {days.map((session) => {
              const done = session.blocks.filter((block) => block.done).length;
              const complete = isComplete(session);
              const late = session.date < today && session.kind !== "rest" && done < session.blocks.length;
              const rest = session.kind === "rest";
              return (
                <li key={session.id}>
                  <Link
                    href={href(session.date)}
                    aria-current={current === session.date ? "date" : undefined}
                    className={cn(
                      "flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-muted md:px-4",
                      current === session.date && "bg-highlight/40",
                      rest && "text-muted-foreground",
                    )}
                  >
                    <span className={cn("w-20 shrink-0 text-sm tabular-nums", session.date === today && "font-semibold text-primary")}>
                      {formatDate(session.date, { weekday: "short", day: "2-digit", month: "2-digit" })}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {session.kind !== "study" && (
                        <Badge variant={rest ? "outline" : "secondary"} className="mr-2">
                          {SESSION_KINDS[session.kind]}
                        </Badge>
                      )}
                      {rest ? null : session.title || <span className="text-muted-foreground">Sem título</span>}
                    </span>
                    {session.blocks.length > 0 && (
                      <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground tabular-nums">
                        {complete ? (
                          <Check className="size-4 text-success" aria-label="completo" />
                        ) : late ? (
                          <CircleAlert className="size-4 text-highlight-foreground dark:text-highlight" aria-label="atrasado" />
                        ) : null}
                        {done}/{session.blocks.length}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
