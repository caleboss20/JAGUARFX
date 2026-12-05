/**
 * How the win card talks to you, chosen in Settings (never guessed):
 *   greeting  "Bro", "Sis", "Boss", "Champ", your name, or none
 *   tone      calm (facts only), mentor (measured), friend (warm),
 *             buddy (hype, like a friend you trade with, plus quotes)
 *   quotes    your own favourite quotes, mixed in with Jaguar's
 */
export const WIN_GREETING_PREF = "jaguar-win-greeting";
export const WIN_NAME_PREF = "jaguar-win-name";
export const WIN_TONE_PREF = "jaguar-win-tone";
export const WIN_QUOTES_PREF = "jaguar-win-quotes";

export type Greeting = "unset" | "plain" | "bro" | "sis" | "boss" | "champ" | "name";
export type Tone = "calm" | "mentor" | "friend" | "buddy";

export const GREETINGS: { value: Exclude<Greeting, "unset">; label: string }[] = [
  { value: "plain", label: "No name" },
  { value: "bro", label: "Bro" },
  { value: "sis", label: "Sis" },
  { value: "boss", label: "Boss" },
  { value: "champ", label: "Champ" },
  { value: "name", label: "My name" },
];

export const TONES: { value: Tone; label: string; example: string }[] = [
  { value: "calm", label: "Calm", example: "You cashed out. Your take profit closed it." },
  {
    value: "mentor",
    label: "Mentor",
    example: "Well played. You waited for your price. Keep doing exactly that.",
  },
  { value: "friend", label: "Friend", example: "Nice one! Patience paid you today." },
  {
    value: "buddy",
    label: "Buddy",
    example: "Bro, you cashed out big time! Keep pushing, you're becoming dangerous.",
  },
];

/** "Bro", "Sis", your name... or undefined for no name. */
export function callName(g: Greeting, name: string): string | undefined {
  if (g === "bro") return "Bro";
  if (g === "sis") return "Sis";
  if (g === "boss") return "Boss";
  if (g === "champ") return "Champ";
  if (g === "name" && name.trim()) return name.trim();
  return undefined;
}

/** The heading above the amount. */
export function cashedOutTitle(who: string | undefined, tone: Tone = "calm", r = 0): string {
  if (tone === "buddy")
    return who
      ? r >= 2
        ? `${who}, you cashed out big time`
        : `${who}, you cashed out`
      : r >= 2
        ? "You cashed out big time"
        : "You cashed out";
  return who ? `${who}, you cashed out` : "You cashed out";
}

export type WinContext = { reason: string; r: number; streak: number };

const pick = <T>(list: T[], seed: string) => {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
};

/** One line under the amount in your tone (same trade, same line). Calm has none. */
export function cheerLine(
  who: string | undefined,
  seed: string,
  t: WinContext,
  tone: Tone = "friend",
): string | undefined {
  const w = who ? `, ${who}` : "";
  const W = who ? `${who}, ` : "";
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (tone === "calm") return undefined;
  if (tone === "mentor") {
    const lines =
      t.reason === "take-profit"
        ? [
            `Well played${w}. You set your price and waited for it. Keep doing exactly that.`,
            `${cap(W)}this is what a plan looks like when you let it work.`,
          ]
        : t.reason === "stop-loss"
          ? [`Good management${w}. You protected a winner before it could turn.`]
          : [`A profit is a profit${w}. Note why you closed here, so the next decision is easier.`];
    if (t.streak >= 3)
      lines.push(`${t.streak} wins in a row${w}. Stay humble and stick to the rules.`);
    return pick(lines, seed);
  }
  if (tone === "friend") {
    const lines =
      t.reason === "take-profit"
        ? [
            `Nice one${w}! Patience paid you today.`,
            `${cap(W)}you let it come to you. That's the job.`,
          ]
        : t.reason === "stop-loss"
          ? [`You locked it in${w}. Protecting a win is a skill too.`]
          : [`Money in the bag${w}. Next one, same rules.`, `${cap(W)}you took it home.`];
    if (t.r >= 2) lines.push(`${t.r.toFixed(1)} times your risk${w}. That's how accounts grow.`);
    if (t.streak >= 3) lines.push(`${t.streak} in a row${w}! You're on a roll.`);
    return pick(lines, seed);
  }
  // buddy
  const lines =
    t.reason === "take-profit"
      ? [
          `${cap(W)}you set the target and the market came to pay you. Let's go!`,
          `That's what patience looks like${w}. Keep pushing, you're becoming dangerous.`,
          `Clean${w}! You didn't flinch. That's a pro move.`,
        ]
      : t.reason === "stop-loss"
        ? [`Smart${w}! You locked it in before the market could take it back.`]
        : [
            `Bag secured${w}! Now tell your journal why you closed here.`,
            `${cap(W)}money in the bag. Keep stacking, keep the rules.`,
          ];
  if (t.r >= 2)
    lines.push(`${t.r.toFixed(1)}R${w}! That's the kind of trade that changes an account.`);
  if (t.streak >= 3)
    lines.push(`${t.streak} wins in a row${w}. You're becoming dangerous. Stay disciplined.`);
  return pick(lines, seed);
}

/**
 * Quotes for the mentor and buddy tones: well-documented lines from
 * traders and mindset voices. Your own quotes (Settings) are added to these.
 */
export const QUOTES: { text: string; by: string }[] = [
  {
    text: "It never was my thinking that made the big money for me. It always was my sitting.",
    by: "Jesse Livermore",
  },
  {
    text: "The elements of good trading are: cutting losses, cutting losses, and cutting losses.",
    by: "Ed Seykota",
  },
  {
    text: "Don't focus on making money; focus on protecting what you have.",
    by: "Paul Tudor Jones",
  },
  { text: "Losers average losers.", by: "Paul Tudor Jones" },
  {
    text: "The stock market is a device for transferring money from the impatient to the patient.",
    by: "Warren Buffett",
  },
  { text: "Risk comes from not knowing what you're doing.", by: "Warren Buffett" },
  {
    text: "The goal of a successful trader is to make the best trades. Money is secondary.",
    by: "Alexander Elder",
  },
  { text: "The consistency you seek is in your mind, not in the markets.", by: "Mark Douglas" },
  {
    text: "The real reason traders fail has nothing to do with strategy.",
    by: "Cliff Cheqona",
  },
  {
    text: "Fear of missing out can make you lose sight of your own strategy.",
    by: "Cliff Cheqona",
  },
  {
    text: "Every strategy has an expiry date if it's not constantly evolving.",
    by: "Cliff Cheqona",
  },
  { text: "Discipline is the bridge between goals and accomplishment.", by: "Jim Rohn" },
  {
    text: "Success is the sum of small efforts, repeated day in and day out.",
    by: "Robert Collier",
  },
  {
    text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.",
    by: "Will Durant",
  },
  { text: "Rest at the end, not in the middle.", by: "Kobe Bryant" },
  { text: "Suffer now and live the rest of your life as a champion.", by: "Muhammad Ali" },
  { text: "Hard work beats talent when talent doesn't work hard.", by: "Tim Notke" },
];

/** Your own quotes, one per line: "Quote - Author" (the author is optional). */
export function parseQuotes(raw: string): { text: string; by: string }[] {
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(.*\S)\s+[-–—]\s+([^-–—]+)$/);
      return m ? { text: m[1].replace(/^["“]|["”]$/g, ""), by: m[2].trim() } : { text: l, by: "" };
    });
}

/** The quote for this card (mentor and buddy only); yours first when you have some. */
export function quoteFor(
  seed: string,
  tone: Tone,
  own: string,
): { text: string; by: string } | undefined {
  if (tone !== "mentor" && tone !== "buddy") return undefined;
  const mine = parseQuotes(own);
  // Half the time one of yours (when you've added some), otherwise any.
  const pool = mine.length && seed.length % 2 === 0 ? mine : [...mine, ...QUOTES];
  return pick(pool, seed + "q");
}
