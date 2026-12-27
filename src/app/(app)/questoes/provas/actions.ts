"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, keepValues, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { answerFor, downloadPdf, readAnswerKey, readBooklet, saveExtraction, sha256 } from "@/lib/questions/import";
import type { ClassifyState } from "@/lib/questions/conference";
import { escapeMarkdown } from "@/lib/questions/model";
import { expireExamProfile } from "@/lib/questions/profile-cache";
import { getPriorExam } from "@/lib/questions/queries";
import { classifySchema, editQuestionSchema, uploadExamSchema } from "@/lib/questions/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

const OWN_PDF = (userId: string) => new RegExp(`^${userId}/[0-9a-f-]{36}\\.pdf$`);

async function removeUploads(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => !!p);
  if (!list.length) return;
  const supabase = await createClient();
  await supabase.storage.from("provas").remove(list);
}

/**
 * Prova + gabarito sent from the browser to Storage: recognize a file already in the bank, extract the questions
 * by code, read the answer key, and save everything for the uploader to check.
 */
export async function uploadExam(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = keepValues(formData, ["banca", "year", "organization", "role", "officialUrl"]);
  const parsed = uploadExamSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;
  const ownPath = OWN_PDF(user.id);
  if (!ownPath.test(form.bookletPath) || (form.answerKeyPath && !ownPath.test(form.answerKeyPath))) {
    return { error: "Os arquivos não foram encontrados. Envie de novo.", values };
  }

  const booklet = await downloadPdf(form.bookletPath);
  if (!booklet) return { fieldErrors: { bookletPath: ["O PDF não foi encontrado. Envie o arquivo de novo."] }, values };
  const hash = sha256(booklet);
  const supabase = await createClient();

  // The same file twice is not processed again.
  const { data: existing } = await supabase.from("prior_exams").select("id").eq("booklet_sha256", hash).maybeSingle();
  if (existing) {
    await removeUploads([form.bookletPath, form.answerKeyPath]);
    redirect(`/questoes/provas/${existing.id}?aviso=prova-repetida`);
  }

  let extraction: Awaited<ReturnType<typeof readBooklet>>;
  try {
    extraction = await readBooklet(booklet);
  } catch {
    return { fieldErrors: { bookletPath: ["Não foi possível ler este PDF. Confira se é o caderno de prova."] }, values };
  }
  const { questions, scannedPages, format } = extraction.extraction;
  if (questions.length === 0) {
    const scanned = scannedPages.length > 0;
    return {
      fieldErrors: {
        bookletPath: [
          scanned
            ? "Este PDF é só imagem (digitalizado): ainda não lemos esse tipo de arquivo. Procure a versão com texto no site da banca."
            : "Não encontramos questões neste PDF. Confira se é o caderno de prova (não o gabarito).",
        ],
      },
      values,
    };
  }

  let key: Awaited<ReturnType<typeof readAnswerKey>> | null = null;
  if (form.answerKeyPath) {
    const bytes = await downloadPdf(form.answerKeyPath);
    if (!bytes) return { fieldErrors: { answerKeyPath: ["O gabarito não foi encontrado. Envie o arquivo de novo."] }, values };
    try {
      key = await readAnswerKey(bytes, { fileName: form.bookletName, firstPage: extraction.firstPage });
    } catch {
      return { fieldErrors: { answerKeyPath: ["Não foi possível ler este PDF de gabarito."] }, values };
    }
    if (!key.sections.length) {
      return { fieldErrors: { answerKeyPath: ["Não encontramos respostas neste PDF. Confira se é o gabarito oficial."] }, values };
    }
  }
  const section = key && key.chosen >= 0 ? key.sections[key.chosen] : undefined;

  const { data: banca, error: bancaError } = await supabase.rpc("ensure_banca", { banca_name: form.banca });
  if (bancaError || !banca) return { error: GENERIC_ERROR, values };

  const { data: exam, error } = await supabase
    .from("prior_exams")
    .insert({
      banca_id: banca,
      year: form.year,
      organization: form.organization,
      role: form.role,
      official_url: form.officialUrl || null,
      format,
      booklet_path: form.bookletPath,
      booklet_sha256: hash,
      booklet_name: form.bookletName || null,
      answer_key_path: form.answerKeyPath || null,
      answer_key_section: section?.title || null,
    })
    .select("id")
    .single();
  if (error) {
    // Someone else sent the same file and is still checking it.
    if (error.code === "23505") {
      await removeUploads([form.bookletPath, form.answerKeyPath]);
      return { error: "Esta prova já foi enviada por outra pessoa e está em conferência. Logo ela aparece no banco.", values };
    }
    return { error: GENERIC_ERROR, values };
  }

  try {
    await saveExtraction(exam.id, extraction.extraction, section);
  } catch {
    await supabase.from("prior_exams").delete().eq("id", exam.id);
    return { error: GENERIC_ERROR, values };
  }
  revalidatePath("/questoes/provas");
  redirect(`/questoes/provas/${exam.id}?aviso=prova-extraida`);
}

async function editableExam(examId: string) {
  if (!isUuid(examId)) return null;
  const exam = await getPriorExam(examId);
  return exam?.canEdit ? exam : null;
}

/** Applies another section of the answer key (another cargo or "tipo") to the exam's questions. */
export async function chooseAnswerKeySection(examId: string, formData: FormData) {
  await requireUser();
  const exam = await editableExam(examId);
  const index = Number(formData.get("section"));
  if (!exam?.answerKeyPath || !Number.isInteger(index)) return;
  const bytes = await downloadPdf(exam.answerKeyPath);
  if (!bytes) return;
  const key = await readAnswerKey(bytes, { fileName: exam.bookletName ?? "", firstPage: "" });
  const section = key.sections[index];
  if (!section) return;
  const supabase = await createClient();
  const { data: questions } = await supabase.from("questions").select("id, number, flags").eq("prior_exam_id", examId);
  for (const q of questions ?? []) {
    const { answer, status, missing } = answerFor(section, q.number ?? 0);
    const flags = (q.flags ?? []).filter((f) => f !== "answer");
    if (missing) flags.push("answer");
    await supabase
      .from("questions")
      .update({ answer: exam.format === "true_false" && answer && !["C", "E"].includes(answer) ? null : answer, status, flags })
      .eq("id", q.id);
  }
  await supabase.from("prior_exams").update({ answer_key_section: section.title }).eq("id", examId);
  revalidatePath(`/questoes/provas/${examId}`);
}

/** The answer key sections, to choose from (read again from the PDF). */
export async function answerKeySections(examId: string) {
  await requireUser();
  const exam = await editableExam(examId);
  if (!exam?.answerKeyPath) return [];
  const bytes = await downloadPdf(exam.answerKeyPath);
  if (!bytes) return [];
  const key = await readAnswerKey(bytes, { fileName: exam.bookletName ?? "", firstPage: "" });
  return key.sections.map((s) => ({ title: s.title, count: Object.keys(s.answers).length }));
}

export async function saveQuestion(questionId: string, examId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const exam = isUuid(questionId) ? await editableExam(examId) : null;
  if (!exam) return { error: "Esta prova não pode mais ser editada." };
  const parsed = editQuestionSchema.safeParse({
    statement: formData.get("statement"),
    options: formData.getAll("option"),
    answer: formData.get("answer") ?? "",
    status: formData.get("status"),
    statusNote: formData.get("statusNote") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  const form = parsed.data;
  const supabase = await createClient();
  const { data: current } = await supabase.from("questions").select("format, flags").eq("id", questionId).single();
  if (!current) return { error: "Questão não encontrada." };
  if (current.format === "true_false" && form.answer && !["C", "E"].includes(form.answer)) {
    return { fieldErrors: { answer: ["Use Certo ou Errado."] } };
  }
  const options = current.format === "multiple_choice"
    ? form.options.map((text, i) => ({ letter: "ABCDE"[i], text: escapeMarkdown(text) })).filter((o) => o.text)
    : [];
  const { error } = await supabase
    .from("questions")
    .update({
      statement: escapeMarkdown(form.statement),
      options: options as unknown as NonNullable<Json>,
      answer: form.answer || null,
      status: form.status,
      status_note: form.statusNote || null,
      // Edited by a person: the extraction's doubts are settled, except a missing answer.
      flags: form.answer || form.status === "annulled" ? [] : ["answer"],
    })
    .eq("id", questionId);
  if (error) return { error: GENERIC_ERROR };
  expireExamProfile(exam);
  revalidatePath(`/questoes/provas/${examId}`);
  return { success: "Questão salva." };
}

/** "Está certa": clears the extraction's doubts (and keeps the figure flag as information). */
export async function markChecked(questionId: string, examId: string) {
  await requireUser();
  if (!isUuid(questionId) || !(await editableExam(examId))) return;
  const supabase = await createClient();
  const { data } = await supabase.from("questions").select("flags").eq("id", questionId).single();
  const flags = (data?.flags ?? []).filter((f) => f === "answer");
  await supabase.from("questions").update({ flags }).eq("id", questionId);
  revalidatePath(`/questoes/provas/${examId}`);
}

/**
 * Bulk classification (owner's request for stage 4): matéria, assunto and difficulty for many questions at once.
 * Empty matéria keeps the current one; difficulty "keep" leaves it alone and "" clears it.
 */
export async function classifyQuestions(examId: string | null, _prev: ClassifyState, formData: FormData): Promise<ClassifyState> {
  const user = await requireUser();
  const parsed = classifySchema.safeParse({
    ids: formData.getAll("ids"),
    subject: formData.get("subject") ?? "",
    topic: formData.get("topic") ?? "",
    difficulty: formData.get("difficulty") ?? "keep",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? GENERIC_ERROR };
  const form = parsed.data;
  const exam = examId ? await editableExam(examId) : null;
  if (examId && !exam) return { error: "Esta prova não pode mais ser editada." };
  if (!form.subject && form.topic) return { error: "Para definir o assunto, informe também a matéria." };
  if (!form.subject && form.difficulty === "keep") return { error: "Escolha a matéria ou a dificuldade." };

  const supabase = await createClient();
  const patch: { subject_id?: string; subject_topic_id?: string | null; difficulty?: number | null } = {};
  if (form.subject) {
    const { data: subject } = await supabase.rpc("ensure_subject", { subject_name: form.subject });
    if (!subject) return { error: GENERIC_ERROR };
    patch.subject_id = subject;
    patch.subject_topic_id = null;
    if (form.topic) {
      const { data: topic } = await supabase.rpc("ensure_subject_topic", { target_subject: subject, topic_name: form.topic });
      patch.subject_topic_id = topic ?? null;
    }
  }
  if (form.difficulty !== "keep") patch.difficulty = form.difficulty ? Number(form.difficulty) : null;

  let query = supabase.from("questions").update(patch).in("id", form.ids);
  query = examId ? query.eq("prior_exam_id", examId) : query.eq("owner_id", user.id);
  const { data, error } = await query.select("id, difficulty, subject:subjects ( name ), topic:subject_topics ( name )");
  if (error) return { error: GENERIC_ERROR };
  expireExamProfile(exam);
  const n = data?.length ?? 0;
  const success = n === 1 ? "1 questão classificada." : `${n} questões classificadas.`;
  if (!examId) {
    revalidatePath("/questoes");
    return { success };
  }
  // The conference updates its list in place with these rows: rendering 70 questions again took seconds.
  const classified = (data ?? []).map((q) => ({ id: q.id, subject: q.subject?.name ?? null, topic: q.topic?.name ?? null, difficulty: q.difficulty }));
  return { success, classified };
}

export async function publishExam(examId: string) {
  await requireUser();
  const exam = await editableExam(examId);
  if (!exam || exam.status !== "review") return;
  const supabase = await createClient();
  await supabase.from("prior_exams").update({ status: "published" }).eq("id", examId);
  expireExamProfile({ ...exam, status: "published" });
  revalidatePath("/questoes", "layout");
  redirect(`/questoes/provas/${examId}?aviso=prova-publicada`);
}

export async function discardExam(examId: string) {
  await requireUser();
  const exam = await editableExam(examId);
  if (!exam || exam.status !== "review") return;
  const supabase = await createClient();
  const { error } = await supabase.from("prior_exams").delete().eq("id", examId);
  if (!error) await removeUploads([exam.bookletPath, exam.answerKeyPath]);
  revalidatePath("/questoes/provas");
  redirect("/questoes/provas?aviso=prova-descartada");
}

/** Base text edited during the check. */
export async function saveContext(contextId: string, examId: string, formData: FormData) {
  await requireUser();
  const exam = isUuid(contextId) ? await editableExam(examId) : null;
  if (!exam) return;
  const text = String(formData.get("text") ?? "").trim();
  if (!text) return;
  const supabase = await createClient();
  await supabase.from("question_contexts").update({ text: escapeMarkdown(text).slice(0, 30000) }).eq("id", contextId);
  expireExamProfile(exam);
  revalidatePath(`/questoes/provas/${examId}`);
}

