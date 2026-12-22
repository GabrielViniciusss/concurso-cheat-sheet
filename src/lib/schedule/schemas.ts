import { z } from "zod";
import { daysBetween, isIsoDate } from "@/lib/dates";
import { parseSectionList } from "@/lib/materials/sections";
import { MAX_BLOCKS_PER_DAY, MAX_SCHEDULE_DAYS } from "./model";

const date = z.string().trim().refine(isIsoDate, "Informe uma data válida.");

const weekdays = z
  .array(z.coerce.number().int().min(0).max(6))
  .min(1, "Escolha pelo menos um dia da semana para estudar.")
  .transform((days) => [...new Set(days)].sort());

export const preferencesFormSchema = z.object({
  weekdays,
  daysOff: z.string().max(4000, "Lista longa demais.").default(""),
  notes: z.string().trim().max(2000, "Use até 2000 caracteres.").default(""),
});

export const newScheduleSchema = preferencesFormSchema
  .extend({
    start: date,
    end: date,
    fill: z.enum(["empty", "edital", "ai"]),
    weeklyMock: z
      .string()
      .optional()
      .transform((value) => value === "on"),
    blocksPerDay: z.coerce.number().int().min(1).max(MAX_BLOCKS_PER_DAY),
    reviewDays: z.coerce.number().int().min(0, "Use 0 ou mais.").max(60, "Use até 60 dias."),
  })
  .superRefine((form, ctx) => {
    if (!isIsoDate(form.start) || !isIsoDate(form.end)) return;
    const length = daysBetween(form.start, form.end) + 1;
    if (length < 1) ctx.addIssue({ code: "custom", path: ["end"], message: "O fim precisa ser depois do início." });
    if (length > MAX_SCHEDULE_DAYS) ctx.addIssue({ code: "custom", path: ["end"], message: "O cronograma pode ter até um ano." });
  });

export const sessionFormSchema = z.object({
  title: z.string().trim().max(120, "Use até 120 caracteres."),
  kind: z.enum(["study", "mock", "review", "rest"]),
});

export const newSessionSchema = sessionFormSchema.extend({ date });

const readingSchema = z.object({
  materialId: z.uuid("Escolha um material."),
  sections: z
    .string()
    .trim()
    .max(200)
    .refine((value) => parseSectionList(value) !== null, "Seções no formato 1, 3-5."),
  note: z.string().trim().max(500, "Observação com até 500 caracteres."),
});

export const blockFormSchema = z.object({
  discipline: z.string().trim().min(1, "Informe a matéria.").max(120, "Use até 120 caracteres."),
  title: z.string().trim().min(1, "Dê um título ao bloco.").max(200, "Use até 200 caracteres."),
  focus: z.string().trim().max(1000, "Use até 1000 caracteres."),
  readings: z
    .string()
    .transform((value, ctx) => {
      try {
        return JSON.parse(value || "[]") as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Leituras inválidas." });
        return z.NEVER;
      }
    })
    .pipe(z.array(readingSchema).max(10, "Até 10 leituras por bloco.")),
  topicIds: z.array(z.uuid()).max(50),
});

export type BlockForm = z.infer<typeof blockFormSchema>;
