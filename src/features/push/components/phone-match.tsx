"use client";
/**
 * After tapping a Hunt alert on a phone: what Hunt spotted, in a few lines,
 * and "open Jaguar on your laptop to trade it". Trades stay on the laptop.
 *
 * Reads only your own matches from your account (row-level security), and
 * only on a phone screen with ?match= in the address. Shown as plain text.
 */
import { useEffect, useState } from "react";
import { useAccount } from "@/features/auth/auth-store";
import { supabase } from "@/lib/supabase";
import { formatQuote } from "@/lib/format";
import { sideWords, type HuntMatch } from "@/features/hunt/hunt";
import {
  findMatch,
  isSavedMatch,
  matchSide,
  parseSavedList,
  preyTitle,
} from "@/features/hunt/hunt-scan";
import { PHONE_QUERY } from "../push-client";

const MATCHES_KEY = "jaguar-hunt-matches";
/** Hunt keeps 60 matches; more than this in a row means damaged data. */
const MAX_READ = 200;

export function PhoneMatch() {
  const account = useAccount();
  const [match, setMatch] = useState<HuntMatch | null>(null);
  const accountId = account?.id;

  useEffect(() => {
    if (!accountId || !window.matchMedia(PHONE_QUERY).matches) return;
    const q = new URLSearchParams(window.location.search);
    const id = q.get("match");
    if (!id) return;
    const at = Number(q.get("at"));
    let live = true;
    void (async () => {
      const { data } = (await supabase()
        ?.from("user_data")
        .select("value")
        .eq("key", MATCHES_KEY)
        .maybeSingle()) ?? { data: null };
      const list = parseSavedList<HuntMatch>(
        (data as { value: string } | null)?.value,
        isSavedMatch,
        MAX_READ,
      );
      const found = findMatch(list, {
        id,
        setupId: q.get("setup"),
        at: Number.isFinite(at) ? at : null,
      });
      if (live && found) setMatch(found);
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [accountId]);

  if (!match) return null;
  const side = matchSide(match);
  const level = (n: number | undefined) =>
    typeof n === "number" && Number.isFinite(n) ? formatQuote(n) : "-";
  return (
    <section className="border-border bg-surface mb-8 w-full max-w-sm rounded-xl border p-4 text-left">
      <p className="text-muted text-[11px] font-semibold tracking-wide uppercase">Hunt spotted</p>
      <p className="mt-1 text-[15px] font-semibold">
        {preyTitle(match)}
        {side && <span className="text-muted font-normal">: {sideWords(side)}</span>}
      </p>
      <dl className="tabular mt-3 grid grid-cols-3 gap-2 text-[13px]">
        <div>
          <dt className="text-muted text-[11px]">Entry</dt>
          <dd className="font-medium">{level(match.entry)}</dd>
        </div>
        <div>
          <dt className="text-muted text-[11px]">Stop</dt>
          <dd className="font-medium">{level(match.stop)}</dd>
        </div>
        <div>
          <dt className="text-muted text-[11px]">Target</dt>
          <dd className="font-medium">{level(match.target)}</dd>
        </div>
      </dl>
      <p className="text-muted mt-3 text-[12.5px] leading-relaxed">
        Spotted at{" "}
        {new Date(match.firedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.
        Open Jaguar on your laptop to look at the chart and decide. Price may have moved since.
      </p>
    </section>
  );
}
