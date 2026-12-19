"use client";
/**
 * Where a mentor makes the corrected version of a student's closed trade. It opens as a copy: the
 * student's own lines, entry, stop and target. The mentor draws with the normal tools, drags the
 * levels, pins notes to candles, writes what they like, and sends it to that student, to a few, or
 * to the whole class. Until then it is a draft in this browser and nobody else sees it.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { AskDialog } from "@/components/ui/ask-dialog";
import type { ReplayTrade } from "@/features/journal/replay-trade";
import { timeframesFor } from "@/features/journal/replay-timeframes";
import type { PinBoard } from "@/features/trade/components/pin-layer";
import { getDrawings, saveDrawings, type Drawing } from "@/features/trade/drawings-store";
import { priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Pill, TextArea } from "../../shared/components/form-field";
import { tradeText } from "../../shared/components/words";
import { ChartScreen, PanelCard, Segments } from "../../shared/fixes/chart-screen";
import { fixProblem, isStop, isTarget, MOST, turned, type Levels } from "../../shared/fixes/fix";
import { levelLines } from "../../shared/fixes/level-lines";
import type { Student } from "../../shared/rules/class-rules";
import type { StudentTrade } from "../../shared/rules/trade-rules";
import { typedNumber } from "../../shared/rules/class-text";
import { wordsOf } from "../../shared/server/class-server";
import { chartOfTrade, sendFix, type Receivers } from "../../shared/server/fixes-server";
import { LookPicker } from "../../shared/trade-view/look-picker";
import { ReviewChart } from "../../shared/trade-view/review-chart";
import { usePinLook } from "../../shared/trade-view/use-reply-pins";
import { fixDrawingsKey, useFixDraft } from "../use-fix-draft";

export function FixEditor({
  trade,
  replay,
  student,
  students,
  example,
  sampleDrawings,
  backHref,
}: {
  trade: StudentTrade;
  replay: ReplayTrade;
  student: Student;
  /** Everyone in the class, to send it to more than one. */
  students: Student[];
  example: boolean;
  /** What the example student had drawn. */
  sampleDrawings?: Drawing[];
  backHref: string;
}) {
  const { draft, isStarted, set, clear } = useFixDraft(trade.id, replay);
  const [problem, setProblem] = useState<string | null>(null);
  /** Sent and on the way back, so no new draft starts. */
  const [isDone, setDone] = useState(false);

  // ---- The first time: a copy of what the student drew, with what the mentor drew on it ----
  useEffect(() => {
    if (isStarted || isDone) return;
    let isGone = false;
    const start = async () => {
      const theirs = sampleDrawings ?? (await chartOfTrade(trade.id))?.drawings ?? [];
      if (isGone) return;
      saveDrawings(fixDrawingsKey(trade.id), [...theirs, ...getDrawings(`review-${trade.id}`)]);
      set({});
    };
    start().catch((e) => !isGone && setProblem(wordsOf(e)));
    return () => {
      isGone = true;
    };
    // Once for each trade; `set` is a new function every time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trade.id, isStarted, isDone]);

  if (!isStarted)
    return (
      <ChartScreen
        backHref={backHref}
        backLabel="Back to the trade"
        title="Corrected version"
        note={tradeText(trade)}
        chart={
          <p className="text-muted grid h-full place-items-center text-[13px]">
            {problem ?? (isDone ? "Sent." : "Copying their chart...")}
          </p>
        }
        panel={null}
      />
    );
  return (
    <Editor
      {...{ trade, replay, student, students, example, backHref, draft, set }}
      onSent={() => {
        setDone(true);
        clear();
      }}
    />
  );
}

type Draft = ReturnType<typeof useFixDraft>;

function Editor({
  trade,
  replay,
  student,
  students,
  example,
  backHref,
  draft,
  set,
  onSent,
}: {
  trade: StudentTrade;
  replay: ReplayTrade;
  student: Student;
  students: Student[];
  example: boolean;
  backHref: string;
  draft: Draft["draft"];
  set: Draft["set"];
  onSent: () => void;
}) {
  const router = useRouter();
  const { look, setLook } = usePinLook();
  const lasted = (replay.closedAt ?? replay.openedAt) - replay.openedAt;
  const [interval, setInterval] = useState(timeframesFor(lasted).setup.api as string);
  const [isPlacing, setPlacing] = useState(false);
  const [openNote, setOpenNote] = useState<number | null>(null);
  const [to, setTo] = useState<"one" | "some" | "all">("one");
  const [picked, setPicked] = useState<string[]>([student.id]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [isSent, setSent] = useState(false);
  const asking = useRef<HTMLDialogElement>(null);
  const first = student.name.split(" ")[0];

  const { notes } = draft;
  const setNote = (i: number, words: string) =>
    set({ notes: notes.map((n, j) => (j === i ? { ...n, words } : n)) });
  const pins: PinBoard = {
    pins: notes.map((n, i) => ({
      ...n,
      id: String(i),
      number: i + 1,
      words: n.words || "Write this note beside the chart",
      look,
    })),
    openId: openNote === null ? null : String(openNote),
    onOpen: (id) => setOpenNote(id === null ? null : Number(id)),
    isPlacing,
    newLook: look,
    onPlace: (spot) => {
      setPlacing(false);
      if (!spot) return;
      set({ notes: [...notes, { ...spot, words: "" }] });
      setOpenNote(notes.length);
    },
  };

  /** A level that was dragged or typed. One on the wrong side of the entry stays where it was. */
  const move = (level: "entry" | "stop" | "target", price: number | null) => {
    if (price === null) return level === "entry" ? undefined : set({ [level]: null });
    if (level === "stop" && !isStop(draft, price)) return;
    if (level === "target" && !isTarget(draft, price)) return;
    set({ [level]: price });
  };

  const receivers: Receivers = to === "all" ? null : to === "one" ? [student.id] : picked;
  const toWhom =
    receivers === null
      ? "the whole class"
      : receivers.length === 1
        ? (students.find((s) => s.id === receivers[0])?.name ?? "one student")
        : `${receivers.length} students`;
  const ask = () => {
    const found =
      fixProblem(draft) ?? (receivers?.length === 0 ? "Pick at least one student." : null);
    setProblem(found);
    if (!found) asking.current?.showModal();
  };
  const send = async () => {
    setBusy(true);
    try {
      const refused = example
        ? null
        : await sendFix(
            draft.id,
            trade.id,
            draft,
            {
              symbol: trade.symbol,
              interval,
              // In a corrected chart: the moment the trade began.
              until: trade.openedAt,
              drawings: getDrawings(fixDrawingsKey(trade.id)),
            },
            receivers,
          );
      setProblem(refused);
      if (!refused) {
        setSent(true);
        onSent();
        router.push(backHref);
      }
    } catch (e) {
      setProblem(wordsOf(e)); // and the draft stays
    }
    setBusy(false);
  };

  return (
    <ChartScreen
      backHref={backHref}
      backLabel="Back to the trade. Your draft is kept"
      title={`Corrected version for ${first}`}
      note={`${tradeText(trade)}. Only you see this until you send it.`}
      chart={
        <ReviewChart
          tradeId={trade.id}
          trade={replay}
          drawingsFor={fixDrawingsKey(trade.id)}
          onTimeframe={setInterval}
          lines={levelLines(draft, undefined, move)}
          showsTrade={false}
          pins={pins}
        />
      }
      panel={
        <>
          <PanelCard title="The better trade">
            <Segments
              label="Direction"
              options={[
                { id: "buy", name: "Buy" },
                { id: "sell", name: "Sell" },
              ]}
              value={draft.side}
              onPick={(side) => side !== draft.side && set(turned(draft))}
            />
            <div className="mt-3 grid grid-cols-3 gap-2">
              <PriceBox name="Entry" price={draft.entry} onSet={(p) => move("entry", p)} />
              <PriceBox name="Stop" price={draft.stop} onSet={(p) => move("stop", p)} />
              <PriceBox name="Target" price={draft.target} onSet={(p) => move("target", p)} />
            </div>
            <p className="text-muted mt-2.5 text-[12px] leading-relaxed">
              Or drag the lines on the chart. Draw anything else with the tools on the left.
            </p>
          </PanelCard>

          <PanelCard title="Notes on the chart">
            <ol className="space-y-3">
              {notes.map((n, i) => (
                <li key={i} className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenNote(i)}
                    aria-label={`Show note ${i + 1} on the chart`}
                    className="bg-brand tabular mt-1.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
                  >
                    {i + 1}
                  </button>
                  <div className="min-w-0 flex-1">
                    <textarea
                      aria-label={`Note ${i + 1}`}
                      dir="auto"
                      rows={2}
                      maxLength={MOST.note}
                      autoFocus={openNote === i && !n.words}
                      value={n.words}
                      onChange={(e) => setNote(i, e.target.value)}
                      placeholder="Why here?"
                      className="border-border bg-surface focus:border-brand w-full resize-none rounded-lg border px-3 py-2 text-[13.5px] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        set({ notes: notes.filter((_, j) => j !== i) });
                        setOpenNote(null);
                      }}
                      className="text-muted hover:text-foreground text-[12px] font-medium underline underline-offset-2"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            {notes.length < MOST.notes && (
              <Button
                variant="secondary"
                className={cn("h-9", notes.length > 0 && "mt-3")}
                disabled={isPlacing}
                onClick={() => {
                  setOpenNote(null);
                  setPlacing(true);
                }}
              >
                {isPlacing ? "Now click the candle" : "Pin a note to a candle"}
              </Button>
            )}
            {(isPlacing || notes.length > 0) && <LookPicker look={look} onPick={setLook} />}
          </PanelCard>

          <section className="bg-surface-raised rounded-xl p-4">
            <TextArea
              id="fix-words"
              label="Say it in your own words"
              placeholder="What was good, and what you would do"
              rows={4}
              maxLength={MOST.words}
              value={draft.words}
              onChange={(e) => set({ words: e.target.value })}
            />
          </section>

          <PanelCard title="Send it to">
            <div className="flex flex-wrap gap-2">
              <Pill on={to === "one"} onClick={() => setTo("one")}>
                Only {first}
              </Pill>
              {students.length > 1 && (
                <Pill on={to === "some"} onClick={() => setTo("some")}>
                  Choose students
                </Pill>
              )}
              <Pill on={to === "all"} onClick={() => setTo("all")}>
                Whole class
              </Pill>
            </div>
            {to === "some" && (
              <ul className="mt-3 max-h-48 space-y-1 overflow-y-auto">
                {students.map((s) => (
                  <li key={s.id}>
                    <label className="hover:bg-foreground/5 flex items-center gap-2.5 rounded-lg px-2 py-1.5">
                      <input
                        type="checkbox"
                        checked={picked.includes(s.id)}
                        onChange={(e) =>
                          setPicked(
                            e.target.checked
                              ? [...picked, s.id]
                              : picked.filter((id) => id !== s.id),
                          )
                        }
                        className="accent-brand size-4"
                      />
                      <bdi className="truncate">{s.name}</bdi>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {to !== "one" && (
              <p className="text-muted mt-3 text-[12px] leading-relaxed">
                The others aren&apos;t told whose trade this was, so leave the name out of your
                words.
              </p>
            )}
            {problem && (
              <p role="alert" className="text-brand-ink mt-3 text-[12.5px] font-medium">
                {problem}
              </p>
            )}
            <Button
              className="mt-4 h-11 w-full font-semibold"
              disabled={busy || isSent}
              onClick={ask}
            >
              {busy ? "Sending..." : "Send"}
            </Button>
            {example && (
              <p className="text-muted mt-2 text-[12px]">
                This is the example class: try it, nothing is sent.
              </p>
            )}
          </PanelCard>
          <AskDialog
            ref={asking}
            title={`Send this to ${toWhom}?`}
            text="They can open it at once. You can take it back later."
            yes="Send it"
            no="Not yet"
            onYes={() => void send()}
          />
        </>
      }
    />
  );
}

/** A price that can be typed. It counts when you leave the box or press Enter; empty is none. */
function PriceBox({
  name,
  price,
  onSet,
}: {
  name: string;
  price: Levels["stop"];
  onSet: (price: number | null) => void;
}) {
  const saved = price === null ? "" : price.toFixed(priceDecimals(price));
  const [typed, setTyped] = useState<string | null>(null);
  const done = () => {
    if (typed === null) return;
    const value = typedNumber(typed);
    if (!typed.trim()) onSet(null);
    else if (value > 0) onSet(value);
    // What didn't count goes back to the price on the chart.
    setTyped(null);
  };
  return (
    <label className="text-muted block text-[12px]">
      {name}
      <input
        inputMode="decimal"
        autoComplete="off"
        value={typed ?? saved}
        placeholder="None"
        onChange={(e) => setTyped(e.target.value)}
        onBlur={done}
        onKeyDown={(e) => e.key === "Enter" && done()}
        className="border-border bg-surface text-foreground focus:border-brand tabular mt-1 h-9 w-full rounded-lg border px-2 text-[12.5px] outline-none"
      />
    </label>
  );
}
