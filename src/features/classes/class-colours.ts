/**
 * A colour for each class a student is in, so switching class is plain to see.
 * Each name is a small theme in globals.css: inside it everything amber (the
 * banner, the marks, the tags) takes that colour. The page itself stays white.
 *
 * Classes start with different colours, and the student can pick another for
 * any of them. The choice is saved like their other data, so it follows them.
 *
 * No red, and teal rather than green: those two mean loss and profit in Jaguar.
 */
import { parseStored } from "@/lib/stored";

/** Each with the name the student sees. */
export const COLOUR_NAMES = {
  "class-amber": "Amber",
  "class-violet": "Violet",
  "class-teal": "Teal",
  "class-blue": "Blue",
  "class-plum": "Plum",
  "class-cocoa": "Cocoa",
  "class-graphite": "Graphite",
} as const;
export type ClassColour = keyof typeof COLOUR_NAMES;
export const CLASS_COLOURS = Object.keys(COLOUR_NAMES) as ClassColour[];

/** A broken rule is amber in every class, so its meaning never changes with the colour. */
export const WARNING_COLOUR: ClassColour = "class-amber";

export const COLOURS_KEY = "jaguar-class-colours";
/** The colours a student picked, by class. */
export type Picked = Record<string, ClassColour>;

const isColour = (v: unknown): v is ClassColour => CLASS_COLOURS.includes(v as ClassColour);

/** Damaged or unknown colours are left out, so that class simply keeps its first colour. */
export const readPicked = (saved: string): Picked =>
  Object.fromEntries(
    Object.entries(parseStored<Record<string, unknown>>(saved, {})).filter(
      (entry): entry is [string, ClassColour] => isColour(entry[1]),
    ),
  );

/** The one they picked, or one by its place in the list, so neighbours start out different. */
export const classColour = (picked: Picked, classId: string, place: number): ClassColour =>
  Object.hasOwn(picked, classId) ? picked[classId] : CLASS_COLOURS[place % CLASS_COLOURS.length];
