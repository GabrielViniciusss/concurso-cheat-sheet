// Pure helpers for showing AI usage.

export function formatTokens(n: number) {
  if (n < 1_000) return `${n}`;
  if (n < 1_000_000) return `${Math.round(n / 1_000)} mil`;
  const millions = (n / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return `${millions} ${n < 2_000_000 ? "milhão" : "milhões"}`;
}

export function usagePercent(used: number, limit: number) {
  if (limit <= 0) return 100;
  return Math.min(100, Math.round((used / limit) * 100));
}

/** "1º de janeiro" for the month after `month` (YYYY-MM-DD, first day). */
export function renewalDate(month: string) {
  const [y, m] = month.split("-").map(Number);
  const next = new Date(Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1));
  return `1º de ${next.toLocaleString("pt-BR", { month: "long", timeZone: "UTC" })}`;
}
