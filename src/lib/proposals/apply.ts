import "server-only";
import { getMyExam } from "@/lib/exams/queries";
import { insertAfterSection, onlyAdds } from "@/lib/materials/append-only";
import { linkGlobalMaterial, requestGlobalAddition } from "@/lib/materials/global";
import { formatSectionList } from "@/lib/materials/sections";
import { createBankMock } from "@/lib/mocks/create";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import {
  PROPOSAL_KINDS,
  isProposalKind,
  type MaterialAppendPayload,
  type MaterialGlobalPayload,
  type MaterialNewPayload,
  type ProposalKind,
  type ProposalView,
  type MockExamPayload,
  type QuestionListPayload,
  type ScheduleDaysPayload,
} from "./schemas";

export class ProposalError extends Error {}

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Context = { supabase: Supabase; userId: string; userExamId: string | null };
type Result = { href?: string; message: string };

function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Topic names the AI wrote → ids of the concurso's edital topics (exact, then one containing the other).
async function topicIds(ctx: Context, names: string[]) {
  if (!ctx.userExamId || names.length === 0) return [];
  const exam = await getMyExam(ctx.userExamId);
  if (!exam) return [];
  const { data } = await ctx.supabase.from("edital_topics").select("id, text").eq("role_id", exam.role.id).is("retired_at", null);
  const topics = (data ?? []).map((t) => ({ id: t.id, text: fold(t.text) }));
  const ids = new Set<string>();
  for (const name of names.map(fold).filter(Boolean)) {
    const hit = topics.find((t) => t.text === name) ?? topics.find((t) => t.text.includes(name) || name.includes(t.text));
    if (hit) ids.add(hit.id);
  }
  return [...ids];
}

async function ownMaterialIds(ctx: Context, ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const { data } = await ctx.supabase.from("materials").select("id").in("id", ids).eq("owner_id", ctx.userId);
  return new Set((data ?? []).map((m) => m.id));
}

async function applyScheduleDays(ctx: Context, payload: ScheduleDaysPayload): Promise<Result> {
  const { supabase } = ctx;
  if (!ctx.userExamId) throw new ProposalError("Esta proposta não é de um concurso.");
  let schedule = await supabase.from("schedules").select("id").eq("user_exam_id", ctx.userExamId).eq("status", "active").maybeSingle();
  if (!schedule.data) {
    schedule = await supabase.from("schedules").insert({ user_exam_id: ctx.userExamId }).select("id").single();
    if (schedule.error || !schedule.data) throw new ProposalError("Não deu para criar o cronograma.");
  }
  const scheduleId = schedule.data.id;
  const days = [...payload.days].sort((a, b) => a.date.localeCompare(b.date));
  const existing = await supabase
    .from("schedule_sessions")
    .select("id, date, schedule_blocks ( id, done_at )")
    .eq("schedule_id", scheduleId)
    .in(
      "date",
      days.map((d) => d.date),
    );
  if (existing.error) throw new ProposalError("Não deu para ler o cronograma.");
  const byDate = new Map(existing.data.map((s) => [s.date, s]));
  const materials = await ownMaterialIds(ctx, days.flatMap((d) => d.blocks.flatMap((b) => b.readings.map((r) => r.materialId))));

  const kept: string[] = [];
  let changed = 0;
  for (const day of days) {
    const current = byDate.get(day.date);
    // Nothing already done moves or disappears.
    if (current?.schedule_blocks.some((b) => b.done_at)) {
      kept.push(day.date);
      continue;
    }
    let sessionId = current?.id;
    if (sessionId) {
      await supabase.from("schedule_blocks").delete().eq("session_id", sessionId);
      const updated = await supabase.from("schedule_sessions").update({ title: day.title, kind: day.kind }).eq("id", sessionId);
      if (updated.error) throw new ProposalError("Não deu para mudar um dia do cronograma.");
    } else {
      const inserted = await supabase.from("schedule_sessions").insert({ schedule_id: scheduleId, date: day.date, title: day.title, kind: day.kind }).select("id").single();
      if (inserted.error) throw new ProposalError("Não deu para criar um dia do cronograma.");
      sessionId = inserted.data.id;
    }
    changed++;
    const blocks = day.kind === "rest" ? [] : day.blocks;
    for (const [position, block] of blocks.entries()) {
      const saved = await supabase
        .from("schedule_blocks")
        .insert({ session_id: sessionId, position, discipline: block.discipline, title: block.title, focus: block.focus || null })
        .select("id")
        .single();
      if (saved.error) throw new ProposalError("Não deu para criar um bloco do cronograma.");
      const readings = block.readings
        .filter((r) => materials.has(r.materialId))
        .map((r, i) => ({ block_id: saved.data.id, material_id: r.materialId, sections: r.sections.length ? formatSectionList(r.sections) : null, note: r.note || null, position: i }));
      if (readings.length) await supabase.from("schedule_readings").insert(readings);
      const topics = await topicIds(ctx, block.topics);
      if (topics.length) await supabase.from("schedule_block_topics").insert(topics.map((topicId) => ({ block_id: saved.data.id, topic_id: topicId })));
    }
  }
  const message =
    `${changed} ${changed === 1 ? "dia ficou" : "dias ficaram"} como na proposta.` +
    (kept.length ? ` ${kept.length} ${kept.length === 1 ? "dia" : "dias"} com bloco concluído não mudaram.` : "");
  return { href: `/concursos/${ctx.userExamId}/cronograma`, message };
}

async function applyMaterialNew(ctx: Context, payload: MaterialNewPayload): Promise<Result> {
  const { supabase } = ctx;
  const material = await supabase
    .from("materials")
    .insert({
      kind: "markdown",
      title: payload.title,
      content: payload.content,
      ai_generated: true,
      reviewed: false,
      source_material_id: payload.sourceMaterialId,
    })
    .select("id")
    .single();
  if (material.error) throw new ProposalError("Não deu para criar o material.");
  if (ctx.userExamId) await supabase.from("user_exam_materials").insert({ user_exam_id: ctx.userExamId, material_id: material.data.id });
  const topics = await topicIds(ctx, payload.topics);
  if (topics.length) await supabase.from("material_topics").insert(topics.map((topicId) => ({ material_id: material.data.id, topic_id: topicId })));
  return { href: `/materiais/${material.data.id}`, message: "Material criado, com a marca “gerado por IA, não revisado”." };
}

async function applyMaterialAppend(ctx: Context, payload: MaterialAppendPayload): Promise<Result> {
  const { supabase } = ctx;
  const { data: material } = await supabase
    .from("materials")
    .select("id, kind, content, global_id")
    .eq("id", payload.materialId)
    .eq("owner_id", ctx.userId)
    .maybeSingle();
  if (!material || (material.kind !== "markdown" && material.kind !== "note")) throw new ProposalError("Material não encontrado.");
  // A global material changes only with the admin's approval (decision 0009).
  if (material.global_id) {
    await requestGlobalAddition(material.global_id, "ai", "Acréscimo proposto pela IA e aceito por um estudante.", payload.text, payload.afterSection).catch(() => {
      throw new ProposalError("Não deu para enviar o pedido de acréscimo.");
    });
    return { message: "Este material é da biblioteca comum: o acréscimo foi enviado ao administrador e entra quando ele aprovar." };
  }
  const before = material.content ?? "";
  const after = insertAfterSection(before, payload.afterSection, payload.text);
  if (!onlyAdds(before, after)) throw new ProposalError("A proposta removeria texto do material e foi recusada.");
  const { error } = await supabase.rpc("save_material_version", { p_material_id: material.id, p_content: after, p_author: "ai" });
  if (error) throw new ProposalError("Não deu para salvar o material.");
  return {
    href: `/materiais/${material.id}${payload.afterSection ? `#s-${payload.afterSection}` : ""}`,
    message: "Texto acrescentado numa versão nova. Dá para voltar no histórico.",
  };
}

async function applyMaterialGlobal(ctx: Context, payload: MaterialGlobalPayload): Promise<Result> {
  try {
    const id = await linkGlobalMaterial(payload.globalId, ctx.userExamId, payload.topicIds);
    return { href: `/materiais/${id}`, message: "Material da biblioteca comum ligado ao concurso e aos tópicos." };
  } catch {
    throw new ProposalError("Não deu para ligar o material.");
  }
}

async function applyQuestionList(ctx: Context, payload: QuestionListPayload): Promise<Result> {
  const { supabase } = ctx;
  // Only questions the person can see right now.
  const { data: visible } = await supabase.from("questions").select("id").in("id", payload.questionIds);
  const ids = payload.questionIds.filter((id) => visible?.some((q) => q.id === id));
  if (ids.length === 0) throw new ProposalError("As questões da proposta não estão mais no banco.");
  const list = await supabase
    .from("question_lists")
    .insert({ user_exam_id: ctx.userExamId, name: payload.name, source: { ai: true, description: payload.description } })
    .select("id")
    .single();
  if (list.error) throw new ProposalError("Não deu para criar a lista.");
  const items = await supabase.from("question_list_items").insert(ids.map((questionId, position) => ({ list_id: list.data.id, question_id: questionId, position })));
  if (items.error) {
    await supabase.from("question_lists").delete().eq("id", list.data.id);
    throw new ProposalError("Não deu para criar a lista.");
  }
  return { href: `/questoes/listas/${list.data.id}`, message: `Lista criada com ${ids.length} ${ids.length === 1 ? "questão" : "questões"}.` };
}

async function applyMockExam(ctx: Context, payload: MockExamPayload): Promise<Result> {
  if (!ctx.userExamId) throw new ProposalError("Esta proposta não é de um concurso.");
  const created = await createBankMock(ctx.userId, ctx.userExamId, {
    title: payload.title,
    size: payload.questions === null ? { kind: "full" } : { kind: "reduced", questions: payload.questions },
    durationMinutes: payload.durationMinutes,
  });
  if ("error" in created) throw new ProposalError(created.error);
  const missing = created.shortages.reduce((sum, s) => sum + s.missing, 0);
  return {
    href: `/concursos/${ctx.userExamId}/simulados/${created.id}`,
    message: missing
      ? `Simulado criado; faltaram ${missing} ${missing === 1 ? "questão" : "questões"} no banco.`
      : "Simulado criado. O cronômetro só começa quando você abrir e clicar em Começar.",
  };
}

const APPLY: { [K in ProposalKind]: (ctx: Context, payload: never) => Promise<Result> } = {
  schedule_days: applyScheduleDays,
  material_new: applyMaterialNew,
  material_append: applyMaterialAppend,
  material_global: applyMaterialGlobal,
  question_list: applyQuestionList,
  mock_exam: applyMockExam,
};

export async function createProposal(
  userExamId: string | null,
  kind: ProposalKind,
  title: string,
  summary: string,
  payload: unknown,
): Promise<string> {
  const checked = PROPOSAL_KINDS[kind].payload.safeParse(payload);
  if (!checked.success) throw new ProposalError(`Proposta inválida: ${checked.error.issues[0]?.message ?? ""}`);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_proposals")
    .insert({ user_exam_id: userExamId, kind, title: title.slice(0, 200), summary: summary.slice(0, 4000), payload: checked.data as unknown as NonNullable<Json> })
    .select("id")
    .single();
  if (error) throw new ProposalError("Não deu para guardar a proposta.");
  return data.id;
}

// Accepting applies the change; the status flips first, so a double click applies it once.
export async function acceptProposal(id: string, userId: string): Promise<Result> {
  const supabase = await createClient();
  const claimed = await supabase
    .from("ai_proposals")
    .update({ status: "accepted", decided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("kind, payload, user_exam_id")
    .maybeSingle();
  if (!claimed.data) throw new ProposalError("Esta proposta já foi decidida.");
  const { kind, payload, user_exam_id } = claimed.data;
  try {
    if (!isProposalKind(kind)) throw new ProposalError("Tipo de proposta desconhecido.");
    const checked = PROPOSAL_KINDS[kind].payload.safeParse(payload);
    if (!checked.success) throw new ProposalError("A proposta está num formato inválido.");
    const result = await APPLY[kind]({ supabase, userId, userExamId: user_exam_id }, checked.data as never);
    await supabase.from("ai_proposals").update({ result }).eq("id", id);
    return result;
  } catch (error) {
    await supabase.from("ai_proposals").update({ status: "pending", decided_at: null }).eq("id", id);
    throw error instanceof ProposalError ? error : new ProposalError("Não deu para aplicar a proposta.");
  }
}

export async function rejectProposal(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_proposals")
    .update({ status: "rejected", decided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (!data?.length) throw new ProposalError("Esta proposta já foi decidida.");
}

export async function getProposals(ids: string[]): Promise<ProposalView[]> {
  if (ids.length === 0) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("ai_proposals").select("id, kind, title, summary, status, payload, result, created_at").in("id", ids);
  return (data ?? [])
    .filter((p) => isProposalKind(p.kind))
    .map((p) => ({
      id: p.id,
      kind: p.kind as ProposalKind,
      title: p.title,
      summary: p.summary,
      status: p.status,
      payload: p.payload,
      result: (p.result as ProposalView["result"]) ?? null,
      createdAt: p.created_at,
    }));
}

/** Pending proposals about one material (additions to it, or a text made from it). */
export async function pendingForMaterial(materialId: string): Promise<ProposalView[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_proposals")
    .select("id")
    .eq("status", "pending")
    .or(`payload->>materialId.eq.${materialId},payload->>sourceMaterialId.eq.${materialId}`)
    .order("created_at", { ascending: false })
    .limit(10);
  return getProposals((data ?? []).map((p) => p.id));
}
