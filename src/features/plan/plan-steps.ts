/**
 * A picture for each step of a plan ("Find it"): step 3 "break of structure"
 * can carry a chart picture of exactly that. Pictures sit in
 * `Plan.stepPictures`, at the same position as their step in `Plan.steps`
 * ("" = no picture), so every change to the steps goes through these pure
 * helpers, which keep both lists in line. Tested in plan-steps.test.ts.
 */

/** Only pictures Jaguar made itself: small JPEG, PNG or WebP data URLs (never a web address or an SVG). */
const SAFE_PICTURE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export const isSafePicture = (v: unknown): v is string =>
  typeof v === "string" && SAFE_PICTURE.test(v);

/** Saved pictures made safe and as long as the steps (anything odd becomes "no picture"). */
export function cleanStepPictures(pictures: unknown, stepCount: number): string[] {
  const list = Array.isArray(pictures) ? pictures : [];
  return Array.from({ length: stepCount }, (_, i) => (isSafePicture(list[i]) ? list[i] : ""));
}

export type Steps = { steps: string[]; stepPictures: string[] };

const aligned = (s: Steps) => cleanStepPictures(s.stepPictures, s.steps.length);

/** A new empty step at `at` (Enter in the list). */
export function insertStep(s: Steps, at: number): Steps {
  const pics = aligned(s);
  return {
    steps: [...s.steps.slice(0, at), "", ...s.steps.slice(at)],
    stepPictures: [...pics.slice(0, at), "", ...pics.slice(at)],
  };
}

/** Remove step `i` and its picture. */
export function removeStep(s: Steps, i: number): Steps {
  return {
    steps: s.steps.filter((_, j) => j !== i),
    stepPictures: aligned(s).filter((_, j) => j !== i),
  };
}

/** Change step `i`'s words; its picture stays. */
export function renameStep(s: Steps, i: number, text: string): Steps {
  return { steps: s.steps.map((x, j) => (j === i ? text : x)), stepPictures: aligned(s) };
}

/** Set or clear ("") step `i`'s picture. Unsafe pictures are refused (nothing changes). */
export function setStepPicture(s: Steps, i: number, picture: string): Steps {
  if (picture && !isSafePicture(picture)) return { steps: s.steps, stepPictures: aligned(s) };
  return { steps: s.steps, stepPictures: aligned(s).map((p, j) => (j === i ? picture : p)) };
}
