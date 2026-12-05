/**
 * How the win card talks to you. You choose it (Settings, or the card asks
 * once): Jaguar never guesses who you are. "plain" keeps the calm default.
 */
export const WIN_GREETING_PREF = "jaguar-win-greeting";
export const WIN_NAME_PREF = "jaguar-win-name";

export type Greeting = "unset" | "plain" | "bro" | "sis" | "boss" | "champ" | "name";

export const GREETINGS: { value: Exclude<Greeting, "unset">; label: string }[] = [
  { value: "bro", label: "Bro" },
  { value: "sis", label: "Sis" },
  { value: "boss", label: "Boss" },
  { value: "champ", label: "Champ" },
  { value: "name", label: "My name" },
  { value: "plain", label: "Keep it plain" },
];

/** "Bro", "Sis", your name... or undefined for the plain card. */
export function callName(g: Greeting, name: string): string | undefined {
  if (g === "bro") return "Bro";
  if (g === "sis") return "Sis";
  if (g === "boss") return "Boss";
  if (g === "champ") return "Champ";
  if (g === "name" && name.trim()) return name.trim();
  return undefined;
}

/** The heading above the amount: "Bro, you cashed out" / "You cashed out". */
export function cashedOutTitle(who: string | undefined): string {
  return who ? `${who}, you cashed out` : "You cashed out";
}

/**
 * One warm line under the amount, picked from the trade (so the same trade
 * always shows the same line). It praises what you did, never luck.
 */
export function cheerLine(who: string, seed: string, t: { reason: string; r: number }): string {
  const lines =
    t.reason === "take-profit"
      ? [
          `You set the target and let it come to you, ${who}. That's the job.`,
          `Patience paid you, ${who}. Same plan next time.`,
          `${who}, the market came to your price. You waited for it.`,
        ]
      : t.reason === "stop-loss"
        ? [`You locked it in, ${who}. Protecting a win is a skill too.`]
        : [
            `Money in the bag, ${who}. Write down why you closed here.`,
            `${who}, you took it home. Next one, same rules.`,
          ];
  if (t.r >= 2) lines.push(`${t.r.toFixed(1)} times your risk, ${who}. That's how accounts grow.`);
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return lines[h % lines.length];
}
