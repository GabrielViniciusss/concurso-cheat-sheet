// Labels and small helpers shared by the simulado pages. Pure.

export type MockKind = "bank" | "prior" | "sheet";

export const KIND_LABELS: Record<MockKind, string> = {
  bank: "Do banco, pelas regras",
  prior: "Prova anterior",
  sheet: "Folha de respostas",
};

export type MockState = "ready" | "open" | "expired" | "finished";

/** ready: not started; open: running; expired: time is over but nobody finished it yet; finished. */
export function mockState(mock: { started_at: string | null; deadline_at: string | null; finished_at: string | null }, now: number): MockState {
  if (mock.finished_at) return "finished";
  if (!mock.started_at) return "ready";
  if (mock.deadline_at && new Date(mock.deadline_at).getTime() <= now) return "expired";
  return "open";
}

/** Timer text: "1:05:12", "12:03", "00:45". */
export function clock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Time spent, for the result: "2 h 13 min", "38 min", "menos de 1 min". */
export function spent(ms: number) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return "menos de 1 min";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Letters a question of this format takes. */
export const lettersOf = (format: "multiple_choice" | "true_false", options?: number) =>
  format === "true_false" ? ["C", "E"] : ["A", "B", "C", "D", "E"].slice(0, Math.min(5, Math.max(2, options ?? 5)));

/** Score with comma decimals, as Brazilian results are written. */
export const points = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** The typed key back as text parseKey reads: "CEEXC" when complete, numbered lines ("3 C") when there are gaps. */
export function keyToText(key: string[] | null) {
  if (!key || key.every((k) => !k)) return "";
  if (key.every(Boolean)) return key.join("");
  return key.flatMap((k, i) => (k ? [`${i + 1} ${k}`] : [])).join("\n");
}
