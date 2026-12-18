/**
 * A colour for each class a student is in, so switching class is plain to see.
 * Each name is a small theme in globals.css: inside it everything amber (the
 * banner, the marks, the tags) and the background wash take that colour.
 *
 * No red, and teal rather than green: those two mean loss and profit in Jaguar.
 */
export const CLASS_COLOURS = [
  "class-amber",
  "class-violet",
  "class-teal",
  "class-blue",
  "class-plum",
] as const;
export type ClassColour = (typeof CLASS_COLOURS)[number];

/** A broken rule is amber in every class, so its meaning never changes with the colour. */
export const WARNING_COLOUR: ClassColour = "class-amber";

/** By their place in the list, so neighbours always differ; the colours start again after the last. */
export const classColour = (place: number): ClassColour =>
  CLASS_COLOURS[place % CLASS_COLOURS.length];
