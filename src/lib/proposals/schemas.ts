import { z } from "zod";
import { MAX_BLOCKS_PER_DAY } from "@/lib/schedule/model";

// What an AI proposal may carry, per kind. Validated when the proposal is created and again when it is
// accepted (the stored payload is not trusted).

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");

export const scheduleDaysPayload = z.object({
  note: z.string().max(2000).default(""),
  days: z
    .array(
      z.object({
        date: isoDate,
        title: z.string().max(200).default(""),
        kind: z.enum(["study", "mock", "review", "rest"]),
        blocks: z
          .array(
            z.object({
              discipline: z.string().trim().min(1).max(120),
              title: z.string().trim().min(1).max(200),
              focus: z.string().max(1000).default(""),
              readings: z
                .array(z.object({ materialId: z.uuid(), sections: z.array(z.number().int().min(1).max(999)).max(50).default([]), note: z.string().max(500).default("") }))
                .max(5)
                .default([]),
              topics: z.array(z.string().max(2000)).max(20).default([]),
            }),
          )
          .max(MAX_BLOCKS_PER_DAY),
      }),
    )
    .min(1)
    .max(366),
});

export const materialNewPayload = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().min(1).max(200_000),
  topics: z.array(z.string().max(2000)).max(50).default([]),
  // Made from this material (notes or PDF turned into a text): kept as the adapted copy's origin.
  sourceMaterialId: z.uuid().nullable().default(null),
});

export const materialGlobalPayload = z.object({
  globalId: z.uuid(),
  title: z.string().max(200),
  topicIds: z.array(z.uuid()).max(50).default([]),
  reused: z.boolean().default(false),
});

export const materialAppendPayload = z.object({
  materialId: z.uuid(),
  materialTitle: z.string().max(200),
  afterSection: z.number().int().min(1).nullable(),
  text: z.string().min(1).max(50_000),
});

export const questionListPayload = z.object({
  name: z.string().trim().min(1).max(120),
  questionIds: z.array(z.uuid()).min(1).max(200),
  description: z.string().max(500).default(""),
});

export const mockExamPayload = z.object({
  title: z.string().trim().min(1).max(200),
  /** null = the full exam by the edital's rules. */
  questions: z.number().int().min(1).max(500).nullable().default(null),
  /** undefined = the edital's time (proportional); null = no timer. */
  durationMinutes: z.number().int().min(1).max(1440).nullable().optional(),
});

export const PROPOSAL_KINDS = {
  schedule_days: { label: "Cronograma", payload: scheduleDaysPayload },
  material_new: { label: "Material novo", payload: materialNewPayload },
  material_global: { label: "Material da biblioteca comum", payload: materialGlobalPayload },
  material_append: { label: "Acréscimo a um material", payload: materialAppendPayload },
  question_list: { label: "Lista de questões", payload: questionListPayload },
  mock_exam: { label: "Simulado", payload: mockExamPayload },
} as const;

export type ProposalKind = keyof typeof PROPOSAL_KINDS;
export type ScheduleDaysPayload = z.infer<typeof scheduleDaysPayload>;
export type MaterialNewPayload = z.infer<typeof materialNewPayload>;
export type MaterialAppendPayload = z.infer<typeof materialAppendPayload>;
export type MaterialGlobalPayload = z.infer<typeof materialGlobalPayload>;
export type QuestionListPayload = z.infer<typeof questionListPayload>;
export type MockExamPayload = z.infer<typeof mockExamPayload>;

export function isProposalKind(kind: string): kind is ProposalKind {
  return kind in PROPOSAL_KINDS;
}

export type ProposalView = {
  id: string;
  kind: ProposalKind;
  title: string;
  summary: string;
  status: "pending" | "accepted" | "rejected";
  payload: unknown;
  result: { href?: string; message?: string } | null;
  createdAt: string;
};
