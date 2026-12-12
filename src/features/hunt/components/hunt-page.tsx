"use client";
/**
 * The Hunt page: what Hunt spotted (Prey) and the setups it watches for
 * (My setups), as a list on the left and the chosen one large on the right:
 * your moment (Then) next to the chart when Hunt spotted it (Now).
 */
import { useNow } from "@/features/plan/use-now";
import {
  ArrowRight,
  ChevronDown,
  Crosshair,
  ImagePlus,
  MousePointerClick,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { intervalSpec, marketInfo } from "@/features/market/symbols";
import { confirmAction } from "@/features/trade/components/confirm-dialog";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import {
  directionLabel,
  isPicture,
  LEARN_AFTER,
  learnedMin,
  MIN_SCORE_SHAPE,
  MIN_SCORE_SWEEP,
  recordLine,
  setupRecord,
  staleReason,
  triggerText,
  type HuntMatch,
  type HuntSetup,
} from "../hunt";
import {
  HUNT_MIN_LIKELY_PREF,
  HUNT_MIN_RR_PREF,
  HUNT_POPUPS_PREF,
  HUNT_TREND_PREF,
  archiveSetup,
  removeSetup,
  renameSetup,
  setHuntOn,
  setMatchStatus,
  setSetupSessions,
  useHunt,
} from "../hunt-store";
import {
  DEFAULT_MIN_RR,
  MIN_LIKELY_CHOICES,
  MIN_RR_CHOICES,
  quietLine,
  rrLabel,
  type StopRule,
} from "../hunt";
import { higherTimeframe, STYLE_INFO, type TradeStyle } from "../timeframes";
import { huntStory, type StoryCheck } from "../hunt-story";
import { usualRiskUsd } from "./hunt-watcher";
import { useHuntStop } from "../use-hunt-stop";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { isWatched, preyTitle, watchable } from "../hunt-scan";
import { SESSION_HOURS, SESSIONS, type SessionName } from "@/features/plan/plan-rules";
import { PushAlerts } from "@/features/push/components/push-alerts";
import { useDrawings } from "@/features/trade/drawings-store";
import { HuntChart } from "./hunt-chart";
import { badSide, lastTimeMove } from "../avoid";
import { useAvoidRecord } from "../use-avoid-record";
import { PictureSetupDialog } from "./picture-setup-dialog";
import { PictureViewer } from "@/components/ui/picture-viewer";

type Tab = "prey" | "missed" | "setups";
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
export const huntItHref = (m: HuntMatch) =>
  `/trade?symbol=${encodeURIComponent(m.symbol)}&hunt=${encodeURIComponent(m.id)}`;
const sourceLabel = (s: HuntSetup) =>
  s.source === "missed" ? "Missed trade" : s.source === "picture" ? "From a picture" : "Remembered";
const fmtR = (r: number) => `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(1)}R`;

export function HuntPage() {
  const { setups, matches, on } = useHunt();
  const params = useSearchParams();
  const router = useRouter();
  const linked = params.get("match");
  const [tabRaw, setTab] = useState<Tab | null>(null);
  const [pick, setPick] = useState<string | null>(linked);
  const [adding, setAdding] = useState(false);
  const tab: Tab = tabRaw ?? (matches.length || !setups.length ? "prey" : "setups");

  const now = useNow();
  const weekMatches = matches.filter((m) => now - m.firedAt < WEEK);
  const setupOf = (m: HuntMatch) => setups.find((s) => s.id === m.setupId);
  const watched = setups.filter(isWatched);
  // Archived setups go to the bottom of the list, dimmed: kept, not watched.
  const setupList = [...setups.filter((s) => !s.archivedAt), ...setups.filter((s) => s.archivedAt)];

  // Missed prey: shadow trades that finished, on matches you didn't hunt.
  const missed = matches.filter(
    (m) => m.status !== "taken" && (m.outcome === "win" || m.outcome === "loss"),
  );
  // Setups to avoid have their own record (Has Hunt kept you out of it?), not
  // missed wins. Held-back matches were never shown to you, so you didn't miss them.
  const weekMissed = missed.filter((m) => now - m.firedAt < WEEK && !setupOf(m)?.avoid && !m.quiet);
  const missedWins = weekMissed.filter((m) => m.outcome === "win");
  const goodSkips = weekMissed.filter((m) => m.outcome === "loss");
  const tabList = tab === "missed" ? missed : matches;
  const selectedMatch =
    tab !== "setups" ? (tabList.find((m) => m.id === pick) ?? tabList[0]) : undefined;
  const selectedSetup =
    tab === "setups" ? (setups.find((s) => s.id === pick) ?? setups[0]) : undefined;

  const addButton = (
    <button
      type="button"
      onClick={() => setAdding(true)}
      className="border-border hover:bg-foreground/5 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium"
    >
      <ImagePlus className="size-4" /> Add from a picture
    </button>
  );

  return (
    <div className="space-y-4">
      <PictureSetupDialog
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={(id) => {
          setAdding(false);
          setTab("setups");
          setPick(id);
          if (linked) router.replace("/hunt");
        }}
      />
      <HuntGuide />
      {/* Watching */}
      <div className="border-border bg-surface flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3">
        {/* A plain status dot: amber while watching, grey while resting. */}
        <span
          aria-hidden
          className={cn(
            "size-2.5 shrink-0 rounded-full",
            on && watched.length ? "bg-brand" : "bg-foreground/20",
          )}
        />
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
        {addButton}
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
      {/* Alerts by push: this computer or your phone, with Jaguar closed. */}
      <PushAlerts where="laptop" className="border-border bg-surface rounded-xl border px-4 py-3" />

      <AlertSettings />

      {/* This week */}
      <dl className="border-border bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border md:grid-cols-4">
        <Stat
          label="Spotted this week"
          value={String(weekMatches.filter((m) => !m.quiet).length)}
          note={
            weekMatches.some((m) => m.quiet)
              ? `${weekMatches.filter((m) => m.quiet).length} more held back`
              : undefined
          }
        />
        <Stat
          label="You hunted"
          value={String(weekMatches.filter((m) => m.status === "taken").length)}
        />
        <Stat
          label="Missed wins"
          value={String(missedWins.length)}
          note={
            missedWins.length
              ? fmtR(missedWins.reduce((a, m) => a + (m.r ?? 0), 0)) + " left on the table"
              : "None this week"
          }
          tone={missedWins.length ? "profit" : undefined}
        />
        <Stat
          label="Good skips"
          value={String(goodSkips.length)}
          note={goodSkips.length ? "Losses you avoided" : "None this week"}
        />
      </dl>

      {/* Tabs */}
      <div className="border-border flex gap-1 border-b">
        {(
          [
            ["prey", `Prey (${matches.length})`],
            ["missed", `Missed prey (${missed.length})`],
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
        <EmptyHunt onPicture={() => setAdding(true)} />
      ) : tab !== "setups" ? (
        tabList.length === 0 ? (
          <p className="border-border text-muted rounded-xl border border-dashed p-8 text-center text-[13px]">
            {tab === "prey"
              ? "Nothing spotted yet. When the chart plays out one of your setups again, it shows up here and you get an alert, on any page."
              : "No missed prey yet. When Hunt spots a setup and you don't hunt it, Jaguar follows the trade it would have been, and shows here whether you missed a win or skipped a loss."}
          </p>
        ) : (
          <Split
            list={tabList.map((m) => {
              const s = setupOf(m);
              return (
                <Row
                  key={m.id}
                  active={m.id === selectedMatch?.id}
                  onClick={() => setPick(m.id)}
                  title={s ? preyTitle(s) : m.symbol}
                  sub={`${s?.name ?? "Deleted setup"}${m.quiet ? " \u00b7 held back" : ""}`}
                  right={
                    <>
                      {m.outcome === "win" || m.outcome === "loss" ? (
                        <OutcomeTag m={m} avoid={!!s?.avoid} />
                      ) : (
                        <span className="tabular text-[12px] font-semibold">
                          {s && isPicture(s) ? "Picture" : `${m.score}%`}
                        </span>
                      )}
                      <span className="text-muted block text-[10.5px]">{ago(m.firedAt)}</span>
                    </>
                  }
                  dim={m.status === "let-go" || m.status === "not" || !!m.quiet}
                />
              );
            })}
            detail={
              selectedMatch && <MatchDetail match={selectedMatch} setup={setupOf(selectedMatch)} />
            }
          />
        )
      ) : (
        <Split
          list={setupList.map((s) => (
            <Row
              key={s.id}
              active={s.id === selectedSetup?.id}
              onClick={() => setPick(s.id)}
              title={s.name}
              sub={`${preyTitle(s)} · ${s.archivedAt ? "Archived" : sourceLabel(s)}${s.sessions?.length ? ` · ${s.sessions.join(", ")}` : ""}`}
              dim={!!s.archivedAt}
              right={
                <span className="text-muted text-[10.5px]">
                  {new Date(s.time).toLocaleDateString(undefined, {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              }
            />
          ))}
          detail={
            selectedSetup && (
              <SetupDetail
                key={selectedSetup.id}
                setup={selectedSetup}
                matches={matches.filter((m) => m.setupId === selectedSetup.id)}
              />
            )
          }
        />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "profit";
}) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-muted text-[11.5px]">{label}</dt>
      <dd
        className={cn(
          "tabular mt-0.5 text-[20px] font-semibold tracking-tight",
          tone === "profit" && "text-profit",
        )}
      >
        {value}
      </dd>
      {note && <p className="text-muted text-[11px]">{note}</p>}
    </div>
  );
}

/** Missed win (+R, green) or good skip (a loss avoided). A setup to avoid: was the warning right? */
function OutcomeTag({ m, avoid = false }: { m: HuntMatch; avoid?: boolean }) {
  if (avoid)
    return m.outcome === "win" ? (
      <span className="text-[11.5px] font-semibold">Warning right</span>
    ) : (
      <span className="text-muted text-[11.5px] font-semibold">Would have worked</span>
    );
  if (m.status === "taken")
    return <span className="text-[11.5px] font-semibold">You hunted it</span>;
  // Held back: was holding it back right? (You never saw it, so it's not "missed".)
  if (m.quiet)
    return m.outcome === "win" ? (
      <span className="tabular text-[11.5px] font-semibold">Held back, won {fmtR(m.r ?? 0)}</span>
    ) : (
      <span className="text-muted text-[11.5px] font-semibold">Held back, rightly</span>
    );
  return m.outcome === "win" ? (
    <span className="text-profit tabular text-[12px] font-semibold">
      Missed win {fmtR(m.r ?? 0)}
    </span>
  ) : (
    <span className="text-muted text-[11.5px] font-semibold">Good skip</span>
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
      <div className="mt-2 h-80">{children}</div>
    </div>
  );
}

function MatchDetail({ match, setup }: { match: HuntMatch; setup?: HuntSetup }) {
  const [liveDrawings] = useDrawings(match.symbol);
  const [minRR] = useLocalPref<number>(HUNT_MIN_RR_PREF, DEFAULT_MIN_RR);
  if (!setup) return <p className="text-muted text-[13px]">The setup behind this was deleted.</p>;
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
          {setup.image ? "The event in your picture" : `${match.score}% alike`}
        </span>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {setup.image ? (
          <Panel label="Then: your picture" note={setup.note ?? "The example you showed Hunt"}>
            <Picture src={setup.image} />
          </Panel>
        ) : (
          <Panel
            label="Then: your moment"
            note={new Date(setup.time).toLocaleString(undefined, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          >
            <HuntChart
              key={setup.id}
              symbol={setup.symbol}
              interval={setup.interval}
              time={setup.time}
              fallback={setup.bars}
              direction={setup.direction}
              level={setup.level}
              drawings={setup.drawings ?? liveDrawings}
              className="h-full"
            />
          </Panel>
        )}
        <Panel label="Now: when Hunt spotted it" note={name}>
          <HuntChart
            key={match.id}
            symbol={match.symbol}
            interval={match.interval}
            time={match.time}
            fallback={match.bars}
            direction={setup.direction}
            level={match.level}
            levels={{ entry: match.entry, stop: match.stop, target: match.target }}
            drawings={liveDrawings}
            className="h-full"
          />
        </Panel>
      </div>
      <p className="mt-3 text-[12.5px]">
        Your trade: <b>{directionLabel(setup.direction)}</b>
      </p>
      <StoryPanel match={match} setup={setup} minRR={minRR} />
      {match.quiet && (
        <p className="text-muted mt-2 text-[12.5px]">
          {quietLine(match.quietWhy, {
            minRR,
            higherLabel: match.higher?.label,
            sessions: setup.sessions,
          }) ?? "Held back: no alert was shown."}
        </p>
      )}
      {(match.outcome === "win" || match.outcome === "loss") && (
        <p className="border-border mt-3 rounded-lg border px-3 py-2 text-[12.5px]">
          {setup?.avoid ? (
            match.outcome === "win" ? (
              <>
                <b>The warning was right.</b> Price did what it did last time, so the{" "}
                {setup.direction === "short" ? "long" : "short"} you lost on before would have lost
                again.
              </>
            ) : (
              <>
                <b>This time it would have worked.</b> Price went your old way. One case
                doesn&apos;t make a rule: Has Hunt kept you out of it, on the setup, keeps the
                score.
              </>
            )
          ) : match.quiet ? (
            match.outcome === "win" ? (
              <>
                <b>Held back, but it would have won {fmtR(match.r ?? 0)}.</b> If this happens often,
                your alert settings may be too strict for this setup.
              </>
            ) : (
              <>
                <b>Held back, rightly.</b> Price would have hit the stop first: the filter kept you
                out of a loss.
              </>
            )
          ) : match.status === "taken" ? (
            <>
              You hunted this one. The plan Hunt filled in would have{" "}
              {match.outcome === "win" ? "reached its target" : "hit its stop"}.
            </>
          ) : match.outcome === "win" ? (
            <>
              <b className="text-profit">Missed win {fmtR(match.r ?? 0)}.</b> You didn&apos;t take
              it, and price went on to reach the target Hunt would have set. Next time this setup
              appears, look closely.
            </>
          ) : (
            <>
              <b>Good skip.</b> You didn&apos;t take it, and price would have hit the stop first: a
              loss you avoided.
            </>
          )}
        </p>
      )}
      <div className="border-border mt-5 flex flex-wrap items-center gap-2 border-t pt-4">
        {!setup?.avoid && (
          <Link
            href={huntItHref(match)}
            title="Opens the chart with the order ready: direction, stop and target. You still press Place."
            className="bg-brand text-brand-foreground inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-[13px] font-semibold hover:opacity-90"
          >
            <Crosshair className="size-4" /> Hunt it
          </Link>
        )}
        <Link
          href={tradeHref(match.symbol)}
          className="border-border hover:bg-foreground/5 inline-flex h-9 items-center gap-1.5 rounded-md border px-3.5 text-[13px] font-medium"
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
        Hunt it fills in the order for you; nothing is sent until you press Place. Whether to trade
        is always your call.
      </p>
    </div>
  );
}

function SetupDetail({ setup, matches }: { setup: HuntSetup; matches: HuntMatch[] }) {
  const spotted = matches.length;
  const record = setupRecord(matches);
  const line = recordLine(record);
  const base = setup.trigger === "shape" ? MIN_SCORE_SHAPE : MIN_SCORE_SWEEP;
  const learned = learnedMin(setup, matches);
  const [liveDrawings] = useDrawings(setup.symbol);
  const [name, setName] = useState(setup.name);
  const trigger = triggerText(setup.trigger);
  const picture = isPicture(setup);
  const avoided = useAvoidRecord(setup, matches);
  const moved = setup.avoid ? lastTimeMove(setup) : null;
  const now = useNow();
  const stale = staleReason(setup, matches, now);
  return (
    <div>
      {setup.archivedAt && (
        <p className="border-border text-muted mb-3 rounded-lg border px-3 py-2 text-[12.5px]">
          Archived: Hunt doesn&apos;t watch for it. Its record is kept.{" "}
          <button
            type="button"
            onClick={() => archiveSetup(setup.id, false)}
            className="text-foreground font-medium underline underline-offset-2"
          >
            Watch it again
          </button>
        </p>
      )}
      {stale && (
        <p className="border-border mb-3 rounded-lg border px-3 py-2 text-[12.5px]">
          <b>Worth archiving?</b> {stale} Archiving stops the alerts and keeps its record; you can
          bring it back any time.{" "}
          <button
            type="button"
            onClick={() => archiveSetup(setup.id, true)}
            className="font-medium underline underline-offset-2"
          >
            Archive it
          </button>
        </p>
      )}
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => renameSetup(setup.id, name)}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        aria-label="Setup name"
        className="hover:border-border focus:border-brand -ml-1.5 w-full rounded-md border border-transparent px-1.5 py-0.5 text-[18px] font-semibold tracking-tight outline-none"
      />
      <p className="text-muted mt-0.5 text-[12px]">
        {preyTitle(setup)} ·{" "}
        {setup.avoid
          ? `A setup to avoid: you lost a ${badSide(setup) === "buy" ? "long" : "short"}`
          : setup.source === "missed"
            ? "A trade you missed"
            : picture
              ? "From a picture"
              : "Remembered"}{" "}
        {!setup.avoid && `· ${directionLabel(setup.direction)}`}
      </p>
      <div className="mt-4">
        {setup.image ? (
          <Panel label="Your picture" note={setup.note ?? "The example you showed Hunt"}>
            <Picture src={setup.image} />
          </Panel>
        ) : (
          <Panel label="Your moment" note="Press Play to watch what happened next">
            <HuntChart
              symbol={setup.symbol}
              interval={setup.interval}
              time={setup.time}
              fallback={setup.bars}
              direction={setup.direction}
              level={setup.level}
              drawings={setup.drawings ?? liveDrawings}
              className="h-full"
            />
          </Panel>
        )}
      </div>
      {avoided && (
        <div className="mt-4">
          <p className="text-[13px] font-semibold">Has Hunt kept you out of it?</p>
          <p className="text-muted mt-0.5 text-[12px]">
            {moved !== null &&
              `Last time, after you lost, price went ${moved}% ${setup.direction === "short" ? "down" : "up"}. `}
            Each warning is checked two ways: did price do the same again, and did you stay out.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-[12.5px] sm:grid-cols-4">
            <div>
              <dt className="text-muted">Warnings right</dt>
              <dd className="tabular mt-0.5 text-[18px] font-semibold">
                {avoided.accuracy === undefined ? "-" : `${Math.round(avoided.accuracy * 100)}%`}
              </dd>
              <dd className="text-muted text-[11px]">
                {avoided.decided
                  ? `${avoided.right} of ${avoided.decided} decided`
                  : `${avoided.warnings} warning${avoided.warnings === 1 ? "" : "s"}, none decided yet`}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Losses dodged</dt>
              <dd className="tabular mt-0.5 text-[18px] font-semibold">{avoided.saved}</dd>
              <dd className="text-muted text-[11px]">You listened, and it would have lost</dd>
            </div>
            <div>
              <dt className="text-muted">Traded it anyway, lost</dt>
              <dd className="tabular mt-0.5 text-[18px] font-semibold">{avoided.lostAnyway}</dd>
              <dd className="text-muted text-[11px]">
                {avoided.lostAnyway ? `$${avoided.lostUsd.toFixed(2)} lost` : "None so far"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Would have worked</dt>
              <dd className="tabular mt-0.5 text-[18px] font-semibold">{avoided.missedWin}</dd>
              <dd className="text-muted text-[11px]">Times the warning was wrong</dd>
            </div>
          </dl>
        </div>
      )}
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
              : picture
                ? `You ${setup.direction === "short" ? "sell" : "buy"} after it.`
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
      <div className="border-border mt-4 rounded-lg border px-3 py-2.5 text-[12.5px] leading-relaxed">
        <p className="font-semibold">What Hunt has learned</p>
        <p className="mt-0.5">
          {line
            ? `Its record so far: ${line}.`
            : "No results yet. Each time Hunt spots this setup, it follows the trade to its target or stop."}
        </p>
        <p className="text-muted mt-0.5">
          {picture
            ? "Picture setups are matched on the event alone (there are no candles to compare), so tell Hunt after each alert whether it was really the same."
            : learned > base
              ? `Its weaker lookalikes did worse, so Hunt now waits for ${learned}% alike (normally ${base}%).`
              : learned < base
                ? `Every result has been good, so Hunt now also shows ${learned}% alike (normally ${base}%).`
                : `Hunt needs ${base}% alike. After ${LEARN_AFTER} results or answers to "Is it the same setup?", it tunes this to what works for this setup.`}
        </p>
      </div>
      {!setup.avoid && <SessionPicker setup={setup} />}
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
        {!setup.archivedAt && (
          <button
            type="button"
            onClick={() => archiveSetup(setup.id, true)}
            className="border-border hover:bg-foreground/5 inline-flex h-9 items-center gap-1.5 rounded-md border px-3.5 text-[13px] font-medium"
          >
            Archive
          </button>
        )}
        <button
          type="button"
          onClick={async () => {
            const ok = await confirmAction({
              title: `Delete "${setup.name}"?`,
              body: (
                <>
                  Hunt stops watching for it, and what it spotted for this setup goes too. To keep
                  its record, archive it instead.
                </>
              ),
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

/** UTC hours shown in your own time, e.g. "08:00-17:00". */
function localHours([from, to]: [number, number]) {
  const at = (h: number) =>
    new Date(Date.UTC(2026, 0, 5, h)).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
  return `${at(from)}-${at(to)}`;
}

/**
 * Which sessions this setup alerts in. Many setups only work in one session
 * (a London open sweep); outside them a match is kept quietly, never lost.
 */
function SessionPicker({ setup }: { setup: HuntSetup }) {
  const chosen = setup.sessions ?? [];
  const toggle = (s: SessionName) =>
    setSetupSessions(
      setup.id,
      chosen.includes(s)
        ? chosen.filter((x) => x !== s)
        : SESSIONS.filter((x) => x === s || chosen.includes(x)),
    );
  return (
    <div className="mt-4 text-[12.5px]">
      <p className="font-semibold">When it works</p>
      <p className="text-muted mt-0.5">
        Pick the sessions this setup works in. Outside them, Hunt keeps the match quietly, with no
        alert. None picked: any time.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Sessions">
        {SESSIONS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={chosen.includes(s)}
            onClick={() => toggle(s)}
            className={cn(
              "h-8 rounded-md border px-2.5 text-[12px] font-medium transition-colors",
              chosen.includes(s)
                ? "border-brand bg-brand text-white"
                : "border-border hover:bg-foreground/5",
            )}
          >
            {s}{" "}
            <span className="tabular font-normal opacity-80">{localHours(SESSION_HOURS[s])}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function EmptyHunt({ onPicture }: { onPicture: () => void }) {
  return (
    <div className="border-border bg-surface rounded-xl border p-8 md:p-10">
      <div className="mx-auto max-w-xl text-center">
        <h2 className="text-[20px] font-semibold tracking-tight">Show Jaguar your first setup</h2>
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
            'Pick "Remember this setup", or "I missed a long / a short" for one you didn\'t take.',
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
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <Link
          href="/trade"
          className="bg-brand text-brand-foreground inline-flex h-10 items-center gap-2 rounded-lg px-5 text-[13.5px] font-semibold hover:opacity-90"
        >
          <MousePointerClick className="size-4" /> Go to the chart
        </Link>
        <button
          type="button"
          onClick={onPicture}
          className="border-border hover:bg-foreground/5 inline-flex h-10 items-center gap-2 rounded-lg border px-5 text-[13.5px] font-medium"
        >
          <ImagePlus className="size-4" /> Or add one from a picture
        </button>
      </div>
    </div>
  );
}

/** "How Hunt works": the whole flow in plain words, for traders new to it. */
function HuntGuide() {
  const [open, setOpen] = useLocalPref<boolean>("jaguar-hunt-guide-open", true);
  const steps: [string, string, string][] = [
    [
      "1",
      "Show Hunt a setup",
      "On the Trade chart, right-click the candle where your setup happened and pick \u201cRemember this setup\u201d. Missed one? Pick \u201cI missed a long\u201d or \u201cI missed a short\u201d. From the Journal, any trade has \u201cRemember this setup\u201d too. Have a screenshot of an example? Use \u201cAdd from a picture\u201d.",
    ],
    [
      "2",
      "Hunt watches for you",
      "While Jaguar is open (any page), Hunt checks every closed candle on that market and timeframe. Turn it off any time with the switch below.",
    ],
    [
      "3",
      "There\u2019s prey out there",
      "When the chart plays your setup out again, you hear an alarm and see your moment (Then) next to the chart right now (Now). Click anywhere in Jaguar once after opening it, so the browser lets the sound play.",
    ],
    [
      "4",
      "Hunt it, or let it go",
      "Hunt it opens the chart with the order ready: your direction, a stop just beyond the last candles, and a target at least 2x the risk. Check it and press Place, or change anything. Not this time? Let it go.",
    ],
    [
      "5",
      "Learn from what you missed",
      "Every setup you don\u2019t take is followed quietly. Missed prey shows the wins you left and the losses you dodged, so you learn which of your setups to trust.",
    ],
  ];
  return (
    <section className="border-border bg-surface rounded-xl border">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
      >
        <span className="text-[13.5px] font-semibold">How Hunt works</span>
        <span className="text-muted text-[12px]">5 steps, 1 minute to read</span>
        <ChevronDown
          className={cn("text-muted ml-auto size-4 transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="border-border border-t px-4 pt-3 pb-4">
          <ol className="grid gap-3 md:grid-cols-5">
            {steps.map(([n, t, d]) => (
              <li key={n}>
                <span className="bg-brand grid size-6 place-items-center rounded-full text-[11.5px] font-semibold text-white">
                  {n}
                </span>
                <p className="mt-2 text-[13px] font-semibold">{t}</p>
                <p className="text-muted mt-1 text-[12px] leading-snug">{d}</p>
              </li>
            ))}
          </ol>
          <dl className="border-border mt-4 grid gap-x-6 gap-y-2 border-t pt-3 text-[12px] md:grid-cols-3">
            <div>
              <dt className="font-semibold">Liquidity sweep</dt>
              <dd className="text-muted">
                Price pokes past a recent high or low, then closes back inside: stops were taken,
                and price often turns.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">% alike</dt>
              <dd className="text-muted">
                How closely the last 30 candles match your moment, whatever the price level.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">R</dt>
              <dd className="text-muted">
                Your risk on a trade. +2R means it made twice what you risked; a stop is −1R.
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}

/** Your screenshot, fitted in the panel; click to open it full size. */
function Picture({ src }: { src: string }) {
  const [big, setBig] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setBig(true)}
        aria-label="Open the picture full size"
        className="block h-full w-full"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL */}
        <img src={src} alt="Your setup" className="h-full w-full rounded-md object-contain" />
      </button>
      {big && (
        <PictureViewer
          pictures={[src]}
          index={0}
          onIndex={() => {}}
          onClose={() => setBig(false)}
        />
      )}
    </>
  );
}

/**
 * When Hunt interrupts you: only for setups that went far enough last time
 * (your minimum reward-to-risk), and, if you choose, only for setups whose
 * record has proved itself. Other matches are still kept on this page.
 */
function AlertSettings() {
  const [minRR, setMinRR] = useLocalPref<number>(HUNT_MIN_RR_PREF, DEFAULT_MIN_RR);
  const [minLikely, setMinLikely] = useLocalPref<number>(HUNT_MIN_LIKELY_PREF, 0);
  const [checkTrend, setCheckTrend] = useLocalPref<boolean>(HUNT_TREND_PREF, true);
  const [popups, setPopups] = useLocalPref<boolean>(HUNT_POPUPS_PREF, true);
  const select = "border-border bg-surface h-7 rounded-md border px-1.5 text-[12px]";
  return (
    <div className="border-border bg-surface space-y-2.5 rounded-xl border p-4 text-[13px]">
      <label className="border-border flex cursor-pointer items-start gap-2 border-b pb-2.5">
        <input
          type="checkbox"
          checked={popups}
          onChange={(e) => setPopups(e.target.checked)}
          className="accent-brand mt-0.5 size-4"
        />
        <span className="min-w-0 flex-1">
          <span className="font-medium">Pop-ups and sound when Hunt spots a setup</span>
          <span className="text-muted block text-[12px]">
            Off: Hunt still watches and keeps every match here and on the chart&apos;s eye, without
            interrupting you. To stop watching altogether, use the switch at the top.
          </span>
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="hunt-min-rr" className="min-w-0 flex-1">
          <span className="font-medium">Alert me when last time went at least</span>
          <span className="text-muted block text-[12px]">
            Measured from your moment to your stop (set below), after the spread. Smaller matches
            are kept here quietly, with no sound or pop-up.
          </span>
        </label>
        <select
          id="hunt-min-rr"
          value={minRR}
          onChange={(e) => setMinRR(Number(e.target.value))}
          className={select}
        >
          {MIN_RR_CHOICES.map((r) => (
            <option key={r} value={r}>
              {r === 0 ? "Any match" : rrLabel(r)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="hunt-min-likely" className="min-w-0 flex-1">
          <span className="font-medium">Only setups that have proved themselves</span>
          <span className="text-muted block text-[12px]">
            Hunt follows each alert like a trade. The more often a setup plays out, the surer it
            gets: 10 wins out of 10 is &ldquo;likely at least 72%&rdquo;. No setup is ever a
            guarantee.
          </span>
        </label>
        <select
          id="hunt-min-likely"
          value={minLikely}
          onChange={(e) => setMinLikely(Number(e.target.value))}
          className={select}
        >
          {MIN_LIKELY_CHOICES.map((p) => (
            <option key={p} value={p}>
              {p === 0 ? "Off" : `Likely ${Math.round(p * 100)}%+`}
            </option>
          ))}
        </select>
      </div>
      <div className="border-border space-y-2 border-t pt-2.5">
        <label className="flex cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            checked={checkTrend}
            onChange={(e) => setCheckTrend(e.target.checked)}
            className="accent-brand mt-0.5 size-4"
          />
          <span className="min-w-0 flex-1">
            <span className="font-medium">Check the bigger timeframe first</span>
            <span className="text-muted block text-[12px]">
              A buy while the bigger trend falls, or a sell while it rises, is kept quietly. A
              sideways trend never holds an alert back.
            </span>
          </span>
        </label>
        <TimeframeRules />
      </div>
      <StopSetting />
    </div>
  );
}

/** Example timeframe per style, to show what each is checked against. */
const STYLE_EXAMPLE: Record<TradeStyle, string> = { scalp: "5m", day: "15m", swing: "4h" };

/**
 * Each setup gets the rules of its own timeframe, so scalps, day trades and
 * swings work side by side with nothing to choose.
 */
function TimeframeRules() {
  return (
    <div className="text-[12px]">
      <p className="text-muted">
        Each setup follows the rules of its own timeframe, so scalps, day trades and swings work
        side by side:
      </p>
      <table className="mt-1.5 w-full text-left">
        <thead className="text-muted">
          <tr>
            <th className="py-1 pr-3 font-normal">Setup on</th>
            <th className="py-1 pr-3 font-normal">Treated as</th>
            <th className="py-1 pr-3 font-normal">Checked against</th>
            <th className="py-1 font-normal">Last time measured over</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(STYLE_INFO) as TradeStyle[]).map((style) => {
            const info = STYLE_INFO[style];
            const example = STYLE_EXAMPLE[style];
            const higher = intervalSpec(higherTimeframe(example) ?? "")?.label;
            return (
              <tr key={style} className="border-border border-t">
                <td className="py-1 pr-3">{info.timeframes}</td>
                <td className="py-1 pr-3 font-medium">{info.label}</td>
                <td className="py-1 pr-3">
                  {higher ? `e.g. ${example} against ${higher}` : "None"}
                </td>
                <td className="tabular py-1">{info.measure} candles</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** How each check reads: a word, not an icon or a colour alone. */
const CHECK_WORD: Record<StoryCheck["state"], { word: string; className: string }> = {
  ok: { word: "Yes", className: "text-foreground" },
  careful: { word: "Careful", className: "text-brand" },
  unknown: { word: "Unknown", className: "text-muted" },
};

/**
 * The story behind a match (hunt-story.ts): what happened last time, what is
 * happening now, the plan, and a short check, so you understand the setup
 * before deciding, not just compare two pictures.
 */
function StoryPanel({
  match,
  setup,
  minRR,
}: {
  match: HuntMatch;
  setup: HuntSetup;
  minRR: number;
}) {
  const { settings: stop } = useHuntStop();
  const { matches } = useHunt();
  const account = usePaperAccount();
  // The record as it stood when Hunt spotted this one.
  const record = setupRecord(
    matches.filter((m) => m.setupId === setup.id && m.id !== match.id && m.firedAt < match.firedAt),
  );
  const story = huntStory({
    setup,
    match,
    record,
    riskUsd: usualRiskUsd(account.balance, account.startingBalance),
    stop,
    minRR,
  });
  const section = (title: string, lines: string[]) =>
    lines.length > 0 && (
      <section>
        <h3 className="text-[12px] font-semibold tracking-wide uppercase">{title}</h3>
        <div className="mt-1 space-y-1 text-[12.5px] leading-relaxed">
          {lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      </section>
    );
  return (
    <div className="border-border mt-3 rounded-xl border p-4">
      <div className="grid gap-4 md:grid-cols-2">
        {section("What happened last time", story.then)}
        {section("What is happening now", story.now)}
        {section("The plan if you go in", story.plan)}
        <section>
          <h3 className="text-[12px] font-semibold tracking-wide uppercase">Before you go in</h3>
          <ul className="mt-1 space-y-1 text-[12.5px] leading-relaxed">
            {story.checks.map((c) => (
              <li key={c.text} className="flex gap-2">
                <span className={cn("w-14 shrink-0 font-semibold", CHECK_WORD[c.state].className)}>
                  {CHECK_WORD[c.state].word}
                </span>
                <span>{c.text}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="border-border mt-4 border-t pt-3 text-[12.5px] font-medium">{story.summary}</p>
    </div>
  );
}

/** The stop choices, in plain words. */
const STOP_CHOICES: { value: StopRule; label: string; hint: string }[] = [
  {
    value: "wick",
    label: "Beyond the sweep wick",
    hint: "Just past the wick that took the stops (or your candle's wick). If price goes back past it, the idea is wrong. Tight: bigger R, stopped more often.",
  },
  {
    value: "swing",
    label: "Beyond the last swing",
    hint: "Past the lowest low (or highest high) of the last 10 candles. Wider: smaller R, survives more noise.",
  },
  {
    value: "fixed",
    label: "A fixed distance",
    hint: "The same distance every time: pips on forex and gold, a % on crypto.",
  },
];

/**
 * Where Hunt puts the stop. Reward-to-risk only means something next to a
 * stop, so this one choice is used everywhere: last time's R, your minimum,
 * the plan Hunt fills in, and the dollar amounts. The spread is always counted.
 */
function StopSetting() {
  const { settings, setRule, setPips, setPct } = useHuntStop();
  const choice = STOP_CHOICES.find((c) => c.value === settings.rule)!;
  const num = "border-border bg-surface tabular h-7 w-16 rounded-md border px-1.5 text-[12px]";
  return (
    <div className="border-border space-y-2 border-t pt-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="hunt-stop-rule" className="min-w-0 flex-1">
          <span className="font-medium">Where your stop goes</span>
          <span className="text-muted block text-[12px]">
            {choice.hint} Every R, your minimum and the plan use this stop, after the spread.
          </span>
        </label>
        <select
          id="hunt-stop-rule"
          value={settings.rule}
          onChange={(e) => setRule(e.target.value)}
          className="border-border bg-surface h-7 rounded-md border px-1.5 text-[12px]"
        >
          {STOP_CHOICES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      {settings.rule === "fixed" && (
        <div className="flex flex-wrap items-center gap-3 text-[12px]">
          <label className="flex items-center gap-1.5">
            Forex and gold
            <input
              type="number"
              min={1}
              step={1}
              value={settings.pips}
              onChange={(e) => Number(e.target.value) > 0 && setPips(Number(e.target.value))}
              className={num}
            />
            pips
          </label>
          <label className="flex items-center gap-1.5">
            Crypto
            <input
              type="number"
              min={0.05}
              step={0.05}
              value={settings.pct}
              onChange={(e) => Number(e.target.value) > 0 && setPct(Number(e.target.value))}
              className={num}
            />
            %
          </label>
        </div>
      )}
    </div>
  );
}
