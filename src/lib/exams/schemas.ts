import { z } from "zod";

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === "" ? null : value));

const optionalDate = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value), "Data inválida.")
  .transform((value) => (value === "" ? null : value));

export const optionalUrl = z
  .string()
  .trim()
  .max(2000, "Link longo demais.")
  .refine((value) => value === "" || /^https?:\/\/\S+$/i.test(value), "Use um link completo, começando com https://.")
  .transform((value) => (value === "" ? null : value));

export const examFormSchema = z.object({
  title: z.string().trim().min(1, "Dê um nome ao concurso.").max(120, "Use até 120 caracteres."),
  organization: optionalText(160, "Use até 160 caracteres."),
  banca: optionalText(80, "Use até 80 caracteres."),
  officialUrl: optionalUrl,
  registrationEnd: optionalDate,
  examDate: optionalDate,
  roleName: z.string().trim().min(1, "Informe o cargo.").max(160, "Use até 160 caracteres."),
  vacancies: optionalText(120, "Use até 120 caracteres."),
  salary: optionalText(120, "Use até 120 caracteres."),
  editalPath: optionalText(200, "Arquivo inválido."),
});

export type ExamForm = z.infer<typeof examFormSchema>;

export const EXAM_FIELDS = [
  "title",
  "organization",
  "banca",
  "officialUrl",
  "registrationEnd",
  "examDate",
  "roleName",
  "vacancies",
  "salary",
] as const;
