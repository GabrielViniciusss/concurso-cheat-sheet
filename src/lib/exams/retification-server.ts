import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { writeEditalHash } from "./edital-hash";
import { readRules } from "./rules";
import {
  applyProposal,
  diffSnapshots,
  planTopicWrites,
  planUndo,
  readSnapshot,
  tickedFor,
  type CargoProposal,
  type EditalChange,
  type EditalSnapshot,
  type SnapshotTopic,
} from "./retification";

// Database side of the retificação. Every function takes the caller's client: RLS and the security definer
// functions (remove_edital_topics, publish_edital_version) decide what the caller may change.

type Client = SupabaseClient<Database>;

const TOPIC_PAGE = 1000;

/** The concurso as it is now: dates, and every cargo with its rules and active topics. */
export async function loadSnapshot(supabase: Client, examId: string): Promise<EditalSnapshot> {
  const [exam, roles] = await Promise.all([
    supabase.from("exams").select("registration_end, exam_date").eq("id", examId).single(),
    supabase.from("exam_roles").select("id, name, vacancies, salary, rules").eq("exam_id", examId).order("position").order("created_at"),
  ]);
  if (exam.error) throw exam.error;
  if (roles.error) throw roles.error;
  const ids = roles.data.map((r) => r.id);
  // Paged: the API returns at most 1000 rows per request, and a cargo may have up to 2000 topics.
  const topics: { id: string; role_id: string; discipline: string; text: string }[] = [];
  for (let from = 0; ids.length > 0; from += TOPIC_PAGE) {
    const page = await supabase
      .from("edital_topics")
      .select("id, role_id, discipline, text")
      .in("role_id", ids)
      .is("retired_at", null)
      .order("position")
      .order("id")
      .range(from, from + TOPIC_PAGE - 1);
    if (page.error) throw page.error;
    topics.push(...page.data);
    if (page.data.length < TOPIC_PAGE) break;
  }
  return {
    registrationEnd: exam.data.registration_end,
    examDate: exam.data.exam_date,
    roles: roles.data.map((r) => ({
      id: r.id,
      name: r.name,
      vacancies: r.vacancies,
      salary: r.salary,
      rules: readRules(r.rules),
      topics: topics.filter((t) => t.role_id === r.id).map((t) => ({ id: t.id, discipline: t.discipline, text: t.text })),
    })),
  };
}

const topicKey = (t: { discipline: string; text: string }) => `${t.discipline.trim().toLowerCase()}\u0000${t.text.trim().toLowerCase()}`;

/**
 * Writes a cargo's topics. Topics leaving the edital go through remove_edital_topics: deleted if nothing links to
 * them, retired otherwise (materials and schedule blocks of every member keep their link). A topic coming back
 * with the same matéria and text revives the retired one, links included.
 */
export async function writeTopics(
  supabase: Client,
  roleId: string,
  plan: {
    insert: { id?: string; discipline: string; text: string; position: number }[];
    update: { id: string; discipline: string; text: string; position: number }[];
    remove: string[];
  },
): Promise<{ error: string | null }> {
  let insert = plan.insert;
  if (insert.length > 0) {
    const retired = await supabase.from("edital_topics").select("id, discipline, text").eq("role_id", roleId).not("retired_at", "is", null);
    if (retired.error) return { error: retired.error.message };
    // A row that names a retired topic (undoing a retificação) revives that one; otherwise the same matéria and text.
    const byId = new Set(retired.data.map((t) => t.id));
    const pool = new Map<string, string>();
    for (const t of retired.data) if (!pool.has(topicKey(t))) pool.set(topicKey(t), t.id);
    const revive: typeof plan.update = [];
    insert = insert.filter((row) => {
      const id = row.id && byId.has(row.id) ? row.id : pool.get(topicKey(row));
      if (!id) return true;
      byId.delete(id);
      for (const [key, value] of pool) if (value === id) pool.delete(key);
      revive.push({ id, discipline: row.discipline, text: row.text, position: row.position });
      return false;
    });
    for (const row of revive) {
      const { error } = await supabase
        .from("edital_topics")
        .update({ discipline: row.discipline, text: row.text, position: row.position, retired_at: null })
        .eq("id", row.id);
      if (error) return { error: error.message };
    }
  }
  if (plan.remove.length > 0) {
    const { error } = await supabase.rpc("remove_edital_topics", { topic_ids: plan.remove });
    if (error) return { error: error.message };
  }
  for (const row of plan.update) {
    const { error } = await supabase
      .from("edital_topics")
      .update({ discipline: row.discipline, text: row.text, position: row.position })
      .eq("id", row.id);
    if (error) return { error: error.message };
  }
  if (insert.length > 0) {
    const { error } = await supabase
      .from("edital_topics")
      .insert(insert.map((row) => ({ discipline: row.discipline, text: row.text, position: row.position, role_id: roleId })));
    if (error) return { error: error.message };
  }
  return { error: null };
}

/**
 * Writes the ticked lines of the AI proposals (one per cargo) over `current`, the concurso as it is now (the
 * proposals were computed from it). `values` are the form's `<roleId>:<change id>`; nothing else is written.
 */
export async function applyProposals(
  supabase: Client,
  examId: string,
  current: EditalSnapshot,
  proposals: CargoProposal[],
  values: string[],
): Promise<{ error: "too_many_topics" | "failed" | null }> {
  const applied = proposals.flatMap(({ roleId, proposal }) => {
    const role = current.roles.find((r) => r.id === roleId);
    return role ? [{ role, result: applyProposal(role, proposal, tickedFor(roleId, values)) }] : [];
  });
  const plans = applied.map(({ role, result }) => (result.topics ? planTopicWrites(role.topics, result.topics) : null));
  if (plans.some((plan) => plan && plan.total > 2000)) return { error: "too_many_topics" };

  const dates = Object.assign({}, ...applied.map(({ result }) => result.exam)) as { registrationEnd?: string; examDate?: string };
  if (dates.registrationEnd || dates.examDate) {
    const { error } = await supabase
      .from("exams")
      .update({
        ...(dates.registrationEnd ? { registration_end: dates.registrationEnd } : {}),
        ...(dates.examDate ? { exam_date: dates.examDate } : {}),
      })
      .eq("id", examId);
    if (error) return { error: "failed" };
  }
  for (const [i, { role, result }] of applied.entries()) {
    if (result.role.vacancies || result.role.salary || result.rules) {
      const { error } = await supabase
        .from("exam_roles")
        .update({
          ...(result.role.vacancies ? { vacancies: result.role.vacancies } : {}),
          ...(result.role.salary ? { salary: result.role.salary } : {}),
          ...(result.rules ? { rules: result.rules as unknown as NonNullable<Json> } : {}),
        })
        .eq("id", role.id);
      if (error) return { error: "failed" };
    }
    const plan = plans[i];
    if (plan) {
      const written = await writeTopics(supabase, role.id, plan);
      if (written.error) return { error: "failed" };
    }
  }
  return { error: null };
}

export type EditalDraft = {
  id: string;
  examId: string;
  editalPath: string | null;
  note: string | null;
  baseline: unknown;
  createdBy: string | null;
  createdAt: string;
};

export async function getDraft(supabase: Client, examId: string): Promise<EditalDraft | null> {
  const { data, error } = await supabase
    .from("exam_edital_versions")
    .select("id, exam_id, edital_path, note, baseline, created_by, created_at")
    .eq("exam_id", examId)
    .eq("status", "draft")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    examId: data.exam_id,
    editalPath: data.edital_path,
    note: data.note,
    baseline: data.baseline,
    createdBy: data.created_by,
    createdAt: data.created_at,
  };
}

/**
 * Starts a retificação: the new PDF, the note and the concurso as it is now (to show what changed at the end).
 * `sha256` must come from the bytes of the PDF, computed on the server.
 */
export async function createDraft(
  supabase: Client,
  draft: { examId: string; editalPath: string; sha256: string; note: string | null; baseline: EditalSnapshot },
) {
  const created = await supabase
    .from("exam_edital_versions")
    .insert({
      exam_id: draft.examId,
      edital_path: draft.editalPath,
      note: draft.note,
      baseline: draft.baseline as unknown as Json,
    })
    .select("id")
    .single();
  // The caller hashed the PDF's bytes; users cannot write the hash themselves (migration 20261228150000).
  if (created.data) await writeEditalHash("exam_edital_versions", created.data.id, draft.sha256);
  return created;
}

/** Publishes the draft as the next version; members get the edital_update notice. Returns the version number. */
export async function publishDraft(supabase: Client, draftId: string, changes: EditalChange[]) {
  return supabase.rpc("publish_edital_version", { target: draftId, version_changes: changes as unknown as Json });
}

export type PublishedVersion = {
  id: string;
  version: number;
  editalPath: string | null;
  note: string | null;
  changes: unknown;
  publishedAt: string | null;
};

export async function listVersions(supabase: Client, examId: string): Promise<PublishedVersion[]> {
  const { data, error } = await supabase
    .from("exam_edital_versions")
    .select("id, version, edital_path, note, changes, published_at")
    .eq("exam_id", examId)
    .eq("status", "published")
    .order("version", { ascending: false });
  if (error) throw error;
  return data.map((v) => ({
    id: v.id,
    version: v.version ?? 0,
    editalPath: v.edital_path,
    note: v.note,
    changes: v.changes,
    publishedAt: v.published_at,
  }));
}

/** Topics of a cargo that left the edital but still have links (shown apart on the Edital page). */
export async function retiredTopics(supabase: Client, roleId: string): Promise<SnapshotTopic[]> {
  const { data, error } = await supabase
    .from("edital_topics")
    .select("id, discipline, text")
    .eq("role_id", roleId)
    .not("retired_at", "is", null)
    .order("position");
  if (error) throw error;
  return data;
}

/**
 * Brings the concurso back to the baseline of a retificação being cancelled. Returns whether cargos were added or
 * removed meanwhile (not undone: the caller must not cancel then).
 */
export async function undoToBaseline(
  supabase: Client,
  examId: string,
  baseline: EditalSnapshot,
  current: EditalSnapshot,
): Promise<{ error: string | null; rolesChanged: boolean }> {
  const plan = planUndo(baseline, current);
  if (Object.keys(plan.exam).length > 0) {
    const { error } = await supabase.from("exams").update(plan.exam).eq("id", examId);
    if (error) return { error: error.message, rolesChanged: plan.rolesChanged };
  }
  for (const role of plan.roles) {
    if (Object.keys(role.update).length > 0) {
      const { rules, ...fields } = role.update;
      const { error } = await supabase
        .from("exam_roles")
        .update({ ...fields, ...(rules ? { rules: rules as unknown as NonNullable<Json> } : {}) })
        .eq("id", role.id);
      if (error) return { error: error.message, rolesChanged: plan.rolesChanged };
    }
    if (role.topics) {
      const written = await writeTopics(supabase, role.id, role.topics);
      if (written.error) return { error: written.error, rolesChanged: plan.rolesChanged };
    }
  }
  return { error: null, rolesChanged: plan.rolesChanged };
}

export type CancelOutcome = "cancelled" | "undone" | "changed" | "not_undone" | "roles_changed" | "error";

/**
 * Cancels a draft. Edits made during it are already in the concurso's data: with any, a plain cancel is refused
 * ("changed": members would get them with no version and no notice); "undo" first brings the data back to the
 * baseline and cancels only if nothing is left. The draft row goes; the PDF and the AI job are the caller's.
 */
export async function cancelDraft(
  supabase: Client,
  examId: string,
  draft: { id: string; baseline: unknown },
  undo: boolean,
): Promise<CancelOutcome> {
  const baseline = readSnapshot(draft.baseline);
  let undone = false;
  if (baseline) {
    const current = await loadSnapshot(supabase, examId);
    if (diffSnapshots(baseline, current).length > 0) {
      if (!undo) return "changed";
      const result = await undoToBaseline(supabase, examId, baseline, current);
      if (result.error) {
        console.error("undo retificação", result.error);
        return "error";
      }
      if (diffSnapshots(baseline, await loadSnapshot(supabase, examId)).length > 0) return result.rolesChanged ? "roles_changed" : "not_undone";
      undone = true;
    }
  }
  const { error } = await supabase.from("exam_edital_versions").delete().eq("id", draft.id).eq("status", "draft");
  if (error) return "error";
  return undone ? "undone" : "cancelled";
}
