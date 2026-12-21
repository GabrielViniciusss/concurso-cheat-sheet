import { z } from "zod";

// Shape of exam_roles.rules. Read by the simulado score (stage 6), so keep the
// meaning of each field stable: penalty is how much of one question's weight a
// wrong answer takes away (Cebraspe: 1, "um errado anula um certo"; most others: 0).

const optionalNumber = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" || value === undefined ? null : value), schema.nullable());

export const ANSWER_FORMATS = {
  multiple_choice: "Múltipla escolha",
  true_false: "Certo ou errado",
} as const;

export const ruleBlockSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome ao bloco.").max(80, "Use até 80 caracteres."),
  questions: z.coerce.number().int("Use um número inteiro.").min(1, "Pelo menos 1 questão.").max(500, "Até 500 questões."),
  weight: z.coerce.number().min(0, "O peso não pode ser negativo.").max(100, "Peso até 100."),
  format: z.enum(["multiple_choice", "true_false"]),
  penalty: z.coerce.number().min(0, "O desconto não pode ser negativo.").max(10, "Desconto até 10."),
  minScore: optionalNumber(z.coerce.number().min(0, "O mínimo não pode ser negativo.")),
});

export const discursiveSchema = z.object({
  lines: optionalNumber(z.coerce.number().int().min(1, "Pelo menos 1 linha.").max(200, "Até 200 linhas.")),
  maxScore: optionalNumber(z.coerce.number().min(0).max(1000)),
  minScore: optionalNumber(z.coerce.number().min(0).max(1000)),
});

export const examRulesSchema = z.object({
  blocks: z.array(ruleBlockSchema).max(30, "Até 30 blocos.").default([]),
  minTotal: optionalNumber(z.coerce.number().min(0, "O mínimo não pode ser negativo.")).default(null),
  durationMinutes: optionalNumber(
    z.coerce.number().int("Use minutos inteiros.").min(1, "Pelo menos 1 minuto.").max(1440, "Até 24 horas."),
  ).default(null),
  discursive: discursiveSchema.nullable().default(null),
  notes: z.string().trim().max(2000, "Use até 2000 caracteres.").default(""),
});

export type RuleBlock = z.infer<typeof ruleBlockSchema>;
export type ExamRules = z.infer<typeof examRulesSchema>;

export const EMPTY_RULES: ExamRules = { blocks: [], minTotal: null, durationMinutes: null, discursive: null, notes: "" };

// Rules stored before a schema change (or hand-edited) never break a page.
export function readRules(value: unknown): ExamRules {
  const parsed = examRulesSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : EMPTY_RULES;
}

export function rulesSummary(rules: ExamRules) {
  const questions = rules.blocks.reduce((sum, block) => sum + block.questions, 0);
  const maxScore = rules.blocks.reduce((sum, block) => sum + block.questions * block.weight, 0);
  const formats = new Set(rules.blocks.map((block) => block.format));
  const hasPenalty = rules.blocks.some((block) => block.penalty > 0);
  return { questions, maxScore, formats: [...formats], hasPenalty };
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
