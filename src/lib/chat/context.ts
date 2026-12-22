import "server-only";
import { daysBetween, todayIn, weekdayOf } from "@/lib/dates";
import { getMyExam, getTopics, type MyExam } from "@/lib/exams/queries";
import { formatDuration, rulesSummary } from "@/lib/exams/rules";
import { listMaterials } from "@/lib/materials/queries";
import { errorNotebook } from "@/lib/questions/queries";
import { lateBlocks, progress, SESSION_KINDS } from "@/lib/schedule/model";
import { WEEKDAYS, formatDaysOff } from "@/lib/schedule/preferences";
import { getPreferences, getSchedule, toPlan } from "@/lib/schedule/queries";
import { createClient } from "@/lib/supabase/server";

// What the chat knows about one concurso, rebuilt for every message (spec §6): edital, materials, schedule,
// performance and errors of *that* concurso. Long parts are cut; material text is fetched by a tool instead.

const MAX_TOPIC = 140;
const MAX_TOPICS_CHARS = 9_000;

function cut(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

async function performance(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("question_answers")
    .select("correct, first_attempt, question:questions ( subject:subjects ( name ) )")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1000);
  const bySubject = new Map<string, { right: number; total: number }>();
  for (const row of data ?? []) {
    if (row.correct === null) continue;
    const name = (row.question as { subject: { name: string } | null } | null)?.subject?.name ?? "Sem matéria";
    const entry = bySubject.get(name) ?? { right: 0, total: 0 };
    entry.total++;
    if (row.correct) entry.right++;
    bySubject.set(name, entry);
  }
  return [...bySubject]
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 20)
    .map(([name, s]) => `${name}: ${s.right}/${s.total} (${Math.round((s.right / s.total) * 100)}%)`);
}

export type ChatContext = { exam: MyExam; today: string; text: string };

export async function chatContext(userExamId: string, user: { id: string; timezone: string; displayName: string }): Promise<ChatContext | null> {
  const exam = await getMyExam(userExamId);
  if (!exam) return null;
  const today = todayIn(user.timezone);
  const [topics, schedule, preferences, materials, perf, errors] = await Promise.all([
    getTopics(exam.role.id),
    getSchedule(userExamId),
    getPreferences(userExamId),
    listMaterials({ userExamId }),
    performance(user.id),
    errorNotebook().catch(() => []),
  ]);

  const lines: string[] = [];
  lines.push(`Hoje: ${today} (${WEEKDAYS[weekdayOf(today)].toLowerCase()}). Pessoa: ${user.displayName}.`);
  lines.push(
    `Concurso: ${exam.exam.title}${exam.exam.organization ? ` — ${exam.exam.organization}` : ""}. Banca: ${exam.exam.banca ?? "não informada"}. Cargo: ${exam.role.name}.`,
  );
  if (exam.exam.examDate) {
    lines.push(`Prova em ${exam.exam.examDate} (faltam ${daysBetween(today, exam.exam.examDate)} dias).`);
  } else {
    lines.push("Data da prova: não informada.");
  }

  const rules = exam.role.rules;
  if (rules.blocks.length) {
    const summary = rulesSummary(rules);
    lines.push(
      `Regras da prova: ${rules.blocks.map((b) => `${b.name} (${b.questions} questões, peso ${b.weight}${b.penalty ? `, erro desconta ${b.penalty}` : ""})`).join("; ")}. Total ${summary.questions} questões${rules.minTotal !== null ? `, mínimo ${rules.minTotal}` : ""}${rules.durationMinutes ? `, ${formatDuration(rules.durationMinutes)}` : ""}${rules.discursive ? ", com discursiva" : ""}.`,
    );
  } else {
    lines.push("Regras da prova: não cadastradas.");
  }

  // Edital: matérias and topics, with how many materials each topic has.
  const byDiscipline = new Map<string, string[]>();
  for (const t of topics) {
    const list = byDiscipline.get(t.discipline) ?? [];
    list.push(`${cut(t.text, MAX_TOPIC)}${t.materials.length ? "" : " [sem material]"}`);
    byDiscipline.set(t.discipline, list);
  }
  let edital = "";
  for (const [discipline, list] of byDiscipline) {
    const part = `- ${discipline}: ${list.join("; ")}\n`;
    if (edital.length + part.length > MAX_TOPICS_CHARS) {
      edital += `- (… mais ${byDiscipline.size} matérias no total; conteúdo cortado)\n`;
      break;
    }
    edital += part;
  }
  lines.push(topics.length ? `Conteúdo programático (${topics.length} tópicos):\n${edital}` : "Conteúdo programático: ainda não cadastrado.");

  lines.push(
    materials.length
      ? `Materiais ligados a este concurso:\n${materials
          .slice(0, 40)
          .map((m) => `- "${m.title}" (id ${m.id}, ${m.kind}${m.reviewed ? "" : ", não revisado"})`)
          .join("\n")}`
      : "Materiais: nenhum ligado a este concurso.",
  );

  lines.push(
    `Preferências de estudo: dias ${preferences.weekdays.map((d) => WEEKDAYS[d].toLowerCase()).join(", ")}${preferences.daysOff.length ? `; folgas ${formatDaysOff(preferences.daysOff)}` : ""}${preferences.notes ? `; observações da pessoa: ${cut(preferences.notes, 1500)}` : ""}.`,
  );

  if (schedule) {
    const plan = toPlan(schedule.sessions);
    const p = progress(plan);
    const late = lateBlocks(plan, today);
    const sessions = schedule.sessions;
    const upcoming = sessions.filter((s) => s.date >= today).slice(0, 10);
    lines.push(
      `Cronograma: de ${sessions[0]?.date ?? "?"} a ${sessions.at(-1)?.date ?? "?"}, ${p.blocksDone}/${p.blocksTotal} blocos concluídos, ${late.length} blocos atrasados.`,
    );
    if (upcoming.length) {
      lines.push(
        `Próximos dias:\n${upcoming
          .map((s) => `- ${s.date} ${SESSION_KINDS[s.kind]}${s.title ? ` "${s.title}"` : ""}: ${s.blocks.map((b) => `${b.discipline} — ${b.title}${b.done ? " (feito)" : ""}`).join("; ") || "sem blocos"}`)
          .join("\n")}`,
      );
    }
  } else {
    lines.push("Cronograma: ainda não existe.");
  }

  lines.push(perf.length ? `Desempenho nas questões (acertos/respondidas):\n${perf.map((l) => `- ${l}`).join("\n")}` : "Desempenho: nenhuma questão respondida ainda.");
  const pending = errors.filter((e) => e.pending).length;
  lines.push(`Caderno de erros: ${pending} questões erradas ainda não refeitas.`);

  return { exam, today, text: lines.join("\n") };
}
