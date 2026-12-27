"use client";

import { createContext, useCallback, useContext, useId, useMemo, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { CLASSIFY_FORM, applyClassified, unclassifiedCount, type Classification, type ClassifiedRow, type View } from "@/lib/questions/conference";
import { DIFFICULTY_LABELS } from "@/lib/questions/model";

// The conference list is server-rendered once; a batch classification updates its badges, the "Sem matéria"
// count and view here instead of rendering every question again.

type Store = { values: Record<string, Classification>; apply: (rows: ClassifiedRow[]) => void };

const ClassificationContext = createContext<Store | null>(null);

export function ClassificationProvider({ initial, children }: { initial: Record<string, Classification>; children: ReactNode }) {
  const [seen, setSeen] = useState(initial);
  const [values, setValues] = useState(initial);
  // A new render from the server (another view, AI classification, a saved question) is fresher than any batch kept here.
  if (seen !== initial) {
    setSeen(initial);
    setValues(initial);
  }
  const apply = useCallback((rows: ClassifiedRow[]) => setValues((current) => applyClassified(current, rows)), []);
  const store = useMemo(() => ({ values, apply }), [values, apply]);
  return <ClassificationContext value={store}>{children}</ClassificationContext>;
}

/** For the batch form: applies its result to the list (a no-op outside the conference). */
export function useApplyClassification() {
  return useContext(ClassificationContext)?.apply;
}

function useClassification(id: string): Classification {
  return useContext(ClassificationContext)?.values[id] ?? { subject: null, topic: null, difficulty: null };
}

export function ClassifyCheckbox({ id, number }: { id: string; number: number | null }) {
  const { subject } = useClassification(id);
  return (
    <input
      type="checkbox"
      name="ids"
      value={id}
      form={CLASSIFY_FORM}
      data-classified={subject ? "1" : "0"}
      aria-label={`Selecionar a questão ${number}`}
      className="mt-1 size-5 accent-primary"
    />
  );
}

export function ClassificationBadges({ id }: { id: string }) {
  const { subject, topic, difficulty } = useClassification(id);
  return (
    <>
      <Badge variant="outline">{subject ?? "Sem matéria"}</Badge>
      {topic && <Badge variant="outline">{topic}</Badge>}
      {difficulty && <Badge variant="outline">{DIFFICULTY_LABELS[difficulty]}</Badge>}
    </>
  );
}

/** A question of the list: "Sem matéria" hides it once classified; the other views were decided by the server. */
export function ConferenceItem({ id, view, visible, children }: { id: string; view: View; visible: boolean; children: ReactNode }) {
  const { subject } = useClassification(id);
  return <li hidden={view === "sem-materia" ? !!subject : !visible}>{children}</li>;
}

export function ViewCount({ view, count }: { view: View; count: number }) {
  const store = useContext(ClassificationContext);
  return <span className="tabular-nums opacity-80">{view === "sem-materia" && store ? unclassifiedCount(store.values) : count}</span>;
}

export function EmptyView({ view, count }: { view: View; count: number }) {
  const store = useContext(ClassificationContext);
  const shown = view === "sem-materia" && store ? unclassifiedCount(store.values) : count;
  if (shown > 0) return null;
  return <p className="rounded-xl border bg-card p-6 text-center text-muted-foreground">Nenhuma questão aqui.</p>;
}

/** Mounts its content (a correction form) only when asked: a long exam no longer renders one form per question. */
export function OnDemand({ label, srLabel, children }: { label: string; srLabel?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="w-full">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-10 cursor-pointer items-center text-sm font-medium text-primary hover:underline"
      >
        {open ? "Fechar" : label}
        {srLabel && !open && <span className="sr-only"> {srLabel}</span>}
      </button>
      {open && (
        <div id={id} className="mt-3">
          {children}
        </div>
      )}
    </div>
  );
}
