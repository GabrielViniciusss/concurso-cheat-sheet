import { z } from "zod";

// Simulado forms. Checkboxes arrive as "on" or missing; empty numbers as "".

const checkbox = z.preprocess((v) => v === "on" || v === "true", z.boolean());
const title = z.string().trim().max(200, "Use até 200 caracteres.").default("");
const format = z.enum(["multiple_choice", "true_false"], { error: "Escolha o formato." });
const questions = z.coerce
  .number({ error: "Informe o número de questões." })
  .int("Use um número inteiro.")
  .min(1, "Pelo menos 1 questão.")
  .max(500, "Até 500 questões.");
const penalty = z.coerce.number({ error: "Informe o desconto." }).min(0, "O desconto não pode ser negativo.").max(10, "Desconto até 10.");

/** Timer: off, or minutes between 1 and 1440. */
export const timerSchema = z
  .object({
    timer: checkbox,
    duration: z.string().trim().default(""),
  })
  .transform((v, ctx) => {
    if (!v.timer) return null;
    const minutes = Number(v.duration);
    if (!v.duration || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      ctx.addIssue({ code: "custom", message: "Informe o tempo em minutos (de 1 a 1440).", path: ["duration"] });
      return z.NEVER;
    }
    return minutes;
  });

export const bankMockSchema = z.object({
  title,
  size: z.enum(["full", "reduced"]).default("full"),
  questions: z.string().trim().default(""),
});

export const customBlockSchema = z.object({
  questions,
  format,
  penalty: checkbox,
});

export const sheetMockSchema = z.object({
  title,
  path: z.string().min(1, "Envie o PDF da prova."),
  questions,
  format,
  penalty,
  key: z.string().max(10_000, "Gabarito longo demais.").default(""),
});

export const priorMockSchema = z.object({
  userExamId: z.uuid({ error: "Escolha um dos seus concursos." }),
  priorExamId: z.uuid({ error: "Escolha a prova." }),
  mode: z.enum(["questions", "sheet"], { error: "Escolha como fazer a prova." }),
  penalty,
  questions: z.string().trim().default(""),
});

export const sheetKeySchema = z.object({
  key: z.string().trim().min(1, "Digite ou cole o gabarito.").max(10_000, "Gabarito longo demais."),
});
