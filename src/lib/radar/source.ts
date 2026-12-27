import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { DeadlineUpdate } from "./deadline";
import type { RadarItemInput, SourceId } from "./item";

export type AdminClient = SupabaseClient<Database>;

/**
 * One place the Radar learns about concursos from (spec §4.2: "isole a fonte atrás de uma interface"). `fetch` runs
 * only on the server, in the daily cron or after an admin approves a catalog request.
 */
export type RadarSource = {
  id: SourceId;
  enabled(): boolean;
  /** The items; an incremental source may also bring later acts that move the deadline of items already listed. */
  fetch(now: Date, admin: AdminClient): Promise<RadarItemInput[] | { items: RadarItemInput[]; deadlineUpdates: DeadlineUpdate[] }>;
  /** The fetch returns every current item: the ones missing from it are removed. Otherwise old ones expire. */
  complete?: boolean;
};

// Dates of the Diário Oficial and of registration periods are Brasília days.
export const BRASILIA = "America/Sao_Paulo";
