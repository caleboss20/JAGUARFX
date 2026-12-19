/**
 * Which class trades still have to be told to the mentor. No network here:
 * components/trade-reporter.tsx does the sending.
 *
 * Nothing is queued apart. The trades themselves carry the assignment they were
 * made for (`forClass`), so whatever the accounts hold and wasn't sent yet is
 * sent. That covers a lost connection, a closed tab, and a trade that Jaguar's
 * server closed while nobody was looking. Sending twice does no harm.
 */
import type { ClosedTrade, PaperState, Position } from "@/features/trade/paper-engine";
import { asRecord, parseStored } from "@/lib/stored";

/** How far each trade got, by its key. "refused" is final: the class won't take it. */
export type Sent = Record<string, "open" | "closed" | "refused">;

/** One trade the class doesn't know everything about yet. */
export type Report = {
  key: string;
  /** Where the trade is in the student's own save (`jaguar-paper-v1...`). */
  account: string;
  trade: Position | ClosedTrade;
  /** The opening hasn't been told yet. */
  tellOpen: boolean;
  tellClose: boolean;
};

const DAY = 86_400_000;
/**
 * On a device that never sent anything, older trades were surely told by another
 * one. Without this limit it would send the whole history again.
 */
const TOO_OLD_MS = 30 * DAY;

/** Open and closed trades are kept in two lists; only a closed one has `closedAt`. */
export const isClosed = (t: Position | ClosedTrade): t is ClosedTrade => "closedAt" in t;

/**
 * Everything still to send. A refused trade is never tried again.
 * `waits` says for which classes a running trade is kept back until it closes
 * (live-choice.ts). One the mentor already saw can't be unseen.
 */
export function reportsFor(
  accounts: { key: string; state: Pick<PaperState, "positions" | "closed"> }[],
  sent: Sent,
  now: number,
  waits: (classId: string) => boolean,
): Report[] {
  return accounts.flatMap(({ key: account, state }) =>
    [...state.positions, ...state.closed.filter((t) => t.closedAt > now - TOO_OLD_MS)].flatMap(
      (trade) => {
        if (!trade.forClass) return [];
        if (!isClosed(trade) && waits(trade.forClass.classId)) return [];
        const key = `${account} ${trade.id}`;
        const told = sent[key];
        const report = {
          key,
          account,
          trade,
          tellOpen: !told,
          tellClose: isClosed(trade) && told !== "closed",
        };
        return told !== "refused" && (report.tellOpen || report.tellClose) ? [report] : [];
      },
    ),
  );
}

/** Only trades the accounts still have, so the list never grows without end. */
export const keepKnown = (sent: Sent, accounts: { key: string; state: PaperState }[]): Sent => {
  const known = new Set(
    accounts.flatMap(({ key, state }) =>
      [...state.positions, ...state.closed].map((t) => `${key} ${t.id}`),
    ),
  );
  return Object.fromEntries(Object.entries(sent).filter(([key]) => known.has(key)));
};

/** What this device has sent. Damaged, it reads as nothing, and the trades are sent again. */
export const readSent = (raw: string): Sent =>
  Object.fromEntries(
    Object.entries(asRecord<Sent>(parseStored<unknown>(raw, {})) ?? {}).filter(
      ([, v]) => v === "open" || v === "closed" || v === "refused",
    ),
  );

/**
 * What to do with the database's one-word answer. "clock" is worth trying again:
 * this device's clock is ahead, and the moment comes by itself.
 */
export const afterAnswer = (answer: unknown): "done" | "later" | "refused" =>
  answer === "ok" ? "done" : answer === "clock" ? "later" : "refused";

/**
 * The database's word for no, as a reason. A Map, because an odd word could match something
 * built into an object.
 */
const REFUSALS = new Map<unknown, string>(
  Object.entries({
    gone: "The class or its assignment isn't there any more.",
    early: "It opened before the assignment started, or before you were in the class.",
    late: "It opened after the assignment's last day.",
    text: "One of your answers has a web address or is too long.",
    full: "You already sent the most trades for this assignment.",
  }),
);
/** The reason, and the good news: the trade itself is safe. */
export const refusalText = (answer: unknown) =>
  `${REFUSALS.get(answer) ?? "The class didn't accept it."} It stays in your own journal.`;
