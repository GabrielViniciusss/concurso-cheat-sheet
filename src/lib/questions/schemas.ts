import { z } from "zod";

const text = (max: number, message: string) => z.string().trim().min(1, message).max(max, `Use até ${max} caracteres.`);
const optionalUrl = z
  .string()
  .trim()
  .max(500, "Link longo demais.")
  .refine((v) => v === "" || /^https?:\/\//i.test(v), "Use um link que comece com http:// ou https://.")
  .default("");

export const uploadExamSchema = z.object({
  banca: text(80, "Informe a banca."),
  year: z.coerce.number({ error: "Informe o ano." }).int("Informe o ano.").min(1980, "Ano fora do intervalo.").max(2100, "Ano fora do intervalo."),
  organization: text(160, "Informe o órgão."),
  role: text(200, "Informe o cargo."),
  officialUrl: optionalUrl,
  bookletPath: z.string().min(1, "Envie o PDF do caderno de prova."),
  bookletName: z.string().max(200).default(""),
  answerKeyPath: z.string().default(""),
  answerKeyName: z.string().max(200).default(""),
});

const letter = z.enum(["A", "B", "C", "D", "E"]);

export const editQuestionSchema = z.object({
  statement: text(20000, "Escreva o enunciado."),
  options: z.array(z.string().trim().max(5000, "Alternativa longa demais.")).max(5),
  answer: z.union([letter, z.literal("")]).default(""),
  status: z.enum(["valid", "annulled", "outdated"]),
  statusNote: z.string().trim().max(500, "Use até 500 caracteres.").default(""),
});

export const classifySchema = z.object({
  ids: z.array(z.uuid()).min(1, "Selecione pelo menos uma questão.").max(500),
  subject: z.string().trim().max(160, "Nome longo demais.").default(""),
  topic: z.string().trim().max(300, "Nome longo demais.").default(""),
  difficulty: z.enum(["", "keep", "1", "2", "3"]).default("keep"),
});

export const manualQuestionSchema = z
  .object({
    format: z.enum(["multiple_choice", "true_false"]),
    statement: text(20000, "Escreva o enunciado."),
    options: z.array(z.string().trim().max(5000, "Alternativa longa demais.")).max(5).default([]),
    answer: letter,
    subject: z.string().trim().max(160, "Nome longo demais.").default(""),
    topic: z.string().trim().max(300, "Nome longo demais.").default(""),
    difficulty: z.enum(["", "1", "2", "3"]).default(""),
    explanation: z.string().trim().max(20000, "Explicação longa demais.").default(""),
  })
  .superRefine((form, ctx) => {
    if (form.format === "true_false") {
      if (!["C", "E"].includes(form.answer)) ctx.addIssue({ code: "custom", path: ["answer"], message: "Escolha Certo ou Errado." });
      return;
    }
    const filled = form.options.filter(Boolean).length;
    if (filled < 2) ctx.addIssue({ code: "custom", path: ["options"], message: "Escreva pelo menos duas alternativas." });
    const index = "ABCDE".indexOf(form.answer);
    if (!form.options[index]) ctx.addIssue({ code: "custom", path: ["answer"], message: "O gabarito precisa ser uma alternativa preenchida." });
  });

export const listNameSchema = z.object({ name: text(120, "Dê um nome à lista.") });
export const reportSchema = z.object({ reason: z.string().trim().min(3, "Conte o que está errado.").max(1000, "Use até 1000 caracteres.") });
