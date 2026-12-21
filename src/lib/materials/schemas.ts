import { z } from "zod";
import { optionalUrl } from "@/lib/exams/schemas";

export const MAX_CONTENT = 500_000;

export const materialTitle = z.string().trim().min(1, "Dê um título ao material.").max(200, "Use até 200 caracteres.");
const content = z.string().max(MAX_CONTENT, "O texto passou de 500 mil caracteres. Divida em mais de um material.");

export const newMaterialSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("markdown"), title: materialTitle, content }),
  z.object({ kind: z.literal("note"), title: materialTitle, content: content.refine((value) => value.trim() !== "", "Escreva a anotação.") }),
  z.object({
    kind: z.literal("link"),
    title: materialTitle,
    url: optionalUrl.refine((value) => value !== null, "Informe o link."),
    content: content.optional(),
  }),
  z.object({
    kind: z.literal("pdf"),
    title: materialTitle,
    filePath: z.string().min(1, "Envie o PDF antes de salvar."),
    fileSize: z.coerce.number().int().min(0).optional(),
  }),
]);

export const editMaterialSchema = z.object({
  title: materialTitle,
  content: content.optional(),
  url: optionalUrl.optional(),
});
