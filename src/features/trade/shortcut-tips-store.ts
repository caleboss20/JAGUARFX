"use client";
/**
 * Saves the shortcut-tip counts (shortcut-tips.ts) and shows a tip when one is
 * due, as a calm toast. Buttons call `learnShortcut("reset")` when clicked;
 * the keys themselves never do, so you're only told about a key you don't use.
 */
import { notify } from "./paper-engine";
import { noteClick, readTips, SHORTCUT_TIPS_PREF, type TipState } from "./shortcut-tips";
import { prefChanged } from "./use-local-pref";

function read(): TipState {
  try {
    return readTips(localStorage.getItem(SHORTCUT_TIPS_PREF) ?? "");
  } catch {
    return readTips("");
  }
}

function write(state: TipState) {
  try {
    localStorage.setItem(SHORTCUT_TIPS_PREF, JSON.stringify(state));
    prefChanged(SHORTCUT_TIPS_PREF);
  } catch {
    // Storage blocked (private mode): tips simply don't count this visit.
  }
}

export function learnShortcut(action: string) {
  const { state, tip } = noteClick(read(), action);
  write(state);
  if (tip)
    notify({
      tone: "neutral",
      title: `Faster next time: ${tip.keys}`,
      detail: `${tip.keys} ${tip.does}. Ctrl+/ shows every shortcut.`,
    });
}

/** The Ctrl+/ list's switch: tips on or off (counts and shown tips are kept). */
export function setShortcutTipsOff(off: boolean) {
  write({ ...read(), off });
}
