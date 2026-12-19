"use client";
/**
 * The corrected version a mentor is still making, one for each trade, kept in the browser so a
 * reload or a look at another trade loses nothing. Its drawings are kept like any chart's, under
 * a name of their own.
 */
import { useLocalPref } from "@/features/trade/use-local-pref";
import { saveDrawings } from "@/features/trade/drawings-store";
import { asRecord, parseStored } from "@/lib/stored";
import { readFixDraft, type FixDraft, type Levels } from "../shared/fixes/fix";

const DRAFTS_KEY = "jaguar-class-fix-drafts";
/** The oldest go first: a draft that was forgotten for this long isn't coming back. */
const MOST_DRAFTS = 30;

export const fixDrawingsKey = (tradeId: string) => `fix-${tradeId}`;

type Drafts = Record<string, Record<string, unknown>>;
const readAll = (raw: string): Drafts => asRecord<Drafts>(parseStored<unknown>(raw, {})) ?? {};

export function useFixDraft(tradeId: string, trade: Levels) {
  const [raw, setRaw] = useLocalPref<string>(DRAFTS_KEY, "");
  const all = readAll(raw);
  const saved = asRecord<Record<string, unknown>>(all[tradeId]);
  const start: Levels = {
    side: trade.side,
    entry: trade.entry,
    stop: trade.stop,
    target: trade.target,
  };
  const draft = {
    ...readFixDraft(saved, start),
    // The same for every try, so one that is sent twice by a bad connection is still one.
    id: typeof saved?.id === "string" ? saved.id : "",
  };
  return {
    draft,
    isStarted: !!saved,
    set: (change: Partial<FixDraft>) => {
      // The one just changed goes last, so it is the newest.
      const others = Object.entries(all).filter(([id]) => id !== tradeId);
      const next = { ...draft, id: draft.id || crypto.randomUUID(), ...change };
      setRaw(
        JSON.stringify(Object.fromEntries([...others.slice(1 - MOST_DRAFTS), [tradeId, next]])),
      );
    },
    /** It was sent: the next one starts from the student's chart again. */
    clear: () => {
      saveDrawings(fixDrawingsKey(tradeId), []);
      setRaw(
        JSON.stringify(Object.fromEntries(Object.entries(all).filter(([id]) => id !== tradeId))),
      );
    },
  };
}

/** The trades that have one which wasn't sent yet. */
export function useFixDrafts(): Set<string> {
  const [raw] = useLocalPref<string>(DRAFTS_KEY, "");
  return new Set(Object.keys(readAll(raw)));
}
