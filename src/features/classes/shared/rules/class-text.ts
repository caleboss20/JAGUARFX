/**
 * What people type into the class forms, made safe and readable.
 *
 * A class's name and description are shown to students who don't know the
 * mentor yet, so they are treated as untrusted: React already stops them
 * running as code; this stops the tricks that only need text. When classes are
 * on the server, the database must repeat these checks: a browser check can be
 * skipped by anyone.
 */

/**
 * Characters that show nothing but change how text reads: control codes,
 * "write right to left from here" marks (they can make a name look like
 * another) and invisible spaces. The two joiners U+200C and U+200D stay,
 * because Persian, Hindi and emoji need them.
 */
const HIDDEN = /[\p{Cc}\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/gu;

/** One line of plain text: hidden characters gone, spaces tidied. */
export const cleanText = (text: string) =>
  text.normalize("NFC").replace(/\s/gu, " ").replace(HIDDEN, "").replace(/ +/g, " ").trim();

/** A web address, with or without https: the usual way to send a newcomer somewhere harmful. */
const LINK =
  /:\/\/|\bwww\.|\b[\w-]+\.(com|net|org|io|me|gg|ly|app|co|xyz|info|link|site|online)\b/i;
/**
 * Does the text hold a web address? Students read it before they know the mentor, so none are
 * allowed.
 */
export const hasLink = (text: string) => LINK.test(text);

/**
 * A typed number as people write it in different countries: "2,500", "2 500",
 * "0,5". Empty or unclear text is NaN, so the form asks again and never guesses.
 */
export function typedNumber(text: string): number {
  const t = text.replace(/\s/gu, "");
  if (!t) return NaN;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replaceAll(",", ""));
  if (/^\d+,\d{1,2}$/.test(t)) return Number(t.replace(",", "."));
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}
