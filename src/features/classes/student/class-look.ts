/**
 * How a class looks to the student who is in it: its colour and the picture on
 * its banner. Classes start with different colours, so switching is plain to
 * see; the student can pick any other colour, and a picture of their own. Only
 * they see it. It is saved like their other data, so it follows them.
 *
 * Inside a class everything that is amber elsewhere (bg-brand, text-brand-ink)
 * takes its colour, because inColour() changes those tokens for that part of
 * the page. The page itself stays white.
 */
import type { CSSProperties } from "react";
import { parseStored } from "@/lib/stored";

const AMBER = "#ffa31a";
/**
 * Ready to pick, and what new classes start with, in this order. No red, and
 * teal rather than green, so nobody starts with a colour that means loss or profit.
 */
export const COLOURS = {
  [AMBER]: "Amber",
  "#7a5af0": "Violet",
  "#0e7c7b": "Teal",
  "#2c69dc": "Blue",
  "#ad4396": "Plum",
  "#8a5a3c": "Cocoa",
  "#454d5e": "Graphite",
} as const;
const FIRST_COLOURS = Object.keys(COLOURS);

/** Every class's chosen colour, saved as one value. */
export const COLOURS_KEY = "jaguar-class-colours";
/** The colours a student picked, by class: "#7a5af0". */
export type Picked = Record<string, string>;

/** "#rrggbb" and nothing else, because it goes into the page's styles. */
const isColour = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** Anything that isn't a colour is left out, so that class simply keeps its first one. */
export const readPicked = (saved: string): Picked =>
  Object.fromEntries(
    Object.entries(parseStored<Record<string, unknown>>(saved, {})).filter(
      (entry): entry is [string, string] => isColour(entry[1]),
    ),
  );

/** The one they picked, or one by its place in the list, so neighbours start out different. */
export const classColour = (picked: Picked, classId: string, place: number): string =>
  Object.hasOwn(picked, classId) ? picked[classId] : FIRST_COLOURS[place % FIRST_COLOURS.length];

// ------------------------------------------------------- text that can be read --

/** What WCAG asks for between text and what is behind it. */
const READABLE = 4.5;
const WHITE = "#ffffff";
const BLACK = "#111318";
/** A card in the dark theme, where coloured text sits. */
const DARK_CARD = "#1c1d20";

/** Red, green and blue, 0 to 255. */
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** How far apart two colours are in brightness: 1 is the same, 21 is black on white. */
export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [red, green, blue] = channels(hex).map((value) => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [lighter, darker] = [light(a), light(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

/** `share` of the way from one colour to another. */
const mix = (from: string, to: string, share: number) => {
  const end = channels(to);
  return `#${channels(from)
    .map((value, i) => Math.round(value + (end[i] - value) * share))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
};

const STEPS = 20;
/** How much colour a tag has (bg-brand/15). */
const TINT = 0.15;
/** The colour itself, moved towards black or white only as far as reading needs. */
function inkOf(colour: string, card: string, towards: string): string {
  // On the card itself, and on a tag, which is a light tint of the colour.
  const behind = [card, mix(card, colour, TINT)];
  for (let i = 0; i < STEPS; i++) {
    const ink = mix(colour, towards, i / STEPS);
    if (behind.every((b) => contrast(ink, b) >= READABLE)) return ink;
  }
  return towards;
}

/**
 * Spread on an element to give it and everything inside it this colour. The
 * student's colour is never changed; the text on it turns dark when it is light.
 * Amber keeps white text, as everywhere in Jaguar (the founder's choice).
 */
export function inColour(colour: string): { className: string; style: CSSProperties } {
  const onIt = colour === AMBER || contrast(colour, WHITE) >= READABLE ? WHITE : BLACK;
  return {
    className:
      "[--color-brand-ink:var(--class-ink)] dark:[--color-brand-ink:var(--class-ink-dark)]",
    style: {
      "--color-brand": colour,
      "--color-brand-foreground": onIt,
      "--class-ink": inkOf(colour, WHITE, BLACK),
      "--class-ink-dark": inkOf(colour, DARK_CARD, WHITE),
    } as CSSProperties,
  };
}
/** A broken rule is amber in words, in every class, so a warning always looks like one. */
export const WARNING = inColour(AMBER);

// ------------------------------------------------------------ the banner's picture --

/** Each class's picture has its own key: one picture is far bigger than all the colours together. */
export const pictureKey = (classId: string) => `jaguar-class-picture-${classId}`;
/** Saved when they want a plain banner. Nothing saved means Jaguar's own photo. */
export const NO_PICTURE = "none";
/** Jaguar's own picture, none, or one the student uploaded. */
export type BannerPicture = { kind: "jaguar" } | { kind: "none" } | { kind: "own"; src: string };

/** A shrunk photo is about 100 KB; far more than that didn't come from our own button. */
const MOST_CHARACTERS = 1_000_000;

/** Only a photo as our own button saves it, never an address: opening a page must not call another site. */
export function readPicture(saved: string): BannerPicture {
  if (saved === NO_PICTURE) return { kind: "none" };
  const isPhoto =
    saved.length <= MOST_CHARACTERS && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(saved);
  return isPhoto ? { kind: "own", src: saved } : { kind: "jaguar" };
}
