"use client";
/**
 * "Subscribe to our newsletter" (footer). Sends the email to /api/newsletter
 * and shows the answer in place: a thank-you, or a plain message if
 * something's wrong. The privacy line says exactly what we'll send.
 */
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";

type Status = { kind: "idle" | "sending" | "done" | "error" | "soon"; message?: string };

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus({ kind: "sending" });
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { ok: boolean; soon?: boolean; message?: string };
      setStatus(
        data.ok
          ? { kind: "done" }
          : { kind: data.soon ? "soon" : "error", message: data.message },
      );
    } catch {
      setStatus({ kind: "error", message: "No connection. Check your internet and try again." });
    }
  }

  if (status.kind === "done") {
    return (
      <p className="text-foreground flex items-center gap-2 text-sm" role="status">
        <Check className="text-profit size-4" aria-hidden />
        You&apos;re in. Look out for our next email.
      </p>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="newsletter-email" className="text-sm font-semibold">
        Subscribe to our newsletter
      </label>
      <p className="text-muted mt-1 text-sm">
        New features and one trading lesson a week. No spam.
      </p>
      <div className="mt-4 flex gap-2">
        <input
          id="newsletter-email"
          type="email"
          required
          autoComplete="email"
          placeholder="Enter your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="text-foreground placeholder:text-muted focus:border-brand h-12 min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-[15px] outline-none"
        />
        <button
          type="submit"
          disabled={status.kind === "sending" || !email}
          className="bg-brand text-brand-foreground inline-flex h-12 items-center gap-2 rounded-xl px-5 text-[15px] font-semibold transition-opacity disabled:opacity-60"
        >
          {status.kind === "sending" && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Subscribe
        </button>
      </div>
      <p
        className={
          status.kind === "error"
            ? "text-loss mt-2 text-sm"
            : status.kind === "soon"
              ? "text-brand-ink mt-2 text-sm"
              : "text-muted mt-2 text-xs"
        }
        role={status.kind === "error" ? "alert" : status.kind === "soon" ? "status" : undefined}
      >
        {status.kind === "error" || status.kind === "soon"
          ? status.message
          : "We only use your email for this newsletter. Unsubscribe any time."}
      </p>
    </form>
  );
}
