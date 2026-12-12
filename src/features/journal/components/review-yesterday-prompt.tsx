"use client";
/**
 * "Review yesterday first" on the Trade page: the first visit of a day asks,
 * once, whether to go through your last trading day's unreviewed trades
 * (review-yesterday.ts). "Review now" opens that day in the journal; "Later"
 * leaves it for today. A Strategy setting, on by default. Renders nothing.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useActivePlan } from "@/features/plan/plan-store";
import { useNow } from "@/features/plan/use-now";
import { confirmAction } from "@/features/trade/components/confirm-dialog";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { dayKey } from "../journal-stats";
import { EMPTY_REVIEW, reviewProgress, useReviews } from "../journal-store";
import { yesterdayToReview } from "../review-yesterday";

/** The day it last asked, so it asks at most once a day. */
const ASKED_PREF = "jaguar-review-asked";
/** Wait this long after the page opens, and while another popup (the morning hype) is open. */
const WAIT_MS = 1500;

export function ReviewYesterdayPrompt() {
  const router = useRouter();
  const plan = useActivePlan();
  const account = usePaperAccount();
  const reviews = useReviews();
  const now = useNow();
  const [asked, setAsked] = useLocalPref<string>(ASKED_PREF, "");

  const due =
    now && plan?.risk.reviewYesterday !== false && asked !== dayKey(now)
      ? yesterdayToReview(
          account.closed,
          (id) => {
            const { done, total } = reviewProgress(reviews[id] ?? EMPTY_REVIEW);
            return done >= total;
          },
          now,
        )
      : null;
  const dueKey = due ? `${due.day}|${due.ids.length}` : "";

  useEffect(() => {
    if (!due || !now) return;
    let stopped = false;
    const ask = async () => {
      if (stopped) return;
      // Another popup is open (the morning hype): ask after it closes.
      if (document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]')) {
        window.setTimeout(ask, WAIT_MS);
        return;
      }
      setAsked(dayKey(now));
      const n = due.ids.length;
      const when = new Date(`${due.day}T12:00:00`).toLocaleDateString(undefined, {
        weekday: "long",
      });
      const go = await confirmAction({
        title: `Review ${when}'s ${n === 1 ? "trade" : `${n} trades`} first?`,
        body: (
          <>
            A few honest answers about what you did and why: it&apos;s how traders get better. It
            takes about a minute a trade. (You can switch this off in Strategy.)
          </>
        ),
        confirmLabel: "Review now",
        cancelLabel: "Later",
        tone: "neutral",
      });
      if (go) router.push(`/journal?day=${due.day}`);
    };
    const id = window.setTimeout(ask, WAIT_MS);
    return () => {
      stopped = true;
      window.clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dueKey stands in for `due`
  }, [dueKey]);

  return null;
}
