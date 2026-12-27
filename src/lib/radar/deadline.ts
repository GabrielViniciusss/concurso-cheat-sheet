// A later act of the Diário Oficial that changes the registration period of a concurso already in the Radar
// (prorrogação, reabertura, retificação): which item it is about and what the item becomes. Pure: unit-tested in
// deadline.test.ts. Decision 0018: only the Radar item changes, never the data of a concurso on the site.

import { z } from "zod";
import { editalRefs, fold, squash } from "./text";

export type DeadlineUpdate = {
  /** idMateria of the act: an act is applied once. */
  actId: string;
  kind: "prorrogacao" | "reabertura" | "retificacao";
  organization: string | null;
  /** Editais the act cites ("206/2026"), never its own number. */
  refs: string[];
  publishedOn: string | null;
  opensAt: string | null;
  closesAt: string;
  url: string | null;
};

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

export const deadlineChangeSchema = z.object({
  actId: z.string().min(1).max(200),
  kind: z.enum(["prorrogacao", "reabertura", "retificacao"]),
  publishedOn: isoDate,
  opensBefore: isoDate,
  opensAfter: isoDate,
  closesBefore: isoDate,
  closesAfter: isoDate,
  url: z.string().regex(/^https?:\/\//i).max(2000).nullable(),
});

/** One change kept in `radar_items.deadline_changes`. */
export type DeadlineChange = z.infer<typeof deadlineChangeSchema>;

const MAX_CHANGES = 20;

/** The stored list, skipping entries in an unknown shape (never breaks the page). */
export function readDeadlineChanges(value: unknown): DeadlineChange[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const parsed = deadlineChangeSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

export type ListedItem = { id: string; title: string; organization: string | null; published_on: string | null };

const sameOrganization = (a: string | null, b: string | null) => Boolean(a && b && fold(squash(a)) === fold(squash(b)));

/**
 * The Radar item an act is about: same órgão and an edital number the act cites, published before it. Only when
 * exactly one item matches: an act about one of two listed editais with the same number is left alone.
 */
export function matchDeadlineUpdate<T extends ListedItem>(update: DeadlineUpdate, items: T[]): T | null {
  const matches = items.filter(
    (item) =>
      sameOrganization(item.organization, update.organization) &&
      (!update.publishedOn || !item.published_on || item.published_on <= update.publishedOn) &&
      editalRefs(item.title).some((ref) => update.refs.includes(ref)),
  );
  return matches.length === 1 ? matches[0] : null;
}

type ItemDates = { opens_at: string | null; closes_at: string | null; deadline_changes: unknown };

/** The item's new dates and change list, or null when the act was already applied or changes nothing. */
export function applyDeadlineUpdate(
  item: ItemDates,
  update: DeadlineUpdate,
): { opens_at: string | null; closes_at: string; deadline_changes: DeadlineChange[] } | null {
  const changes = readDeadlineChanges(item.deadline_changes);
  if (changes.some((change) => change.actId === update.actId)) return null;
  // A prorrogação that gives only the new last day keeps the opening; a range replaces both.
  let opensAt = update.opensAt ?? item.opens_at;
  if (opensAt && opensAt > update.closesAt) opensAt = null;
  if (update.closesAt === item.closes_at && opensAt === item.opens_at) return null;
  const change: DeadlineChange = {
    actId: update.actId,
    kind: update.kind,
    publishedOn: update.publishedOn,
    opensBefore: item.opens_at,
    opensAfter: opensAt,
    closesBefore: item.closes_at,
    closesAfter: update.closesAt,
    url: update.url,
  };
  return { opens_at: opensAt, closes_at: update.closesAt, deadline_changes: [...changes, change].slice(-MAX_CHANGES) };
}

const brDate = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : null);
const KIND_LABEL: Record<DeadlineChange["kind"], string> = {
  prorrogacao: "Inscrições prorrogadas",
  reabertura: "Inscrições reabertas",
  retificacao: "Prazo de inscrição retificado",
};

/** "Inscrições prorrogadas no Diário Oficial de 10/01/2027 (antes: até 04/02/2027)". */
export function describeDeadlineChange(change: DeadlineChange): string {
  const on = brDate(change.publishedOn);
  const before = brDate(change.closesBefore);
  return `${KIND_LABEL[change.kind]}${on ? ` no Diário Oficial de ${on}` : ""}${before ? ` (antes: até ${before})` : ""}`;
}
