"use client";

import { formatScore, type Rubric } from "@/lib/essays/model";
import { useDeviceValue } from "./use-device-value";

const key = (id: string) => `discursiva-espelho:${id}`;

function parseChecked(raw: string | null): number[] {
  try {
    const saved = JSON.parse(raw ?? "[]");
    return Array.isArray(saved) ? saved.filter((n): n is number => typeof n === "number") : [];
  } catch {
    return [];
  }
}

// The espelho as a checklist to compare with one's own text; works without AI. Kept on this device only.
export function SelfCheck({ attemptId, rubric }: { attemptId: string; rubric: Rubric }) {
  const [raw, setRaw] = useDeviceValue(key(attemptId));
  const checked = parseChecked(raw);

  function toggle(i: number) {
    setRaw(JSON.stringify(checked.includes(i) ? checked.filter((n) => n !== i) : [...checked, i]));
  }

  const points = rubric.reduce((s, item, i) => s + (checked.includes(i) ? item.pontos : 0), 0);
  const total = rubric.reduce((s, item) => s + item.pontos, 0);

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm text-muted-foreground">Marque o que o seu texto atende. Fica salvo só neste aparelho.</legend>
      {rubric.map((item, i) => (
        <label key={i} className="flex min-h-10 cursor-pointer items-start gap-3 rounded-lg border bg-card px-3 py-2 has-checked:border-primary">
          <input type="checkbox" className="mt-1 size-4.5 accent-primary" checked={checked.includes(i)} onChange={() => toggle(i)} />
          <span className="grid gap-0.5">
            <span className="font-medium">
              {item.criterio} <span className="text-sm font-normal text-muted-foreground tabular-nums">({formatScore(item.pontos)} pts)</span>
            </span>
            {item.descricao && <span className="text-sm text-muted-foreground">{item.descricao}</span>}
          </span>
        </label>
      ))}
      <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
        Pela sua conferência: {formatScore(points)} de {formatScore(total)} pontos.
      </p>
    </fieldset>
  );
}
