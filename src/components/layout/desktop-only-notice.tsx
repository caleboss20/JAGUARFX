"use client";
/**
 * Shown instead of the whole platform (dashboard, trade, journal, performance)
 * on phones (below md, 768px). Rendered by app/(platform)/layout.tsx.
 *
 * PRODUCT DECISION: the platform needs at least a tablet for now. Charting,
 * sizing a position and watching guardrails at the same time needs a big
 * screen; a phone version comes later. Until then we explain that, and make it easy to
 * carry the link over to a laptop.
 *
 * The phone can still get Hunt alerts (push-alerts.tsx): it receives them,
 * and you trade on the laptop. After tapping one, the match shows here.
 */
import { Check, Copy, Laptop } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";
import { PhoneMatch } from "@/features/push/components/phone-match";
import { PushAlerts } from "@/features/push/components/push-alerts";

export function DesktopOnlyNotice() {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the address bar still has the link.
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 py-10 text-center">
      <Logo className="mb-10" />
      <PhoneMatch />
      <span className="bg-brand/15 text-brand-ink grid size-16 place-items-center rounded-2xl">
        <Laptop className="size-8" />
      </span>
      <h1 className="font-display mt-6 text-3xl font-semibold tracking-tight">
        Open Jaguar on a tablet or laptop
      </h1>
      <p className="text-muted mt-3 max-w-sm leading-relaxed">
        The Jaguar platform is built for a bigger screen, so you can see your chart, risk and
        guardrails at once. The phone version is on its way.
      </p>

      <div className="mt-8 flex w-full max-w-xs flex-col gap-3">
        <button
          type="button"
          onClick={copyLink}
          className="bg-brand text-brand-foreground hover:bg-brand/90 flex h-12 items-center justify-center gap-2 rounded-full font-medium transition-colors"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Link copied" : "Copy link for later"}
        </button>
        <ButtonLink href="/" variant="secondary" className="h-12 rounded-full text-base">
          Back to the homepage
        </ButtonLink>
      </div>

      <PushAlerts where="phone" className="border-border mt-10 w-full max-w-xs border-t pt-6" />
    </div>
  );
}
