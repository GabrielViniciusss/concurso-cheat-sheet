"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, keepValues, type FormState } from "@/lib/auth/schemas";
import { getMyExam, getTopics, isUuid } from "@/lib/exams/queries";
import { todayIn } from "@/lib/dates";
import { aiAvailable, aiErrorMessage } from "@/lib/ai";
import { proposeAiSchedule } from "@/lib/schedule/ai-schedule";
import { fillFromTopics } from "@/lib/schedule/fill";
import { parseDaysOff, skeletonDays, type Preferences } from "@/lib/schedule/preferences";
import { getPreferences, getSchedule, toPlan } from "@/lib/schedule/queries";
import { reorganize, type Strategy } from "@/lib/schedule/reorganize";
import { blockFormSchema, newScheduleSchema, newSessionSchema, preferencesFormSchema, sessionFormSchema } from "@/lib/schedule/schemas";

const NEW_FIELDS = ["start", "end", "fill", "blocksPerDay", "reviewDays", "daysOff", "notes", "weeklyMock"];
const PREF_FIELDS = ["daysOff", "notes"];

function formObject(formData: FormData) {
  return { ...Object.fromEntries(formData), weekdays: formData.getAll("weekdays"), topicIds: formData.getAll("topicIds") };
}

function refresh(userExamId: string) {
  revalidatePath(`/concursos/${userExamId}`, "layout");
  revalidatePath("/inicio");
}

async function activeScheduleId(userExamId: string): Promise<string | null> {
  if (!isUuid(userExamId)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("schedules").select("id").eq("user_exam_id", userExamId).eq("status", "active").maybeSingle();
  return data?.id ?? null;
}

function preferencesFrom(form: { weekdays: number[]; daysOff: string; notes: string }, today: string) {
  const daysOff = parseDaysOff(form.daysOff, today);
  const preferences: Preferences = { weekdays: form.weekdays, daysOff: daysOff.dates, notes: form.notes };
  return { preferences, invalid: daysOff.invalid };
}

export async function createSchedule(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = keepValues(formData, NEW_FIELDS);
  const myExam = await getMyExam(userExamId);
  if (!myExam) return { error: "Concurso não encontrado." };
  if (await activeScheduleId(userExamId)) return { error: "Este concurso já tem um cronograma." };

  const parsed = newScheduleSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;
  const { preferences, invalid } = preferencesFrom(form, todayIn(user.timezone));
  if (invalid.length) return { fieldErrors: { daysOff: [`Não entendi: ${invalid.join(", ")}. Use dia/mês, como 25/12.`] }, values };

  const days = skeletonDays({ start: form.start, end: form.end, weekdays: form.weekdays, daysOff: preferences.daysOff });
  const supabase = await createClient();
  const saved = await supabase.from("user_exams").update({ preferences }).eq("id", userExamId);
  if (saved.error) return { error: GENERIC_ERROR, values };

  // The AI only proposes: the schedule is created when the proposal is accepted (regra 2).
  if (form.fill === "ai") {
    if (!aiAvailable()) return { error: "A IA não está configurada neste site.", values };
    let proposed: Awaited<ReturnType<typeof proposeAiSchedule>>;
    try {
      proposed = await proposeAiSchedule(user, userExamId, {
        start: form.start,
        end: form.end,
        weekdays: form.weekdays,
        daysOff: preferences.daysOff,
        blocksPerDay: form.blocksPerDay,
        reviewDays: form.reviewDays,
        weeklyMock: form.weeklyMock,
        notes: form.notes,
      });
    } catch (error) {
      console.error("ai schedule failed", error);
      return { error: aiErrorMessage(error), values };
    }
    if ("error" in proposed) return { error: proposed.error, values };
    refresh(userExamId);
    redirect(`/concursos/${userExamId}/preparar?aviso=cronograma-proposto#cronograma`);
  }

  const schedule = await supabase.from("schedules").insert({ user_exam_id: userExamId }).select("id").single();
  if (schedule.error) return { error: GENERIC_ERROR, values };

  const failed = async () => {
    await supabase.from("schedules").delete().eq("id", schedule.data.id);
    return { error: GENERIC_ERROR, values } satisfies FormState;
  };

  const filled =
    form.fill === "edital"
      ? fillFromTopics({
          studyDates: days.filter((day) => day.kind === "study").map((day) => day.date),
          topics: await getTopics(myExam.role.id),
          blocksPerDay: form.blocksPerDay,
          reviewDays: form.reviewDays,
        })
      : [];
  const filledByDate = new Map(filled.map((day) => [day.date, day]));

  const sessions = await supabase
    .from("schedule_sessions")
    .insert(
      days.map((day) => {
        const content = filledByDate.get(day.date);
        return {
          schedule_id: schedule.data.id,
          date: day.date,
          kind: content?.kind ?? day.kind,
          title: content?.title ?? (day.kind === "rest" ? "Folga" : ""),
        };
      }),
    )
    .select("id, date");
  if (sessions.error) return failed();

  const sessionByDate = new Map(sessions.data.map((session) => [session.date, session.id]));
  const blocks = filled.flatMap((day) =>
    day.blocks.map((block, position) => ({ key: `${day.date}:${position}`, sessionId: sessionByDate.get(day.date)!, position, block })),
  );
  if (blocks.length) {
    const inserted = await supabase
      .from("schedule_blocks")
      .insert(blocks.map(({ sessionId, position, block }) => ({ session_id: sessionId, position, discipline: block.discipline, title: block.title, focus: block.focus })))
      .select("id, session_id, position");
    if (inserted.error) return failed();
    const dateBySession = new Map(sessions.data.map((session) => [session.id, session.date]));
    const blockId = new Map(inserted.data.map((row) => [`${dateBySession.get(row.session_id)}:${row.position}`, row.id]));

    const readings = blocks.flatMap(({ key, block }) =>
      block.readings.map((reading, position) => ({ block_id: blockId.get(key)!, material_id: reading.materialId, sections: reading.sections, position })),
    );
    const topics = blocks.flatMap(({ key, block }) => block.topicIds.map((topicId) => ({ block_id: blockId.get(key)!, topic_id: topicId })));
    const [readingsSaved, topicsSaved] = await Promise.all([
      readings.length ? supabase.from("schedule_readings").insert(readings) : null,
      topics.length ? supabase.from("schedule_block_topics").insert(topics) : null,
    ]);
    if (readingsSaved?.error || topicsSaved?.error) return failed();
  }

  refresh(userExamId);
  redirect(`/concursos/${userExamId}/cronograma?aviso=cronograma-criado`);
}

export async function savePreferences(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = keepValues(formData, PREF_FIELDS);
  const parsed = preferencesFormSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const { preferences, invalid } = preferencesFrom(parsed.data, todayIn(user.timezone));
  if (invalid.length) return { fieldErrors: { daysOff: [`Não entendi: ${invalid.join(", ")}. Use dia/mês, como 25/12.`] }, values };

  const supabase = await createClient();
  const saved = await supabase.from("user_exams").update({ preferences }).eq("id", userExamId).select("id");
  if (saved.error || !saved.data.length) return { error: GENERIC_ERROR, values };
  refresh(userExamId);
  redirect(`/concursos/${userExamId}/cronograma?aviso=preferencias-salvas`);
}

export async function deleteSchedule(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "EXCLUIR") {
    return { fieldErrors: { confirm: ["Digite EXCLUIR para confirmar."] } };
  }
  const scheduleId = await activeScheduleId(userExamId);
  if (!scheduleId) return { error: "Este concurso não tem cronograma." };
  const supabase = await createClient();
  const { error } = await supabase.from("schedules").delete().eq("id", scheduleId);
  if (error) return { error: GENERIC_ERROR };
  refresh(userExamId);
  redirect(`/concursos/${userExamId}/cronograma?aviso=cronograma-excluido`);
}

export async function addSession(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = keepValues(formData, ["date", "title", "kind"]);
  const parsed = newSessionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const scheduleId = await activeScheduleId(userExamId);
  if (!scheduleId) return { error: "Este concurso não tem cronograma." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("schedule_sessions")
    .insert({ schedule_id: scheduleId, date: parsed.data.date, title: parsed.data.title, kind: parsed.data.kind });
  if (error?.code === "23505") return { fieldErrors: { date: ["Já existe um dia com essa data. Abra-o para editar."] }, values };
  if (error) return { error: GENERIC_ERROR, values };
  refresh(userExamId);
  redirect(`/concursos/${userExamId}/cronograma/${parsed.data.date}`);
}

export async function saveSession(userExamId: string, sessionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = keepValues(formData, ["title", "kind"]);
  const parsed = sessionFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const supabase = await createClient();
  const { data, error } = await supabase.from("schedule_sessions").update(parsed.data).eq("id", sessionId).select("id");
  if (error || !data.length) return { error: GENERIC_ERROR, values };
  refresh(userExamId);
  return { success: "Dia salvo.", values };
}

export async function deleteSession(userExamId: string, sessionId: string): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("schedule_sessions").delete().eq("id", sessionId);
  refresh(userExamId);
  redirect(`/concursos/${userExamId}/cronograma?aviso=dia-excluido`);
}

export async function saveBlock(userExamId: string, sessionId: string, blockId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = keepValues(formData, ["discipline", "title", "focus", "readings"]);
  const parsed = blockFormSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;
  const fields = { discipline: form.discipline, title: form.title, focus: form.focus || null };

  const supabase = await createClient();
  let id = blockId;
  if (id) {
    const { data, error } = await supabase.from("schedule_blocks").update(fields).eq("id", id).eq("session_id", sessionId).select("id");
    if (error || !data.length) return { error: GENERIC_ERROR, values };
    await Promise.all([
      supabase.from("schedule_readings").delete().eq("block_id", id),
      supabase.from("schedule_block_topics").delete().eq("block_id", id),
    ]);
  } else {
    const { count } = await supabase.from("schedule_blocks").select("id", { count: "exact", head: true }).eq("session_id", sessionId);
    const { data, error } = await supabase
      .from("schedule_blocks")
      .insert({ ...fields, session_id: sessionId, position: count ?? 0 })
      .select("id")
      .single();
    if (error) return { error: GENERIC_ERROR, values };
    id = data.id;
  }

  const [readings, topics] = await Promise.all([
    form.readings.length
      ? supabase.from("schedule_readings").insert(
          form.readings.map((reading, position) => ({
            block_id: id!,
            material_id: reading.materialId,
            sections: reading.sections || null,
            note: reading.note || null,
            position,
          })),
        )
      : null,
    form.topicIds.length ? supabase.from("schedule_block_topics").insert(form.topicIds.map((topicId) => ({ block_id: id!, topic_id: topicId }))) : null,
  ]);
  if (readings?.error) return { error: "Uma das leituras aponta para um material que não está na sua biblioteca.", values };
  if (topics?.error) return { error: GENERIC_ERROR, values };

  refresh(userExamId);
  return { success: blockId ? "Bloco salvo." : "Bloco adicionado.", values: blockId ? values : undefined };
}

export async function deleteBlock(userExamId: string, blockId: string): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("schedule_blocks").delete().eq("id", blockId);
  refresh(userExamId);
}

export async function moveBlock(userExamId: string, sessionId: string, blockId: string, direction: -1 | 1): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("schedule_blocks").select("id, position, created_at").eq("session_id", sessionId);
  if (!data) return;
  const ordered = [...data].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  const index = ordered.findIndex((block) => block.id === blockId);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= ordered.length) return;
  [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
  await Promise.all(ordered.map((block, position) => supabase.from("schedule_blocks").update({ position }).eq("id", block.id)));
  refresh(userExamId);
}

export async function setBlockDone(userExamId: string, blockId: string, done: boolean): Promise<{ ok: boolean }> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schedule_blocks")
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq("id", blockId)
    .select("id");
  if (error || !data.length) return { ok: false };
  refresh(userExamId);
  return { ok: true };
}

export async function applyReorganization(userExamId: string, strategy: Strategy): Promise<void> {
  const user = await requireUser();
  const myExam = await getMyExam(userExamId);
  const schedule = myExam ? await getSchedule(userExamId) : null;
  if (!myExam || !schedule) redirect(`/concursos/${userExamId}/cronograma`);

  // Recomputed from fresh data: the preview may be stale, the rules are the same.
  const supabase = await createClient();
  const preferences = await getPreferences(userExamId);
  const result = reorganize(toPlan(schedule.sessions), todayIn(user.timezone), strategy, preferences);
  if (result.moves.length === 0) redirect(`/concursos/${userExamId}?aviso=nada-a-reorganizar`);

  const { error } = await supabase.rpc("apply_schedule_plan", { p_schedule_id: schedule.id, p_plan: result.plan });
  if (error) redirect(`/concursos/${userExamId}/cronograma/reorganizar?modo=${strategy}&erro=1`);
  refresh(userExamId);
  redirect(`/concursos/${userExamId}?aviso=cronograma-reorganizado`);
}
