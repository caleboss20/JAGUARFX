"use client";
/**
 * Under a trade's figures: what the mentor wrote about it, some of it pinned to an exact spot
 * on the chart (use-reply-pins.ts). The mentor writes here, or
 * only says they saw it; the student answers with one of two buttons. Not a chat on
 * purpose: free messages wait for quiet hours and a minimum age (docs/CLASS_TRUST_PLAN.md).
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AskFirst } from "../components/ask-first";
import { TextArea } from "../components/form-field";
import { clockTime, shortDay } from "../components/words";
import { PIN_COLOURS, PIN_SHAPES } from "@/features/charting/pin-look";
import { PinDrawing } from "@/features/trade/components/pin-shape";
import { formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Talking } from "../server/use-talk";
import { wordsProblem, type Reply } from "../server/talk";
import type { ReplyPins } from "./use-reply-pins";
import type { Viewer } from "./viewer";

export function TradeTalk({
  talking,
  replies: mine,
  tradeId,
  studentName,
  viewer,
  isExample,
  pins,
}: {
  talking: Talking;
  /** Those on this trade, oldest first. */
  replies: Reply[];
  tradeId: string;
  studentName: string;
  viewer: Viewer;
  isExample: boolean;
  /** Their pins on the chart. Missing when the trade can't be drawn. */
  pins?: ReplyPins;
}) {
  const { talk, problem, isKnown, send, remove, answer, markSeen } = talking;
  const seenAt = talk.reviewed.get(tradeId);
  const first = studentName.split(" ")[0];
  useMarkRead(viewer === "student" && !isExample ? mine : [], answer);

  return (
    <section className="bg-surface-raised rounded-xl p-4">
      <h2 className="text-muted mb-3 text-[11px] font-semibold tracking-wide uppercase">
        {viewer === "mentor" ? `What you wrote to ${first}` : "What your mentor wrote"}
      </h2>
      {!isKnown && !problem && <p className="text-muted text-[12.5px]">Looking...</p>}
      {isKnown && mine.length === 0 && (
        <p className="text-muted text-[12.5px] leading-relaxed">
          {viewer === "mentor"
            ? `Nothing yet. ${first} sees it on their class page.`
            : seenAt
              ? "Nothing written, but your mentor looked at this trade."
              : "Nothing yet."}
        </p>
      )}
      <ul className="space-y-4">
        {mine.map((r) => (
          <li key={r.id}>
            {pins && <PinLink id={r.id} pins={pins} />}
            <ReplyWords reply={r} />
            {viewer === "mentor" ? (
              <div className="text-muted mt-1 flex items-baseline justify-between gap-3 text-[12px]">
                <span className={r.answer === "question" ? "text-brand-ink font-medium" : ""}>
                  {statusText(r, first)}
                </span>
                <AskFirst
                  action="Take back"
                  title="Take this back?"
                  text={`${first} won't see it any more. Jaguar keeps a copy in case it is reported.`}
                  yes="Yes, take back"
                  no="Keep it"
                  onYes={() => void remove(r.id)}
                />
              </div>
            ) : (
              <ReplyAnswers reply={r} onAnswer={(word) => void answer(r.id, word)} />
            )}
          </li>
        ))}
      </ul>
      {viewer === "mentor" && isKnown && (
        <Writer
          first={first}
          isSeen={seenAt !== undefined}
          pins={pins}
          onSend={async (text) => {
            const isSent = await send(tradeId, text, pins?.draft.spot);
            if (isSent) pins?.draft.clear();
            return isSent;
          }}
          onSeen={() => void markSeen(tradeId)}
        />
      )}
      {isExample && viewer === "mentor" && (
        <p className="text-muted mt-2 text-[12px]">
          This is the example class: try it, nothing is sent.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-brand-ink mt-2 text-[12.5px] font-medium">
          {problem}
        </p>
      )}
    </section>
  );
}

/** The pin's number above its words. A click opens it on the chart, wherever the chart is now. */
function PinLink({ id, pins }: { id: string; pins: ReplyPins }) {
  const number = pins.numberOf(id);
  if (number === null) return null;
  const isOpen = pins.board.openId === id;
  return (
    <button
      type="button"
      onClick={() => pins.show(id)}
      className="group mb-1.5 flex items-center gap-2 text-[12.5px] font-semibold"
    >
      <span className="bg-brand tabular grid size-5 place-items-center rounded-full text-[11px] font-bold text-white">
        {number}
      </span>
      <span className="underline-offset-2 group-hover:underline">
        {isOpen ? "Open on the chart" : "Show on the chart"}
      </span>
    </button>
  );
}

/** Opening the trade is reading what was written on it. Each one is told once. */
function useMarkRead(replies: Reply[], answer: Talking["answer"]) {
  const unread = replies.find((r) => r.seenAt === null)?.id;
  useEffect(() => {
    if (unread) void answer(unread, null);
    // `answer` is a new function every time; only a new unread reply counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread]);
}

const statusText = (r: Reply, first: string) =>
  r.answer === "question"
    ? `${first} has a question`
    : r.answer === "got it"
      ? `${first}: "Got it"`
      : r.seenAt
        ? "Read"
        : "Not read yet";

/** Plain text always: it was typed by somebody else. */
export function ReplyWords({ reply }: { reply: Reply }) {
  return (
    <>
      <p dir="auto" className="text-[13.5px] leading-relaxed break-words whitespace-pre-wrap">
        {reply.words}
      </p>
      <p className="text-muted tabular mt-0.5 text-[12px]">
        {shortDay(reply.madeAt)}, {clockTime(reply.madeAt)}
      </p>
    </>
  );
}

/** The student's two buttons, then what they answered. */
export function ReplyAnswers({
  reply,
  onAnswer,
}: {
  reply: Reply;
  onAnswer: (word: "got it" | "question") => void;
}) {
  if (reply.answer)
    return (
      <p className="text-muted mt-1.5 text-[12.5px] leading-relaxed">
        {reply.answer === "got it"
          ? 'You said "Got it".'
          : "Your mentor sees that you have a question. Ask it where you already talk."}
      </p>
    );
  return (
    <div className="mt-2.5 flex flex-wrap gap-2">
      <Button className="h-9" onClick={() => onAnswer("got it")}>
        Got it
      </Button>
      <Button variant="secondary" className="h-9" onClick={() => onAnswer("question")}>
        I have a question
      </Button>
    </div>
  );
}

function Writer({
  first,
  isSeen,
  pins,
  onSend,
  onSeen,
}: {
  first: string;
  isSeen: boolean;
  /** For the spot on the chart. Missing when there is no chart. */
  pins?: ReplyPins;
  onSend: (text: string) => Promise<boolean>;
  onSeen: () => void;
}) {
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const found = wordsProblem(text);
    setWrong(found ?? undefined);
    if (found) return;
    setBusy(true);
    // Kept when it couldn't be sent, so nothing has to be typed twice.
    if (await onSend(text)) setText("");
    setBusy(false);
  };
  return (
    <form
      noValidate
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <TextArea
        id="trade-reply"
        label={`Write to ${first}`}
        placeholder="What was good, and one thing to change"
        rows={3}
        problem={wrong}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setWrong(undefined);
        }}
      />
      {pins && <SpotPicker pins={pins} />}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" className="h-9" disabled={busy || !text.trim()}>
          {busy ? "Sending..." : "Send"}
        </Button>
        {isSeen ? (
          <span className="text-muted text-[12.5px]">{first} knows you saw this trade</span>
        ) : (
          <button
            type="button"
            onClick={onSeen}
            className="text-muted hover:text-foreground text-[12.5px] font-medium underline underline-offset-2"
          >
            Only say I saw it
          </button>
        )}
      </div>
    </form>
  );
}

const QUIET = "text-[12.5px] font-medium underline underline-offset-2";

/** Ties the words to one candle: pick it, move it, or leave it out. */
function SpotPicker({ pins }: { pins: ReplyPins }) {
  const { draft } = pins;
  if (draft.isPlacing)
    return (
      <div className="mt-2">
        <p className="text-brand-ink text-[12.5px] font-medium">Now click the candle you mean.</p>
        <LookPicker pins={pins} />
      </div>
    );
  if (!draft.spot)
    return (
      <button type="button" onClick={draft.pick} className={cn(QUIET, "mt-2 block")}>
        Pin it to a spot on the chart
      </button>
    );
  return (
    <div className="mt-2">
      <p className="tabular flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12.5px]">
        <span>
          Pinned at <span className="font-semibold">{formatQuote(draft.spot.price)}</span>,{" "}
          {shortDay(draft.spot.at)} {clockTime(draft.spot.at)}
        </span>
        <button type="button" onClick={draft.pick} className={QUIET}>
          Move
        </button>
        <button type="button" onClick={draft.clear} className={QUIET}>
          Remove
        </button>
      </p>
      <LookPicker pins={pins} />
    </div>
  );
}

/** The pin the mentor likes: its shape, then its colour. The chart shows it at once. */
function LookPicker({ pins: { look, setLook } }: { pins: ReplyPins }) {
  return (
    <div className="mt-2.5 space-y-2">
      <div role="group" aria-label="Pin shape" className="flex gap-1.5">
        {PIN_SHAPES.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={look.shape === id}
            onClick={() => setLook({ ...look, shape: id })}
            className={cn(
              "border-border bg-surface grid h-13 w-14 place-items-center rounded-lg border",
              look.shape === id && "border-foreground",
            )}
          >
            <PinDrawing look={{ ...look, shape: id }} className="h-10 w-auto" />
          </button>
        ))}
      </div>
      <div role="group" aria-label="Pin colour" className="flex gap-2">
        {PIN_COLOURS.map(({ id, name, fill }) => (
          <button
            key={id}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={look.colour === id}
            onClick={() => setLook({ ...look, colour: id })}
            style={{ backgroundColor: fill }}
            className={cn(
              "outline-foreground size-6 rounded-full outline-offset-2",
              look.colour === id && "outline-2",
            )}
          />
        ))}
      </div>
    </div>
  );
}
