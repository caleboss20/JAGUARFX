"use client";
/**
 * The calendar and headlines in the browser: loaded once from our API, shared
 * by every component that asks (the News page and the warning on the Trade
 * screen), and refreshed in the background while a page is using them.
 */
import { useSyncExternalStore } from "react";
import type { CalendarEvent } from "./calendar";
import type { Headline } from "./headlines";
import type { Quote } from "./quotes";

type Feed<T> = { data: T[]; loaded: boolean; failed: boolean };

function feedStore<T>(url: string, refreshMs: number) {
  let state: Feed<T> = { data: [], loaded: false, failed: false };
  let fetchedAt = 0;
  let inFlight = false;
  const listeners = new Set<() => void>();

  async function load() {
    if (inFlight) return;
    inFlight = true;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as T[];
      state = { data: Array.isArray(data) ? data : [], loaded: true, failed: false };
    } catch {
      // Keep what we had; say so only if we never had anything.
      state = { ...state, loaded: true, failed: state.data.length === 0 };
    } finally {
      fetchedAt = Date.now();
      inFlight = false;
      listeners.forEach((l) => l());
    }
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (Date.now() - fetchedAt > refreshMs) void load();
    const id = window.setInterval(() => void load(), refreshMs);
    return () => {
      listeners.delete(listener);
      window.clearInterval(id);
    };
  }

  const empty: Feed<T> = { data: [], loaded: false, failed: false };
  return { subscribe, get: () => state, server: () => empty, reload: load };
}

const calendar = feedStore<CalendarEvent>("/api/news/calendar", 15 * 60_000);
const headlines = feedStore<Headline>("/api/news/headlines", 5 * 60_000);
const quotes = feedStore<Quote>("/api/news/quotes", 60_000);

/** The calendar as loaded so far (empty until a screen has asked for it). */
export const getCalendarEvents = () => calendar.get().data;

/** This week's economic calendar, oldest first. */
export function useCalendar() {
  return useSyncExternalStore(calendar.subscribe, calendar.get, calendar.server);
}

/** Watchlist prices (stocks, indices, commodities, forex), refreshed every minute. */
export function useQuotes() {
  return useSyncExternalStore(quotes.subscribe, quotes.get, quotes.server);
}

/** The latest crypto, forex and stock-market headlines, newest first. */
export function useHeadlines() {
  return useSyncExternalStore(headlines.subscribe, headlines.get, headlines.server);
}

export const reloadHeadlines = () => headlines.reload();
