"use client";
/**
 * The Hunt page: what Hunt spotted (Prey) and the setups it watches for
 * (My setups), as a list on the left and the chosen one large on the right:
 * your moment (Then) next to the chart when Hunt spotted it (Now).
 */
import { ArrowRight, Eye, MousePointerClick, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { intervalSpec, marketInfo } from "@/features/market/symbols";
import { confirmAction } from "@/features/trade/components/confirm-dialog";
import { cn } from "@/lib/utils";
import { directionLabel, type HuntMatch, type HuntSetup } from "../hunt";
import {
  removeSetup,
  renameSetup,
  setHuntOn,
  setMatchStatus,
  useHunt,
} from "../hunt-store";
import { preyTitle, watchable } from "./hunt-watcher";
import { MiniCandles } from "./mini-candles";

type Tab = "prey" | "setups";
const WEEK = 7 * 86_400_000;

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

const tradeHref = (symbol: string) => `/trade?symbol=${encodeURIComponent(symbol)}`;

export function HuntPage() {
  const { setups, matches, on } = useHunt();
  const params = useSearchParams();
  const router = useRouter();
  const linked = params.get("match");
  const [tabRaw, setTab] = useState<Tab | null>(null);
  const [pick, setPick] = useState<string | null>(linked);
  const tab: Tab = tabRaw ?? (matches.length || !setups.length ? "prey" : "setups");

  const [now] = useState(Date.now);
  const weekMatches = matches.filter((m) => now - m.firedAt < WEEK);
  const setupOf = (m: HuntMatch) => setups.find((s) => s.id === m.setupId);
  const watched = setups.filter((s) => watchable(s.interval));

  const selectedMatch =
    tab === "prey" ? (matches.find((m) => m.id === pick) ?? matches[0]) : undefined;
  const selectedSetup =
    tab === "setups" ? (setups.find((s) => s.id === pick) ?? setups[0]) : undefined;

  return (
    <div className="space-y-4">
      {/* Watching */}
      <div className="border-border bg-surface flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3">
        <span
          className={cn(
            "grid size-8 place-items-center rounded-full",
            on && watched.length ? "bg-brand text-white" : "bg-foreground/[0.06] text-muted",
          )}
        >
          <Eye className="size-4" />
        </span>
        <p className="min-w-0 flex-1 text-[13px]">
          {!on ? (
            <>Hunt is resting. Turn it on to watch for your setups.</>
          ) : watched.length ? (
            <>
              Hunt is watching <b>{watched.length}</b> setup{watched.length === 1 ? "" : "s"} on{" "}
              {[...new Set(watched.map((s) => preyTitle(s)))].join(", ")}, while Jaguar is open.
            </>
          ) : (
            <>Hunt has nothing to watch yet. Show it your first setup below.</>
          )}
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={() => setHuntOn(!on)}
          className={cn(
            "relative h-5 w-9 shrink-0 rounded-full transition-colors",
            on ? "bg-brand" : "bg-foreground/15",
          )}
          aria-label="Hunt watching"
        >
          <span
            className={cn(
              "absolute top-0.5 size-4 rounded-full bg-white transition-all",
              on ? "left-[18px]" : "left-0.5",
            )}
          />
        </button>
      </div>

      {/* This week */}
      <dl className="border-border bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border md:grid-cols-4">
        <Stat label="Setups remembered" value={setups.length} />
        <Stat label="Spotted this week" value={weekMatches.length} />
        <Stat
          label="You said: same setup"
          value={weekMatches.filter((m) => m.status === "same").length}
        />
        <Stat label="Missed trades saved" value={setups.filter((s) => s.source === "missed").length} />
      </dl>

      {/* Tabs */}
      <div className="border-border flex gap-1 border-b">
        {(
          [
            ["prey", `Prey (${matches.length})`],
            ["setups", `My setups (${setups.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              setPick(null);
              if (linked) router.replace("/hunt");
            }}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-[13px] font-medium transition-colors",
              tab === id
                ? "border-brand text-foreground"
                : "text-muted hover:text-foreground border-transparent",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {setups.length === 0 ? (
        <EmptyHunt />
      ) : tab === "prey" ? (
        matches.length === 0 ? (
          <p className="border-border text-muted rounded-xl border border-dashed p-8 text-center text-[13px]">
            Nothing spotted yet. When the chart plays out one of your setups again, it shows up
            here and you get an alert, on any page.
          </p>
        ) : (
          <Split
            list={matches.map((m) => {
              const s = setupOf(m);
              return (
                <Row
                  key={m.id}
                  active={m.id === selectedMatch?.id}
                  onClick={() => setPick(m.id)}
                  title={s ? preyTitle(s) : m.symbol}
                  sub={s?.name ?? "Deleted setup"}
                  right={
                    <>
                      <span className="tabular text-[12px] font-semibold">{m.score}%</span>
                      <span className="text-muted block text-[10.5px]">{ago(m.firedAt)}</span>
                    </>
                  }
                  dim={m.status === "let-go" || m.status === "not"}
                />
              );
            })}
            detail={
              selectedMatch && (
                <MatchDetail match={selectedMatch} setup={setupOf(selectedMatch)} />
              )
            }
          />
        )
      ) : (
        <Split
          list={setups.map((s) => (
            <Row
              key={s.id}
              active={s.id === selectedSetup?.id}
              onClick={() => setPick(s.id)}
              title={s.name}
              sub={`${preyTitle(s)} · ${s.source === "missed" ? "Missed trade" : "Remembered"}`}
              right={
                <span className="text-muted text-[10.5px]">
                  {new Date(s.time).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                </span>
              }
            />
          ))}
          detail={
            selectedSetup && (
              <SetupDetail
                key={selectedSetup.id}
                setup={selectedSetup}
                spotted={matches.filter((m) => m.setupId === selectedSetup.id).length}
              />
            )
          }
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-muted text-[11.5px]">{label}</dt>
      <dd className="tabular mt-0.5 text-[20px] font-semibold tracking-tight">{value}</dd>
    </div>
  );
}

function Split({ list, detail }: { list: React.ReactNode; detail: React.ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <ul className="border-border bg-surface max-h-[640px] space-y-0.5 overflow-y-auto rounded-xl border p-1.5">
        {list}
      </ul>
      <div className="border-border bg-surface min-w-0 rounded-xl border p-5">{detail}</div>
    </div>
  );
}

function Row({
  active,
  onClick,
  title,
  sub,
  right,
  dim,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  sub: string;
  right: React.ReactNode;
  dim?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
          active ? "bg-brand/10" : "hover:bg-foreground/[0.04]",
          dim && !active && "opacity-60",
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{title}</span>
          <span className="text-muted block truncate text-[11.5px]">{sub}</span>
        </span>
        <span className="shrink-0 text-right">{right}</span>
      </button>
    </li>
  );
}

function Panel({
  label,
  note,
  children,
}: {
  label: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-border rounded-lg border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-wide uppercase">{label}</p>
        <p className="text-muted truncate text-[11px]">{note}</p>
      </div>
      <div className="mt-2 h-44">{children}</div>
    </div>
  );
}

function MatchDetail({ match, setup }: { match: HuntMatch; setup?: HuntSetup }) {
  const [reveal, setReveal] = useState(false);
  if (!setup)
    return <p className="text-muted text-[13px]">The setup behind this was deleted.</p>;
  const name = marketInfo(match.symbol)?.displayName ?? match.symbol;
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-muted text-[12px]">
            {name} {intervalSpec(match.interval)?.label} · {ago(match.firedAt)}
          </p>
          <h2 className="mt-0.5 text-[18px] font-semibold tracking-tight">{setup.name}</h2>
        </div>
        <span className="bg-brand/10 text-brand-ink rounded-full px-2.5 py-1 text-[12px] font-semibold">
          {match.score}% alike
        </span>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Panel
          label="Then: your moment"
          note={new Date(setup.time).toLocaleString(undefined, {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        >
          <MiniCandles bars={setup.bars} at={setup.at} level={setup.level} showAfter={reveal} />
        </Panel>
        <Panel label="Now: when Hunt spotted it" note={name}>
          <MiniCandles bars={match.bars} at={match.bars.length - 1} level={match.level} />
        </Panel>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
        <span>
          Your trade: <b>{directionLabel(setup.direction)}</b>
        </span>
        {setup.movePct !== undefined && (
          <span className="text-muted">
            Last time price went {setup.movePct}% {setup.direction === "short" ? "down" : "up"} in the
            next candles.
          </span>
        )}
        {setup.bars.length > setup.at + 1 && (
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            className="text-foreground font-medium underline underline-offset-2"
          >
            {reveal ? "Hide what happened next" : "Show what happened next"}
          </button>
        )}
      </div>
      <div className="border-border mt-5 flex flex-wrap items-center gap-2 border-t pt-4">
        <Link
          href={tradeHref(match.symbol)}
          className="bg-brand text-brand-foreground inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-[13px] font-semibold hover:opacity-90"
        >
          Open the chart <ArrowRight className="size-4" />
        </Link>
        <span className="text-muted ml-auto text-[12px]">Is it the same setup?</span>
        {(
          [
            ["same", "Same setup"],
            ["not", "Not this time"],
          ] as const
        ).map(([status, label]) => (
          <button
            key={status}
            type="button"
            onClick={() => setMatchStatus(match.id, status)}
            aria-pressed={match.status === status}
            className={cn(
              "h-9 rounded-md border px-3 text-[12.5px] font-medium transition-colors",
              match.status === status
                ? "border-foreground bg-foreground text-background"
                : "border-border hover:bg-foreground/5",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-muted mt-2 text-[11.5px]">
        Hunt only points it out. Whether to trade is always your call.
      </p>
    </div>
  );
}

function SetupDetail({ setup, spotted }: { setup: HuntSetup; spotted: number }) {
  const [name, setName] = useState(setup.name);
  const [reveal, setReveal] = useState(true);
  const trigger =
    setup.trigger === "sweep-high"
      ? "A sweep of the high: price poked above a recent high and closed back below."
      : setup.trigger === "sweep-low"
        ? "A sweep of the low: price poked below a recent low and closed back above."
        : "The shape of the candles before your moment.";
  return (
    <div>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => renameSetup(setup.id, name)}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        aria-label="Setup name"
        className="hover:border-border focus:border-brand -ml-1.5 w-full rounded-md border border-transparent px-1.5 py-0.5 text-[18px] font-semibold tracking-tight outline-none"
      />
      <p className="text-muted mt-0.5 text-[12px]">
        {preyTitle(setup)} · {setup.source === "missed" ? "A trade you missed" : "Remembered"} ·{" "}
        {directionLabel(setup.direction)}
      </p>
      <div className="mt-4">
        <Panel label="Your moment" note={reveal ? "With what happened next" : ""}>
          <MiniCandles bars={setup.bars} at={setup.at} level={setup.level} showAfter={reveal} />
        </Panel>
      </div>
      <dl className="mt-4 grid gap-3 text-[12.5px] sm:grid-cols-3">
        <div>
          <dt className="text-muted">Hunt looks for</dt>
          <dd className="mt-0.5">{trigger}</dd>
        </div>
        <div>
          <dt className="text-muted">What happened next</dt>
          <dd className="mt-0.5">
            {setup.movePct !== undefined
              ? `Price went ${setup.movePct}% ${setup.direction === "short" ? "down" : "up"}.`
              : "Not known yet (it was the latest candle)."}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Spotted since</dt>
          <dd className="mt-0.5">
            {spotted} time{spotted === 1 ? "" : "s"}
          </dd>
        </div>
      </dl>
      {!watchable(setup.interval) && (
        <p className="text-muted mt-3 text-[12px]">
          Hunt can&apos;t watch this timeframe yet: it watches 1 minute and up, on the standard
          timeframes.
        </p>
      )}
      <div className="border-border mt-5 flex flex-wrap items-center gap-2 border-t pt-4">
        <Link
          href={tradeHref(setup.symbol)}
          className="border-border hover:bg-foreground/5 inline-flex h-9 items-center gap-1.5 rounded-md border px-3.5 text-[13px] font-medium"
        >
          Open the chart
        </Link>
        <button
          type="button"
          onClick={() => setReveal((r) => !r)}
          className="border-border hover:bg-foreground/5 h-9 rounded-md border px-3.5 text-[13px] font-medium"
        >
          {reveal ? "Hide what happened next" : "Show what happened next"}
        </button>
        <button
          type="button"
          onClick={async () => {
            const ok = await confirmAction({
              title: `Delete "${setup.name}"?`,
              body: <>Hunt stops watching for it, and what it spotted for this setup goes too.</>,
              confirmLabel: "Delete",
              tone: "loss",
            });
            if (ok) removeSetup(setup.id);
          }}
          className="text-muted hover:text-foreground ml-auto inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-[13px]"
        >
          <Trash2 className="size-4" /> Delete
        </button>
      </div>
    </div>
  );
}

function EmptyHunt() {
  return (
    <div className="border-border bg-surface rounded-xl border p-8 md:p-10">
      <div className="mx-auto max-w-xl text-center">
        <span className="bg-brand mx-auto grid size-12 place-items-center rounded-full text-white">
          <Eye className="size-5" />
        </span>
        <h2 className="mt-4 text-[20px] font-semibold tracking-tight">Show Jaguar your first setup</h2>
        <p className="text-muted mt-2 text-[13.5px] leading-relaxed">
          Hunt learns from moments you show it, whatever your strategy: a liquidity sweep, a fair
          value gap, a big candle, a bounce from your zone.
        </p>
      </div>
      <ol className="mx-auto mt-7 grid max-w-3xl gap-3 md:grid-cols-3">
        {[
          [
            "1",
            "Right-click a candle",
            "On the Trade chart, right-click the candle where your setup happened.",
          ],
          [
            "2",
            "Remember this setup",
            'Pick "Remember this setup", or "I missed this trade" for one you didn\'t take.',
          ],
          [
            "3",
            "Hunt watches",
            "When the chart plays it out again, you get “There’s prey out there”.",
          ],
        ].map(([n, t, d]) => (
          <li key={n} className="border-border rounded-lg border p-4">
            <span className="text-brand-ink text-[12px] font-semibold">{n}</span>
            <p className="mt-1 text-[13.5px] font-semibold">{t}</p>
            <p className="text-muted mt-1 text-[12.5px] leading-snug">{d}</p>
          </li>
        ))}
      </ol>
      <div className="mt-7 flex justify-center">
        <Link
          href="/trade"
          className="bg-brand text-brand-foreground inline-flex h-10 items-center gap-2 rounded-lg px-5 text-[13.5px] font-semibold hover:opacity-90"
        >
          <MousePointerClick className="size-4" /> Go to the chart
        </Link>
      </div>
    </div>
  );
}
