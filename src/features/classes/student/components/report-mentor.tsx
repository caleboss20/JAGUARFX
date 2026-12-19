"use client";
/**
 * "Report this mentor": a quiet link that opens a small form. It goes to Jaguar, never to the
 * mentor, and says so first, because a student who fears being found out won't report.
 */
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, TextArea } from "../../shared/components/form-field";
import { reportMentor, wordsOf } from "../../shared/server/class-server";

/** As the database spells them, and the words on screen. */
const REASONS = {
  money: "Asked me for money",
  password: "Asked for a password or a code",
  rude: "Was rude or made me feel unsafe",
  fake: "Pretends to be someone else",
  other: "Something else",
};
const MOST_LETTERS = 2000;

export function ReportMentor({ classId, mentorName }: { classId: string; mentorName: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [reason, setReason] = useState("");
  const [words, setWords] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const send = async () => {
    if (!reason) return setProblem("Pick what happened.");
    setState("busy");
    const found = await reportMentor(classId, reason, words).catch(wordsOf);
    setProblem(found ?? undefined);
    setState(found ? "idle" : "sent");
    if (!found) setWords("");
  };
  const isSent = state === "sent";
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setState("idle");
          setProblem(undefined);
          dialog.current?.showModal();
        }}
        className="text-muted hover:text-foreground text-[13px] font-medium underline underline-offset-2"
      >
        Report this mentor
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="bg-surface text-foreground m-auto w-[min(460px,calc(100vw-2rem))] rounded-3xl p-0 text-left backdrop:bg-black/50"
      >
        <form
          noValidate
          className="p-7"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <h2 id={titleId} className="font-display text-[24px] font-semibold tracking-tight">
            {isSent ? "Thank you" : <bdi>Report {mentorName}</bdi>}
          </h2>
          <p className="text-muted mt-2 text-[14.5px] leading-relaxed">
            {isSent
              ? "Jaguar has your report. Your mentor isn't told."
              : "This goes to Jaguar. Your mentor isn't told, and you stay in the class."}
          </p>
          {!isSent && (
            <>
              <Select
                id="report-reason"
                label="What happened?"
                className="mt-5"
                problem={problem}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setProblem(undefined);
                }}
              >
                <option value="">Pick one</option>
                {Object.entries(REASONS).map(([key, text]) => (
                  <option key={key} value={key}>
                    {text}
                  </option>
                ))}
              </Select>
              <TextArea
                id="report-words"
                label="Tell us more (optional)"
                hint="What they said or asked for, and when. Don't type a password here."
                className="mt-4"
                rows={4}
                maxLength={MOST_LETTERS}
                value={words}
                onChange={(e) => setWords(e.target.value)}
              />
            </>
          )}
          <div className="mt-7 flex justify-end gap-2">
            <Button
              variant="secondary"
              className="h-11 px-5"
              onClick={() => dialog.current?.close()}
            >
              Close
            </Button>
            {!isSent && (
              <Button type="submit" disabled={state === "busy"} className="h-11 px-6 font-semibold">
                {state === "busy" ? "Sending..." : "Send report"}
              </Button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
