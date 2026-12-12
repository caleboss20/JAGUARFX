"use client";
/**
 * Big news, on every page of the platform (it sits in the platform layout):
 *   - keeps the economic calendar loaded and hands it to the spread rules
 *     (news-spread.ts), so prices widen around big news like at a real broker
 *   - talks to you before a big report that moves a market you trade
 *     (news-alerts.ts): a heads-up 15 minutes before, and again when the
 *     spread widens, saying plainly not to open new trades until it's calm
 *
 * A toast on screen, and a desktop notification when the tab is in the
 * background (if you allowed them in your alert settings). Each alert is told
 * once per visit (sessionStorage). Switch off with the news heads-up setting.
 */
import { useEffect, useRef } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { notify, usePaperAccount } from "@/features/trade/paper-engine";
import { desktopNotice } from "@/features/trade/alerts";
import { setSpreadNews } from "@/features/trade/news-spread";
import { useNow } from "@/features/plan/use-now";
import { marketsYouTrade, newsAlertsDue, newsAlertWords } from "../news-alerts";
import { useCalendar } from "../use-news";
import { NEWS_HEADS_UP_PREF } from "./news-heads-up";

/** Alerts already told this visit (not your data, so not synced: no "jaguar" prefix). */
const TOLD_KEY = "news-alerts-told";

function readTold(): Set<string> {
  try {
    const list: unknown = JSON.parse(sessionStorage.getItem(TOLD_KEY) ?? "[]");
    return new Set(Array.isArray(list) ? list.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function NewsWatcher() {
  const { data } = useCalendar();
  const [on] = useLocalPref<boolean>(NEWS_HEADS_UP_PREF, true);
  const account = usePaperAccount();
  const now = useNow();
  const told = useRef<Set<string> | null>(null);

  // The spread follows the calendar as soon as it's loaded (and every refresh).
  useEffect(() => setSpreadNews(data), [data]);

  useEffect(() => {
    if (!on || !now || !data.length) return;
    told.current ??= readTold();
    const open = [...account.positions, ...account.pending];
    const symbols = marketsYouTrade(open, account.closed, now);
    const openSymbols = open.map((x) => x.symbol);
    for (const alert of newsAlertsDue(data, now, symbols, told.current)) {
      told.current.add(alert.key);
      const words = newsAlertWords(alert, now, openSymbols);
      notify({
        tone: "neutral",
        title: words.title,
        detail: words.body,
        link: { href: "/news", label: "What is this report?" },
      });
      if (document.visibilityState !== "visible")
        desktopNotice(words.title, words.body, alert.key, "/news");
    }
    try {
      sessionStorage.setItem(TOLD_KEY, JSON.stringify([...told.current]));
    } catch {}
  }, [on, now, data, account.positions, account.pending, account.closed]);

  return null;
}
