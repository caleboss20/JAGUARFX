/**
 * The mentor's checklist: questions a student answers before each trade, so
 * the mentor sees how they were thinking, not only how it ended.
 */
import { asValues } from "@/lib/stored";
import { cleanText, hasLink } from "./class-text";

/** Few and short, because they are answered before every trade. */
export const QUESTION_LIMITS = { questions: 6, letters: { min: 5, max: 120 } } as const;

/** One click adds one; the mentor can change the words. */
export const SUGGESTED_QUESTIONS = [
  "Why this trade, and why now?",
  "Where is your stop, and why there?",
  "What would prove you wrong?",
  "How do you feel right now?",
];

/** As they will be saved: empty boxes and repeats dropped. */
export const questionsOf = (typed: string[]): string[] => [
  ...new Set(typed.map(cleanText).filter(Boolean)),
];

/** What is wrong with the list, in words, or undefined. */
export function questionProblem(questions: string[]): string | undefined {
  const { min, max } = QUESTION_LIMITS.letters;
  if (questions.length > QUESTION_LIMITS.questions)
    return `Use ${QUESTION_LIMITS.questions} questions at most.`;
  if (questions.some((q) => q.length < min || q.length > max))
    return "Use 5 to 120 letters for each question.";
  if (questions.some(hasLink)) return "Leave web addresses out of the questions.";
  return undefined;
}

/** Saved questions; anything that isn't text is left out. */
export const readQuestions = (v: unknown): string[] =>
  asValues(v)
    .filter((q): q is string => typeof q === "string")
    .slice(0, QUESTION_LIMITS.questions);
