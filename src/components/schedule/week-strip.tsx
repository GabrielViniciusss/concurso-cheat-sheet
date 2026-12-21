import Link from "next/link";
import { Check } from "lucide-react";
import { formatDate, weekdayOf } from "@/lib/dates";
import { isComplete, weekAround } from "@/lib/schedule/model";
import type { Session } from "@/lib/schedule/queries";
import { WEEKDAYS_SHORT } from "@/lib/schedule/preferences";
import { cn } from "@/lib/utils";

// The week of the day on screen, Monday to Sunday: today is marked, complete days get a check.
export function WeekStrip({ sessions, shown, today, href }: { sessions: Session[]; shown: string; today: string; href: (date: string) => string }) {
  const week = weekAround(sessions, shown);
  return (
    <ol className="grid grid-cols-7 gap-1" aria-label="Semana">
      {week.map(({ date, session }) => {
        const complete = session ? isComplete(session) : false;
        const rest = session?.kind === "rest";
        const label = `${formatDate(date, { weekday: "long", day: "numeric", month: "long" })}${
          !session ? ", sem sessão" : rest ? ", folga" : complete ? ", completo" : ""
        }${date === today ? ", hoje" : ""}`;
        const content = (
          <>
            <span className="text-[0.7rem] font-medium tracking-wide uppercase">{WEEKDAYS_SHORT[weekdayOf(date)]}</span>
            <span className="font-heading text-base font-semibold tabular-nums">{Number(date.slice(8, 10))}</span>
            <span aria-hidden className="grid h-4 place-items-center">
              {complete ? <Check className="size-3.5 text-success" /> : rest ? <span className="text-[0.65rem]">folga</span> : session?.blocks.length ? <span className="size-1.5 rounded-full bg-muted-foreground/50" /> : null}
            </span>
          </>
        );
        const className = cn(
          "flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-lg border text-muted-foreground",
          session ? "bg-card hover:border-ring/60" : "border-dashed opacity-60",
          date === today && "border-primary text-foreground ring-1 ring-primary",
          date === shown && "bg-highlight/50 text-highlight-foreground",
        );
        return (
          <li key={date}>
            {session ? (
              <Link href={href(date)} aria-label={label} aria-current={date === shown ? "date" : undefined} className={className}>
                {content}
              </Link>
            ) : (
              <span aria-label={label} className={className}>
                {content}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
