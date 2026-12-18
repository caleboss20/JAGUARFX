/**
 * Which trade of the day each one was: a student's 1st, 2nd, 3rd. Many keep their
 * rules on the first and lose them by the third, and a total hides that.
 *
 * A trade belongs to the day it was opened, on the class's clock, because this is
 * about the decision to take one more. (The "trades in a day" rule counts by the
 * close, when a result is known, so past midnight the two can differ.)
 */
import { dateIn } from "../rules/class-time";

type Opened = { id: string; openedAt: number };
export type DayPlace = { nth: number; of: number };

/** By trade id, for the trades of one student in one class. */
export function dayOrder(trades: Opened[], zone: string): Map<string, DayPlace> {
  const days = new Map<string, Opened[]>();
  for (const t of [...trades].sort((x, y) => x.openedAt - y.openedAt)) {
    const date = dateIn(t.openedAt, zone);
    const day = days.get(date);
    if (day) day.push(t);
    else days.set(date, [t]);
  }
  return new Map(
    [...days.values()].flatMap((day) =>
      day.map((t, i) => [t.id, { nth: i + 1, of: day.length }] as const),
    ),
  );
}

const ENDINGS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };
const ORDINALS = new Intl.PluralRules("en-GB", { type: "ordinal" });
/** "1st", "2nd", "11th" */
export const nthText = (n: number) => `${n}${ENDINGS[ORDINALS.select(n)] ?? "th"}`;
