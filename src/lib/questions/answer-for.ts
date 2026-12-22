import type { AnswerKeySection } from "./extract/answer-key";

/** Answer and status of a question number in the chosen answer-key section. */
export function answerFor(section: AnswerKeySection | undefined, number: number) {
  if (!section || !(number in section.answers)) return { answer: null, status: "valid" as const, missing: true };
  const value = section.answers[number];
  return value === null
    ? { answer: null, status: "annulled" as const, missing: false }
    : { answer: value, status: "valid" as const, missing: false };
}
