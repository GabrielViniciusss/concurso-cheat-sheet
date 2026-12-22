"use client";

import { useEffect, useState } from "react";
import { countdown } from "@/lib/questions/model";

/** Time left in the season, updated every minute. The server renders the first value. */
export function SeasonCountdown({ endsAt, initial }: { endsAt: string; initial: string }) {
  const [label, setLabel] = useState(initial);
  useEffect(() => {
    const end = new Date(endsAt);
    const tick = () => setLabel(countdown(end, new Date()));
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, [endsAt]);
  return (
    <time dateTime={endsAt} className="rounded-sm bg-highlight/70 px-1 font-semibold text-highlight-foreground">
      {label}
    </time>
  );
}
