"use client";
/**
 * "Get alerts on this phone" (Hunt and indicator alerts): turn push alerts on or off for this
 * browser. Shown on the phone screen (desktop-only-notice.tsx) and on the
 * Hunt page for a laptop.
 *
 * The phone only receives alerts; trades stay on the laptop (the founder's
 * decision, 12 Dec 2026). Signing in is needed so the alerts are yours.
 */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/features/auth/auth-store";
import { cn } from "@/lib/utils";
import {
  PHONE_QUERY,
  pushState,
  pushSupported,
  showSampleAlert,
  turnOffPush,
  turnOnPush,
  type PushState,
} from "../push-client";

type Where = "phone" | "laptop";

const WORDS: Record<Where, { title: string; intro: string; on: string; button: string }> = {
  phone: {
    title: "Alerts on this phone",
    intro:
      "Get a notification here when one of your Hunt setups plays out again or an indicator alert rings, even with Jaguar closed. Then open Jaguar on your laptop to trade it.",
    on: "Alerts are on for this phone.",
    button: "Get alerts on this phone",
  },
  laptop: {
    title: "Alerts with Jaguar closed",
    intro:
      "Jaguar's server checks your setups and indicator alerts every minute and can alert this computer even with no tab open. For your phone, open Jaguar there and tap Get alerts on this phone.",
    on: "Alerts are on for this computer.",
    button: "Get alerts on this computer",
  },
};

export function PushAlerts({ where, className }: { where: Where; className?: string }) {
  const account = useAccount();
  const router = useRouter();
  const [state, setState] = useState<PushState | "checking">("checking");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const words = WORDS[where];
  const accountId = account?.id;

  useEffect(() => {
    if (!accountId) return;
    // The phone notice is also in the page on big screens (just hidden): no check there.
    if (where === "phone" && !window.matchMedia(PHONE_QUERY).matches) return;
    let live = true;
    pushState()
      .then((s) => live && setState(s))
      .catch(() => live && setState(pushSupported() ? "off" : "unsupported"));
    return () => {
      live = false;
    };
  }, [accountId, where]);

  async function run(job: () => Promise<PushState>) {
    setBusy(true);
    setProblem(null);
    try {
      setState(await job());
    } catch {
      setProblem("That didn't work. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (account === undefined) return null;

  return (
    <section className={cn("text-left", className)} aria-label={words.title}>
      <h2 className="text-[15px] font-semibold">{words.title}</h2>
      <p className="text-muted mt-1 text-[13px] leading-relaxed">{words.intro}</p>

      {account === null ? (
        <Button
          variant="secondary"
          className="mt-3 h-11 w-full rounded-full"
          onClick={() =>
            router.push(
              `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
            )
          }
        >
          Sign in to get alerts
        </Button>
      ) : state === "checking" ? null : state === "unsupported" ? (
        <p className="text-muted mt-3 text-[13px] leading-relaxed">
          This browser can&apos;t get alerts. On Android, open Jaguar in Chrome. On an iPhone, add
          Jaguar to your Home Screen first (Share, then Add to Home Screen) and open it from there.
        </p>
      ) : state === "blocked" ? (
        <p className="text-muted mt-3 text-[13px] leading-relaxed">
          Notifications are blocked for Jaguar in this browser. Allow them in the site settings (the
          icon left of the address), then come back here.
        </p>
      ) : state === "on" ? (
        <div className="mt-3 space-y-2">
          <p className="text-[13px] font-medium">{words.on}</p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="h-10 flex-1 rounded-full text-[13px]"
              disabled={busy}
              onClick={() => void showSampleAlert().catch(() => {})}
            >
              Show a sample
            </Button>
            <Button
              variant="secondary"
              className="h-10 flex-1 rounded-full text-[13px]"
              disabled={busy}
              onClick={() => void run(turnOffPush)}
            >
              Turn off
            </Button>
          </div>
        </div>
      ) : (
        <Button
          className="mt-3 h-11 w-full rounded-full"
          disabled={busy}
          onClick={() => void run(turnOnPush)}
        >
          {busy ? "Turning on..." : words.button}
        </Button>
      )}
      {problem && (
        <p role="alert" className="text-muted mt-2 text-[12.5px]">
          {problem}
        </p>
      )}
    </section>
  );
}
