"use client";
/**
 * "Hide my money", like a banking app: one eye button on the Dashboard hides
 * every dollar amount (balance, equity, profit and loss) on the Dashboard and
 * in the account bar, so nobody reads it over your shoulder. Remembered in
 * this browser.
 */
import { useLocalPref } from "./use-local-pref";

export const HIDDEN_MONEY = "••••••";

export function useHideMoney() {
  return useLocalPref<boolean>("jaguar-hide-money", false);
}
