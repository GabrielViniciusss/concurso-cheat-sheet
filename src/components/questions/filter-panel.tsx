"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

// Collapsed on the phone, always open beside the results on the computer.
export function FilterPanel({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 64rem)");
    const sync = () => {
      if (ref.current && wide.matches) ref.current.open = true;
    };
    sync();
    wide.addEventListener("change", sync);
    return () => wide.removeEventListener("change", sync);
  }, []);
  return (
    <details ref={ref} className="group rounded-xl border bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center justify-between px-4 font-medium lg:hidden">
        {label}
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <div className="border-t p-4 lg:border-0">{children}</div>
    </details>
  );
}
