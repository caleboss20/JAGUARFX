/**
 * How wide the Notes list (the left pane) is. You drag its edge to resize it,
 * so the open note gets as much room as you want; drag it narrow enough and
 * the list folds away (like VS Code's side bar), and the note fills the page.
 * Pure, tested in list-width.test.ts; used by components/notes-page.tsx.
 */

export const LIST_WIDTH_DEFAULT = 260;
/** Narrower than this and note titles stop being readable. */
export const LIST_WIDTH_MIN = 200;
/** Wider than this and the note itself gets cramped on a laptop screen. */
export const LIST_WIDTH_MAX = 520;
/** Dragged this narrow, the list folds away instead of staying squeezed. */
export const LIST_FOLD_BELOW = 150;
/** One arrow-key press on the edge. */
export const LIST_WIDTH_STEP = 20;

/** A saved width read back (it could be anything): a usable width. */
export function readListWidth(saved: unknown): number {
  return typeof saved === "number" && Number.isFinite(saved)
    ? Math.min(LIST_WIDTH_MAX, Math.max(LIST_WIDTH_MIN, Math.round(saved)))
    : LIST_WIDTH_DEFAULT;
}

/** The list after dragging its edge `dx` pixels from `startWidth`. */
export function dragListWidth(startWidth: number, dx: number): { width: number; fold: boolean } {
  const wanted = startWidth + dx;
  if (wanted < LIST_FOLD_BELOW) return { width: startWidth, fold: true };
  return { width: readListWidth(wanted), fold: false };
}
