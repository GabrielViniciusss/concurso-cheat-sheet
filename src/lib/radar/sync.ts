import "server-only";
import { addDays, todayIn } from "@/lib/dates";
import { toRows, type SourceId } from "./item";
import { BRASILIA, type AdminClient, type RadarSource } from "./source";
import { catalogSource } from "./sources/catalog";
import { douSource } from "./sources/dou";
import { pciSource } from "./sources/pci";

export const RADAR_SOURCES: RadarSource[] = [catalogSource, douSource, pciSource];

/** Sources that are on in this environment (the Radar shows only these). */
export function enabledSourceIds(): SourceId[] {
  return RADAR_SOURCES.filter((source) => source.enabled()).map((source) => source.id);
}

export type SourceResult = {
  source: SourceId;
  ok: boolean;
  saved: number;
  dropped: number;
  removed: number;
  total: number;
  error?: string;
};

const CHUNK = 500;
// Incremental sources (one day of the DOU at a time) keep an item until a month after registration closed, or
// 4 months after publication when the notice gave no date (INlabs itself keeps 4 months).
const KEEP_AFTER_CLOSE_DAYS = 30;
const KEEP_UNDATED_DAYS = 120;

async function removeMissing(admin: AdminClient, source: SourceId, keep: Set<string>): Promise<number> {
  const existing = await admin.from("radar_items").select("id, external_id").eq("source", source).range(0, 9999);
  if (existing.error) throw new Error(existing.error.message);
  const stale = existing.data.filter((row) => !keep.has(row.external_id)).map((row) => row.id);
  for (let i = 0; i < stale.length; i += CHUNK) {
    const { error } = await admin.from("radar_items").delete().in("id", stale.slice(i, i + CHUNK));
    if (error) throw new Error(error.message);
  }
  return stale.length;
}

async function removeExpired(admin: AdminClient, source: SourceId, today: string): Promise<number> {
  const closed = await admin
    .from("radar_items")
    .delete({ count: "exact" })
    .eq("source", source)
    .lt("closes_at", addDays(today, -KEEP_AFTER_CLOSE_DAYS));
  if (closed.error) throw new Error(closed.error.message);
  const undated = await admin
    .from("radar_items")
    .delete({ count: "exact" })
    .eq("source", source)
    .is("closes_at", null)
    .lt("published_on", addDays(today, -KEEP_UNDATED_DAYS));
  if (undated.error) throw new Error(undated.error.message);
  return (closed.count ?? 0) + (undated.count ?? 0);
}

async function syncSource(admin: AdminClient, source: RadarSource, now: Date): Promise<SourceResult> {
  const items = await source.fetch(now, admin);
  const { rows, dropped } = toRows(source.id, items);
  for (let i = 0; i < rows.length; i += CHUNK) {
    // `hidden` and `first_seen_at` are not in the rows: an admin's choice and the first sighting survive the update.
    const { error } = await admin.from("radar_items").upsert(rows.slice(i, i + CHUNK), { onConflict: "source,external_id" });
    if (error) throw new Error(error.message);
  }
  const removed = source.complete
    ? await removeMissing(admin, source.id, new Set(rows.map((row) => row.external_id)))
    : await removeExpired(admin, source.id, todayIn(BRASILIA, now));
  const count = await admin.from("radar_items").select("id", { count: "exact", head: true }).eq("source", source.id);
  if (count.error) throw new Error(count.error.message);
  return { source: source.id, ok: true, saved: rows.length, dropped, removed, total: count.count ?? 0 };
}

/**
 * Runs each enabled source and records how it went in `radar_sources`. One source failing never stops the others.
 * `admin` is the service-role client: call only from the cron route or after checking the caller is an admin.
 */
export async function syncRadar(admin: AdminClient, now: Date, sources: RadarSource[] = RADAR_SOURCES): Promise<SourceResult[]> {
  const results: SourceResult[] = [];
  for (const source of sources) {
    if (!source.enabled()) continue;
    const runAt = now.toISOString();
    let result: SourceResult;
    try {
      result = await syncSource(admin, source, now);
      await admin
        .from("radar_sources")
        .update({ last_run_at: runAt, last_ok_at: new Date().toISOString(), last_error: null, item_count: result.total })
        .eq("source", source.id);
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 2000) || "erro desconhecido";
      console.error(`radar sync ${source.id}`, error);
      await admin.from("radar_sources").update({ last_run_at: runAt, last_error: message }).eq("source", source.id);
      result = { source: source.id, ok: false, saved: 0, dropped: 0, removed: 0, total: 0, error: message };
    }
    results.push(result);
  }
  return results;
}
