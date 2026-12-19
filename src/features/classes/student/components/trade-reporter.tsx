"use client";
/**
 * Tells a student's classes about the trades they made for them, from whichever
 * page is open. What still has to be told is worked out from the accounts
 * themselves (trade-report.ts), so it catches up by itself after a lost
 * connection. Draws nothing.
 */
import { useEffect } from "react";
import { useAccount } from "@/features/auth/auth-store";
import { riskAtStopUsd } from "@/features/trade/order-math";
import { classAccounts, notify, onEngineEvent } from "@/features/trade/paper-engine";
import { getDrawings } from "@/features/trade/drawings-store";
import { intervalSpec } from "@/features/market/symbols";
import { tellClosed, tellOpened } from "../../shared/server/class-server";
import { keepChart } from "../../shared/server/fixes-server";
import { WAIT_KEY, waitsForClose } from "../live-choice";
import {
  afterAnswer,
  isClosed,
  keepKnown,
  readSent,
  refusalText,
  reportsFor,
  type Report,
  type Sent,
} from "../trade-report";

/** Kept on this device only (DEVICE_KEYS): another device may send again, which does no harm. */
const SENT_KEY = "jaguar-class-sent";
/** A trade the server closed, or one that waited for a connection, goes within this long. */
const EVERY_MS = 10_000;
/** The engine tells about a trade just before it saves it. */
const AFTER_SAVE_MS = 500;

const iso = (t: number) => new Date(t).toISOString();

/** Says it once: "refused" is saved, so the trade isn't tried again. */
function refused(answer: unknown): "refused" {
  notify({
    tone: "neutral",
    title: "A trade wasn't sent to your class",
    detail: refusalText(answer),
  });
  return "refused";
}

/** The timeframe the Trade page was left on (trade-workspace.tsx). */
const TIMEFRAME_KEY = "jaguar-chart-interval";

/**
 * Keeps what the student has drawn on this market with the trade, so a corrected version can be
 * compared with it. Once the trade has closed the database keeps the first one. Never in the way
 * of the trade itself: without it, the mentor's version is compared with the levels alone.
 */
async function sendChart(account: string, { id, symbol }: Report["trade"]) {
  try {
    const saved = localStorage.getItem(TIMEFRAME_KEY) ?? "";
    const interval = intervalSpec(saved) ? saved : "5m";
    await keepChart(account, id, {
      symbol,
      interval,
      until: Date.now(),
      drawings: getDrawings(symbol),
    });
  } catch {}
}

/** Sends one trade as far as it got. Gives back how far, or null to try again later. */
async function send({ trade, account, tellOpen }: Report): Promise<Sent[string] | null> {
  const tag = trade.forClass;
  if (!tag) return null;
  if (tellOpen) {
    // In money, at the stop it opened with. NaN while a needed exchange rate is missing: wait.
    const risk = (isClosed(trade) ? trade.riskUsd : undefined) ?? riskAtStopUsd(trade);
    if (!Number.isFinite(risk) || trade.balanceAtOpen === undefined) return null;
    const answer = await tellOpened({
      task: tag.taskId,
      account,
      trade: trade.id,
      market: trade.symbol,
      way: trade.side,
      setup: tag.strategy,
      entry: trade.entry,
      stop: trade.initialStopLoss ?? trade.stopLoss,
      target: trade.initialTakeProfit ?? null,
      risk,
      balance: trade.balanceAtOpen,
      opened: iso(trade.openedAt),
      replies: tag.replies,
      kind: trade.entryType ?? null,
    });
    const next = afterAnswer(answer);
    if (next === "refused") return refused(answer);
    if (next === "later") return null;
  }
  // When it opens, and as it is at the close: what they drew while it ran counts too.
  await sendChart(account, trade);
  if (!isClosed(trade)) return "open";
  const answer = await tellClosed({
    account,
    trade: trade.id,
    exit_price: trade.exit,
    result: trade.pnl,
    closed: iso(trade.closedAt),
  });
  const next = afterAnswer(answer);
  return next === "done" ? "closed" : next === "refused" ? refused(answer) : "open";
}

/**
 * What was sent before. No access to storage means nothing is known, and sending again is
 * harmless.
 */
function readAll(): Sent {
  try {
    return readSent(localStorage.getItem(SENT_KEY) ?? "");
  } catch {
    return {};
  }
}
function saveAll(sent: Sent) {
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify(sent));
  } catch {} // it sends again next time, and the database says "already there"
}

/** Read anew each round, so a change counts for the very next trade. */
function readWaiting(): string {
  try {
    return localStorage.getItem(WAIT_KEY) ?? "";
  } catch {
    return "unreadable"; // and so it waits
  }
}

/** One round at a time, so a slow answer never sends the same trade twice at once. */
let busy = false;

/**
 * Sends everything the classes don't know yet, one trade at a time. Each is saved at once,
 * so a connection lost halfway doesn't start over.
 */
async function sendAll() {
  const accounts = classAccounts();
  if (busy || accounts.length === 0) return;
  busy = true;
  try {
    let sent = readAll();
    const waiting = readWaiting();
    const waits = (classId: string) => waitsForClose(waiting, classId);
    for (const report of reportsFor(accounts, sent, Date.now(), waits)) {
      const got = await send(report);
      if (!got) continue;
      sent = { ...sent, [report.key]: got };
      saveAll(sent);
    }
    saveAll(keepKnown(sent, accounts));
  } catch {
    // No connection: everything left is still in the accounts, and goes next time.
  }
  busy = false;
}

/** Mounted once for the whole platform (app/(platform)/layout.tsx). */
export function TradeReporter() {
  const signedIn = !!useAccount();
  useEffect(() => {
    if (!signedIn) return;
    void sendAll();
    const timer = window.setInterval(() => void sendAll(), EVERY_MS);
    const stop = onEngineEvent(() => void window.setTimeout(() => void sendAll(), AFTER_SAVE_MS));
    return () => {
      window.clearInterval(timer);
      stop();
    };
  }, [signedIn]);
  return null;
}
