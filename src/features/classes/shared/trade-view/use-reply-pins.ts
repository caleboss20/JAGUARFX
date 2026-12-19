"use client";
/**
 * Ties a mentor's replies to their pins on the chart, for both sides: which one is open, the
 * spot picked for a reply that isn't sent yet, and where the chart should go.
 */
import { useState } from "react";
import type { Spot } from "@/features/charting/chart-pins";
import { lookName, readLook, type PinLook } from "@/features/charting/pin-look";
import type { PinBoard } from "@/features/trade/components/pin-layer";
import { useLocalPref } from "@/features/trade/use-local-pref";
import type { Reply } from "../server/talk";
import { pinnedReplies } from "./reply-pins";
import type { Viewer } from "./viewer";

/** The pin of the reply that is still being written. */
const DRAFT = "draft";
/** The look this person picked last, for every pin they see or make. */
export const LOOK_KEY = "jaguar-pin-look";

export function usePinLook() {
  const [saved, save] = useLocalPref<string>(LOOK_KEY, "");
  return { look: readLook(saved), setLook: (next: PinLook) => save(lookName(next)) };
}

export function useReplyPins(tradeId: string, replies: Reply[], viewer: Viewer) {
  const { look, setLook } = usePinLook();
  const [openedPageAt] = useState(() => Date.now());
  const [chosen, setChosen] = useState<string | null>(null);
  /** The one that opened by itself and was closed: it doesn't come back. */
  const [closed, setClosed] = useState<string | null>(null);
  /** Counts the asks, so asking for the same one again moves the chart again. */
  const [asked, setAsked] = useState(0);
  const [placingFor, setPlacingFor] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ trade: string; spot: Spot } | null>(null);
  // Going to another trade leaves both behind.
  const spot = draft?.trade === tradeId ? draft.spot : null;
  const isPlacing = placingFor === tradeId;

  const pinned = pinnedReplies(replies);
  // The student lands on the newest one they haven't answered. One that arrives meanwhile opens too.
  const waiting = viewer === "student" ? pinned.findLast((r) => r.answer === null) : undefined;
  const open =
    pinned.find((r) => r.id === chosen) ?? (waiting?.id === closed ? undefined : waiting);
  const show = (id: string | null) => {
    setChosen(id);
    setAsked((n) => n + 1);
    if (id === null && waiting) setClosed(waiting.id);
  };

  const board: PinBoard = {
    pins: [
      ...pinned.map((r) => ({ id: r.id, number: r.number, words: r.words, look, ...r.spot })),
      // While it is being moved, the one under the mouse takes its place.
      ...(spot && !isPlacing
        ? [{ id: DRAFT, number: pinned.length + 1, words: "Not sent yet", look, ...spot }]
        : []),
    ],
    openId: open?.id ?? null,
    onOpen: (id) => {
      if (id !== DRAFT) show(id);
    },
    // One that just arrived opens where it is, but never moves a chart someone is looking at.
    goTo:
      open && (open.id === chosen || open.madeAt < openedPageAt)
        ? { key: `${open.id} ${asked}`, ...open.spot }
        : undefined,
    isPlacing,
    newLook: look,
    onPlace: (picked) => {
      setPlacingFor(null);
      if (picked) setDraft({ trade: tradeId, spot: picked });
    },
  };
  return {
    board,
    numberOf: (id: string) => pinned.find((r) => r.id === id)?.number ?? null,
    show,
    look,
    setLook,
    /** The spot for the reply being written, and the ways to change it. */
    draft: {
      spot,
      isPlacing,
      pick: () => {
        show(null);
        setPlacingFor(tradeId);
      },
      clear: () => {
        setPlacingFor(null);
        setDraft(null);
      },
    },
  };
}
export type ReplyPins = ReturnType<typeof useReplyPins>;
