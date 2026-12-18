/**
 * POST /api/newsletter  { email }  -> { ok: true } | { ok: false, message }
 *
 * Adds an email to the newsletter through Buttondown (buttondown.com, a simple
 * newsletter service with a free plan). Set BUTTONDOWN_API_KEY in Vercel to
 * switch it on. Until then, visitors get a friendly "opens soon" message and
 * nothing is stored: we never keep an email we can't actually use.
 *
 * Messages here are shown to visitors as they are: keep them plain and kind.
 */
import { NextResponse } from "next/server";
import { createRateLimit } from "@/lib/rate-limit";
import { overLimit } from "@/features/security/security-events";

/** A person signs up once; 5 tries an hour from one address is plenty. */
const allow = createRateLimit(5, 3_600_000);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Give up on Buttondown after this long; the visitor is told to try again. */
const SIGNUP_TIMEOUT_MS = 8_000;

export async function POST(req: Request) {
  const limited = overLimit(req, allow, "newsletter", 3600);
  if (limited) return limited;
  let email = "";
  try {
    const body = (await req.json()) as { email?: unknown };
    email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  } catch {
    // fall through to the check below
  }
  if (!EMAIL.test(email) || email.length > 254) {
    return NextResponse.json(
      { ok: false, message: "That email doesn't look right. Check it and try again." },
      { status: 400 },
    );
  }

  const key = process.env.BUTTONDOWN_API_KEY;
  if (!key) {
    return NextResponse.json(
      { ok: false, soon: true, message: "Our newsletter opens soon. Thanks for wanting in!" },
      { status: 503 },
    );
  }

  try {
    const res = await fetch("https://api.buttondown.com/v1/subscribers", {
      method: "POST",
      headers: { Authorization: `Token ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email_address: email, tags: ["website"] }),
      // A slow Buttondown shouldn't hold the visitor (or a server slot) for long.
      signal: AbortSignal.timeout(SIGNUP_TIMEOUT_MS),
    });
    // Already subscribed counts as success: the visitor gets what they wanted.
    if (res.ok || res.status === 409) return NextResponse.json({ ok: true });
    const text = await res.text();
    if (/already|exists/i.test(text)) return NextResponse.json({ ok: true });
    throw new Error(`Buttondown ${res.status}`);
  } catch {
    return NextResponse.json(
      { ok: false, message: "We couldn't sign you up just now. Please try again in a minute." },
      { status: 502 },
    );
  }
}
