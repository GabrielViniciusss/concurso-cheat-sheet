import { z } from "zod";
import { MAX_BODY, MAX_REASON, MAX_TITLE, MIN_REASON, MIN_TITLE } from "./model";

export const bodySchema = z
  .string()
  .trim()
  .min(1, { error: "Escreva alguma coisa antes de publicar." })
  .max(MAX_BODY, { error: `Use no máximo ${MAX_BODY.toLocaleString("pt-BR")} caracteres.` });

export const titleSchema = z
  .string()
  .trim()
  .min(MIN_TITLE, { error: `O título precisa ter pelo menos ${MIN_TITLE} caracteres.` })
  .max(MAX_TITLE, { error: `Use no máximo ${MAX_TITLE} caracteres no título.` });

export const postSchema = z.object({ body: bodySchema });

export const topicSchema = z.object({
  title: titleSchema,
  roleId: z.union([z.uuid(), z.literal("")]),
  body: bodySchema,
});

export const editSchema = z.object({ title: titleSchema.optional(), body: bodySchema });

export const reasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(MIN_REASON, { error: "Conte em poucas palavras o que há de errado." })
    .max(MAX_REASON, { error: `Use no máximo ${MAX_REASON} caracteres.` }),
});

export const blockSchema = z.object({
  reason: z.string().trim().max(MAX_REASON, { error: `Use no máximo ${MAX_REASON} caracteres.` }),
});
