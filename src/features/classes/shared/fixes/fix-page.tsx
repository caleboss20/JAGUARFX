"use client";
/**
 * One corrected chart, to compare: the student's own version, the mentor's, or both on the same
 * candles at the same zoom. Beside it what changed in words, what each trade made, and the
 * mentor's words, some of them pinned to candles.
 *
 * The student whose trade it was compares with their own. Anyone else it was sent to sees the
 * mentor's, with their own lines on that market, and is never told whose trade it was.
 */
import { useEffect, useMemo, useState } from "react";
import { readLook } from "@/features/charting/pin-look";
import type { ReplayTrade } from "@/features/journal/replay-trade";
import { timeframesFor } from "@/features/journal/replay-timeframes";
import { useTradeCandles } from "@/features/journal/use-trade-candles";
import type { PinBoard } from "@/features/trade/components/pin-layer";
import { getDrawings, saveDrawings, type Drawing } from "@/features/trade/drawings-store";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import { resultColour, rText, shortDay } from "../components/words";
import { marketName } from "../rules/class-rules";
import { wordsOf } from "../server/class-server";
import { answerFix, chartOfTrade, openFix, peopleOfFix } from "../server/fixes-server";
import type { ReplyAnswer } from "../server/talk";
import { ReviewChart } from "../trade-view/review-chart";
import { ReplyAnswers } from "../trade-view/trade-talk";
import { LOOK_KEY } from "../trade-view/use-reply-pins";
import type { Viewer } from "../trade-view/viewer";
import { asBackdrop } from "./class-chart";
import { ChartScreen, PanelCard, Segments } from "./chart-screen";
import { changesBetween, type Fix, type Levels } from "./fix";
import { levelLines } from "./level-lines";
import { OUTCOME_TEXT, playOut } from "./play-out";

/** Enough candles for a target that is further away than the trade lasted. */
const CANDLES_AFTER = 150;

type Version = "mine" | "theirs" | "both";

/** The student's own trade, when this is about it. */
export type OwnTrade = { replay: ReplayTrade; r: number | null };

export type FixSample = { fix: Fix; drawings: Drawing[] };

export function FixPage({
  fixId,
  viewer,
  ownTrade,
  names,
  answer: firstAnswer = null,
  backHref,
  sample,
}: {
  fixId: string;
  viewer: Viewer;
  /** Finds the trade it is about, for those who may know. */
  ownTrade: (tradeId: string) => OwnTrade | null;
  /** The students by id, for the mentor. */
  names?: Map<string, string>;
  answer?: ReplyAnswer | null;
  backHref: string;
  sample?: FixSample;
}) {
  const [loaded, setLoaded] = useState<{ fix: Fix; hasLines: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const isExample = !!sample;
  useEffect(() => {
    let isGone = false;
    const load = async () => {
      const fix = sample?.fix ?? (await openFix(fixId));
      if (!fix) throw new Error("This corrected chart can't be read.");
      // Their own lines: kept with the trade, or the ones on this market now.
      const mine =
        sample?.drawings ??
        (fix.trade
          ? ((await chartOfTrade(fix.trade))?.drawings ?? [])
          : getDrawings(fix.chart.symbol));
      if (isGone) return;
      for (const [version, list] of Object.entries({
        mine,
        theirs: fix.chart.drawings,
        both: [...asBackdrop(mine), ...fix.chart.drawings],
      }))
        saveDrawings(drawingsKey(fix.id, version as Version), list);
      setLoaded({ fix, hasLines: mine.length > 0 });
      if (viewer === "student" && !isExample) void answerFix(fix.id, null).catch(() => {});
    };
    load().catch((e) => !isGone && setProblem(wordsOf(e)));
    return () => {
      isGone = true;
    };
    // `sample` is made anew with each render of the page around; its fix never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixId, viewer, isExample]);

  const own = loaded?.fix.trade ? ownTrade(loaded.fix.trade) : null;
  if (!loaded)
    return (
      <ChartScreen
        backHref={backHref}
        backLabel="Back"
        title="Corrected chart"
        note=""
        chart={
          <p className="text-muted grid h-full place-items-center text-[13px]">
            {problem ?? "Opening the chart..."}
          </p>
        }
        panel={null}
      />
    );
  return (
    <Compare
      key={loaded.fix.id}
      {...loaded}
      own={own}
      viewer={viewer}
      names={names}
      firstAnswer={firstAnswer}
      backHref={backHref}
      isExample={isExample}
    />
  );
}

/** In memory only ("view:"): looking at a chart saves nothing. */
const drawingsKey = (fixId: string, version: Version) => `view:${fixId}:${version}`;

function Compare({
  fix,
  hasLines,
  own,
  viewer,
  names,
  firstAnswer,
  backHref,
  isExample,
}: {
  fix: Fix;
  /** There are lines of the student's own to compare with. */
  hasLines: boolean;
  own: OwnTrade | null;
  viewer: Viewer;
  names?: Map<string, string>;
  firstAnswer: ReplyAnswer | null;
  backHref: string;
  isExample: boolean;
}) {
  const [version, setVersion] = useState<Version>("theirs");
  const [openNote, setOpenNote] = useState<number | null>(fix.notes.length > 0 ? 0 : null);
  const [asked, setAsked] = useState(0);
  const [savedLook] = useLocalPref<string>(LOOK_KEY, "");
  const isMentor = viewer === "mentor";
  const words = isMentor
    ? { mine: "Theirs", theirs: "Yours", both: "Both" }
    : { mine: "Mine", theirs: "Mentor's", both: "Both" };

  const facts = JSON.stringify(own?.replay);
  // Anyone who may not know whose trade it was starts from the moment it began.
  const replay = useMemo(
    (): ReplayTrade =>
      own?.replay ?? {
        symbol: fix.chart.symbol,
        side: fix.side,
        openedAt: fix.chart.until,
        closedAt: fix.chart.until,
        entry: fix.entry,
        stop: fix.stop,
        target: fix.target,
        exits: [],
      },
    // The same trade gets a new object each time the class is read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fix, facts],
  );
  const mine: Levels = replay;
  // Only a student who made the trade has levels of their own here.
  const options = [
    ...(own ? [{ id: "mine" as const, name: words.mine }] : []),
    { id: "theirs" as const, name: words.theirs },
    ...(own || hasLines ? [{ id: "both" as const, name: own ? words.both : "With my lines" }] : []),
  ];
  const lines = {
    mine: levelLines(mine),
    theirs: levelLines(fix),
    both: [...levelLines(fix), ...(own ? levelLines(mine, isMentor ? "Their" : "Your") : [])],
  }[version];

  const pins: PinBoard = {
    pins: fix.notes.map((n, i) => ({
      ...n,
      id: String(i),
      number: i + 1,
      look: readLook(savedLook),
    })),
    openId: openNote === null ? null : String(openNote),
    onOpen: (id) => {
      setOpenNote(id === null ? null : Number(id));
      setAsked((n) => n + 1);
    },
    goTo:
      openNote === null || asked === 0
        ? undefined
        : { key: `${openNote} ${asked}`, ...fix.notes[openNote] },
    isPlacing: false,
    newLook: readLook(savedLook),
    onPlace: () => {},
  };

  return (
    <ChartScreen
      backHref={backHref}
      backLabel={isMentor ? "Back to the trade" : "Back to your class"}
      title={isMentor ? "Your corrected version" : "Your mentor's corrected version"}
      note={`${marketName(fix.chart.symbol)}, sent ${shortDay(fix.madeAt)}`}
      actions={
        options.length > 1 && (
          <Segments
            label="Which version to show"
            options={options}
            value={version}
            onPick={setVersion}
          />
        )
      }
      chart={
        <ReviewChart
          tradeId={fix.id}
          trade={replay}
          drawingsFor={drawingsKey(fix.id, version)}
          startsOn={fix.chart.interval}
          candlesAfter={CANDLES_AFTER}
          lines={lines}
          showsTrade={version === "mine"}
          pins={version === "mine" ? undefined : pins}
        />
      }
      panel={
        <>
          {(fix.words || fix.notes.length > 0) && (
            <PanelCard title={isMentor ? "What you wrote" : "What your mentor wrote"}>
              {fix.words && (
                <p
                  dir="auto"
                  className="text-[13.5px] leading-relaxed break-words whitespace-pre-wrap"
                >
                  {fix.words}
                </p>
              )}
              <ol className={cn("space-y-2", fix.words && "mt-3")}>
                {fix.notes.map((n, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => {
                        if (version === "mine") setVersion("theirs");
                        pins.onOpen(String(i));
                      }}
                      className="group flex w-full items-baseline gap-2.5 text-left"
                    >
                      <span className="bg-brand tabular grid size-5 shrink-0 translate-y-1 place-items-center rounded-full text-[11px] font-bold text-white">
                        {i + 1}
                      </span>
                      <span
                        dir="auto"
                        className="text-[13.5px] leading-relaxed break-words whitespace-pre-wrap underline-offset-2 group-hover:underline"
                      >
                        {n.words}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </PanelCard>
          )}
          {!isMentor && <Answer fixId={fix.id} first={firstAnswer} isExample={isExample} />}
          <Results fix={fix} replay={replay} own={own} isMentor={isMentor} />
          <Differences fix={fix} mine={own && mine} isMentor={isMentor} />
          {own && !hasLines && (
            <p className="text-muted px-1 text-[12.5px] leading-relaxed">
              {isMentor ? "They" : "You"} had nothing drawn when this trade was made, so only the
              levels can be compared.
            </p>
          )}
          {!own && !isMentor && (
            <p className="text-muted px-1 text-[12.5px] leading-relaxed">
              A lesson from a trade in your class.
            </p>
          )}
          {isMentor && names && !isExample && <People fixId={fix.id} names={names} />}
        </>
      }
    />
  );
}

/** What both versions made, in R. */
function Results({
  fix,
  replay,
  own,
  isMentor,
}: {
  fix: Fix;
  replay: ReplayTrade;
  own: OwnTrade | null;
  isMentor: boolean;
}) {
  // Its own candles, so the answer doesn't change with the timeframe on screen.
  const lasted = (replay.closedAt ?? replay.openedAt) - replay.openedAt;
  const { bars, status } = useTradeCandles(replay, {
    interval: timeframesFor(lasted).setup.api,
    barsBefore: 2,
    barsAfter: CANDLES_AFTER,
    opensOn: "end",
  });
  const played = useMemo(() => playOut(bars, fix, replay.openedAt), [bars, fix, replay.openedAt]);
  return (
    <PanelCard title="What each one made">
      <dl className="grid grid-cols-2 gap-3">
        {own && (
          <div>
            <dt className="text-muted text-[12px]">{isMentor ? "Theirs" : "Yours"}</dt>
            <dd className="mt-0.5">
              <Made r={own.r} />
            </dd>
          </div>
        )}
        <div>
          <dt className="text-muted text-[12px]">{isMentor ? "Yours" : "This way"}</dt>
          <dd className="mt-0.5">
            {played ? <Made r={played.r} /> : <span className="text-muted">...</span>}
          </dd>
        </div>
      </dl>
      <p className="mt-2.5 text-[12.5px] font-medium">
        {played
          ? OUTCOME_TEXT[played.state]
          : status === "error"
            ? "The prices couldn't be loaded."
            : "Working it out..."}
      </p>
      <p className="text-muted mt-1.5 text-[12px] leading-relaxed">
        On the candles that really came, without costs. If one candle touched both, the stop counts.
      </p>
    </PanelCard>
  );
}

const Made = ({ r }: { r: number | null }) =>
  r === null ? (
    <span className="text-[15px] font-semibold">No result</span>
  ) : (
    <span className={cn("tabular text-[24px] leading-none font-semibold", resultColour(r))}>
      {rText(r)}
    </span>
  );

function Differences({
  fix,
  mine,
  isMentor,
}: {
  fix: Fix;
  mine: Levels | null;
  isMentor: boolean;
}) {
  const rows = changesBetween(mine ?? fix, fix);
  return (
    <PanelCard title={mine ? "What changed" : "The plan"}>
      <table className="tabular w-full text-[12.5px]">
        {mine && (
          <thead className="text-muted text-left">
            <tr>
              <th className="pb-1.5 font-normal" />
              <th className="pb-1.5 font-normal">{isMentor ? "Theirs" : "Yours"}</th>
              <th className="pb-1.5 text-right font-normal">{isMentor ? "Yours" : "Mentor's"}</th>
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((c) => (
            <tr key={c.name}>
              <th className="text-muted py-1 text-left font-normal">{c.name}</th>
              {mine && <td className="py-1">{c.mine}</td>}
              <td
                className={cn(
                  "py-1 text-right",
                  mine && !c.isSame ? "text-brand-ink font-semibold" : "font-medium",
                )}
              >
                {c.theirs}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </PanelCard>
  );
}

/** The student's two buttons. */
function Answer({
  fixId,
  first,
  isExample,
}: {
  fixId: string;
  first: ReplyAnswer | null;
  isExample: boolean;
}) {
  const [given, setGiven] = useState(first);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <section className="px-1 pb-1">
      <ReplyAnswers
        reply={{ answer: given }}
        onAnswer={async (word) => {
          try {
            if (!isExample) await answerFix(fixId, word);
            setGiven(word);
            setProblem(null);
          } catch (e) {
            setProblem(wordsOf(e));
          }
        }}
      />
      {problem && (
        <p role="alert" className="text-brand-ink mt-2 text-[12.5px] font-medium">
          {problem}
        </p>
      )}
    </section>
  );
}

/** For the mentor: who opened it, and who has a question. */
function People({ fixId, names }: { fixId: string; names: Map<string, string> }) {
  const [people, setPeople] = useState<Awaited<ReturnType<typeof peopleOfFix>> | null>(null);
  useEffect(() => {
    peopleOfFix(fixId)
      .then(setPeople)
      .catch(() => {}); // only missing from the page; the chart is what matters here
  }, [fixId]);
  if (!people) return null;
  return (
    <PanelCard title="Who it went to">
      {people.length === 0 && <p className="text-muted">Nobody has opened it yet.</p>}
      <ul className="space-y-1.5">
        {people.map((p) => (
          <li key={p.student} className="flex items-baseline justify-between gap-3">
            <bdi className="truncate">{names.get(p.student) ?? "Left the class"}</bdi>
            <span className={p.hasQuestion ? "text-brand-ink font-medium" : "text-muted"}>
              {p.hasQuestion ? "Has a question" : p.isSeen ? "Opened it" : "Not opened yet"}
            </span>
          </li>
        ))}
      </ul>
    </PanelCard>
  );
}
