"use client";
/**
 * Sign up / Log in screen, laid out like EquityEdge's account page:
 *
 *   [ dark card: logo, "Your trading journey starts here", coins ]   [ Log in | Sign up  + form ]
 *
 * Real accounts (Supabase, email and password). The rules live in
 * auth-rules.ts: 8+ characters with a letter and a number, a strength meter,
 * a one-minute pause after 5 wrong passwords, and errors in plain words.
 *
 * Sign up sends a confirmation link when Supabase asks for one ("Confirm
 * email" on), otherwise you're straight in. Guest mode stays: you never need
 * an account to practise. Continue with Google shows once a Google client ID
 * is set (NEXT_PUBLIC_GOOGLE_CLIENT_ID).
 *
 * Beginner-first: few fields (no phone number), labels above every box,
 * errors under the box they belong to, a show/hide eye on the password, and
 * the newsletter tick box OFF by default.
 */
import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, Info, LogOut, MailCheck, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { SiteThemeToggle } from "@/components/theme/theme-toggle";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { accountsOn, supabase } from "@/lib/supabase";
import { signOut, useAccount } from "../auth-store";
import { EMAIL, friendlyError, lockLeft, passwordProblem, passwordStrength } from "../auth-rules";

type Mode = "signup" | "login";
type Errors = Partial<Record<"name" | "email" | "password", string>>;

export function AuthScreen({ mode }: { mode: Mode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-[1400px] gap-6 p-3 md:p-5 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
      <Showcase />
      <div className="relative flex items-center justify-center px-2 py-10 md:px-8">
        <SiteThemeToggle className="absolute top-2 right-2" />
        <Suspense fallback={null}>
          <Form key={mode} mode={mode} />
        </Suspense>
      </div>
    </main>
  );
}

/** Left side: the brand card with the live diamond. Hidden on phones to keep the form first. */
function Showcase() {
  return (
    <section className="border-foreground/[0.06] bg-surface relative isolate hidden overflow-hidden rounded-[2rem] border lg:sticky lg:top-5 lg:flex lg:h-[calc(100dvh-2.5rem)] lg:flex-col lg:self-start">
      <div className="px-12 pt-12 text-center">
        <Logo className="justify-center" />
        <h1 className="mx-auto mt-10 max-w-md text-[clamp(2.2rem,3.6vw,3.3rem)] leading-[1.05] font-semibold tracking-[-0.03em] text-balance">
          Your trading journey <span className="dim">starts here</span>
        </h1>
        <p className="text-muted mx-auto mt-5 max-w-md text-[17px] leading-relaxed text-pretty">
          Practise with the balance you&apos;d really trade, follow your plan, and see every trade
          in your journal. Nothing to lose while you learn.
        </p>
      </div>
      <div className="relative mt-auto flex flex-1 items-end justify-center px-10 pb-10">
        <Image
          src="/home/3d/coins.webp"
          alt=""
          width={753}
          height={636}
          sizes="420px"
          preload
          className="w-full max-w-[420px]"
        />
      </div>
    </section>
  );
}

const GOOGLE_ON = accountsOn && !!process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const FAILS_KEY = "jaguar-login-fails";

/** Where to go after logging in: ?next=/journal, else the Dashboard (only paths on this site). */
function useNext() {
  const next = useSearchParams().get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

function readFails(): { n: number; at: number } {
  try {
    const v = JSON.parse(sessionStorage.getItem(FAILS_KEY) ?? "null");
    if (v && typeof v.n === "number") return v;
  } catch {}
  return { n: 0, at: 0 };
}

function Form({ mode }: { mode: Mode }) {
  const signup = mode === "signup";
  const router = useRouter();
  const next = useNext();
  const account = useAccount();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [news, setNews] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [checkEmail, setCheckEmail] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  // Read once; the lock message only shows after the first tick, so the server HTML matches.
  const [fails, setFails] = useState(() =>
    typeof window === "undefined" ? { n: 0, at: 0 } : readFails(),
  );

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const locked = now ? lockLeft(fails.n, fails.at, now) : 0;

  const fail = () => {
    const f = { n: fails.n + 1, at: Date.now() };
    setFails(f);
    try {
      sessionStorage.setItem(FAILS_KEY, JSON.stringify(f));
    } catch {}
  };

  const check = (): Errors => {
    const e: Errors = {};
    if (signup && !name.trim()) e.name = "Please add your name.";
    if (!EMAIL.test(email.trim())) e.email = "That email doesn't look right. Check for a typo.";
    if (signup) {
      const p = passwordProblem(password, email.trim());
      if (p) e.password = p;
    } else if (!password) e.password = "Please type your password.";
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = check();
    setErrors(e);
    setFormError(null);
    setUnconfirmed(false);
    if (Object.keys(e).length) return;
    const sb = supabase();
    if (!sb) return setSent(true); // accounts not switched on here
    if (!signup && locked) return;
    setBusy(true);
    const mail = email.trim().toLowerCase();
    try {
      if (signup) {
        const { data, error } = await sb.auth.signUp({
          email: mail,
          password,
          options: {
            data: { name: name.trim(), newsletter: news },
            emailRedirectTo: `${window.location.origin}/dashboard`,
          },
        });
        if (error) return setFormError(friendlyError(error.message));
        if (news)
          void fetch("/api/newsletter", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: mail }),
          }).catch(() => {});
        if (data.session) router.push(next);
        else setCheckEmail(mail);
      } else {
        const { error } = await sb.auth.signInWithPassword({ email: mail, password });
        if (error) {
          const msg = error.message.toLowerCase();
          if (msg.includes("not confirmed")) setUnconfirmed(true);
          else if (msg.includes("invalid")) fail();
          return setFormError(friendlyError(error.message));
        }
        try {
          sessionStorage.removeItem(FAILS_KEY);
        } catch {}
        router.push(next);
      }
    } catch (err) {
      setFormError(friendlyError(err instanceof Error ? err.message : undefined));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    await supabase()?.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${next}` },
    });
  };

  if (sent) return <ComingSoon signup={signup} />;
  if (checkEmail) return <CheckEmail email={checkEmail} onBack={() => setCheckEmail(null)} />;
  if (account) return <AlreadyIn name={account.name} email={account.email} next={next} />;

  const strength =
    signup && password && !passwordProblem(password, email) ? passwordStrength(password) : null;

  return (
    <div className="w-full max-w-[460px]">
      <div className="lg:hidden">
        <Logo />
      </div>
      <h2 className="mt-8 text-[clamp(2rem,4vw,2.8rem)] leading-tight font-semibold tracking-[-0.025em] lg:mt-0">
        {signup ? "Create your account" : "Welcome back"}
      </h2>
      <p className="text-muted mt-2 text-[15px]">
        {signup
          ? "Free forever for paper trading. No card needed."
          : "Log in to pick up where you left off."}
      </p>

      {/* Log in | Sign up switch */}
      <div className="border-foreground/[0.06] bg-foreground/[0.04] mt-8 grid grid-cols-2 gap-1 rounded-2xl border p-1.5">
        {(
          [
            ["login", "Log in", "/login"],
            ["signup", "Sign up", "/signup"],
          ] as const
        ).map(([m, label, href]) => (
          <Link
            key={m}
            href={href}
            aria-current={m === mode ? "page" : undefined}
            className={cn(
              "rounded-xl py-2.5 text-center text-[15px] font-semibold transition-colors",
              m === mode
                ? "bg-brand text-brand-foreground"
                : "text-muted hover:text-foreground hover:bg-foreground/[0.05]",
            )}
          >
            {label}
          </Link>
        ))}
      </div>

      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        {signup && (
          <Field label="Your name" error={errors.name} ok={!!name.trim()}>
            <input
              id="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="First and last name"
              maxLength={80}
              className={inputClass(!!errors.name)}
            />
          </Field>
        )}
        <Field label="Email" error={errors.email} ok={EMAIL.test(email.trim())}>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={inputClass(!!errors.email)}
          />
        </Field>
        <Field
          label="Password"
          error={errors.password}
          hint={signup ? "At least 8 characters, with a letter and a number." : undefined}
          extra={!signup && <ForgotPassword email={email.trim()} />}
        >
          <div className="relative">
            <input
              id="password"
              type={show ? "text" : "password"}
              autoComplete={signup ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={signup ? "Make it hard to guess" : "Your password"}
              maxLength={72}
              className={cn(inputClass(!!errors.password), "pr-14")}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Hide password" : "Show password"}
              className="text-muted hover:text-foreground absolute inset-y-0 right-0 grid w-14 place-items-center"
            >
              {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </button>
          </div>
          {strength !== null && <StrengthMeter level={strength} />}
        </Field>

        {signup && (
          <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-snug">
            <input
              type="checkbox"
              checked={news}
              onChange={(e) => setNews(e.target.checked)}
              className="accent-brand mt-0.5 size-5 shrink-0"
            />
            <span className="text-muted">
              Send me Jaguar&apos;s newsletter: new features and lessons. Optional, unsubscribe any
              time.
            </span>
          </label>
        )}

        {formError && (
          <div
            role="alert"
            className="border-loss/30 bg-loss/[0.06] rounded-xl border px-4 py-3 text-[14.5px]"
          >
            <p className="text-loss font-medium">{formError}</p>
            {unconfirmed && <ResendLink email={email.trim().toLowerCase()} />}
            {formError.startsWith("There's already an account") && (
              <Link href="/login" className="mt-1 inline-block font-semibold underline">
                Log in
              </Link>
            )}
          </div>
        )}
        {!signup && locked > 0 && (
          <p role="status" className="bg-foreground/[0.04] rounded-xl px-4 py-3 text-[14.5px]">
            5 wrong passwords in a row. For your safety, wait {Math.ceil(locked / 1000)} seconds, or
            reset your password.
          </p>
        )}

        <button
          type="submit"
          disabled={busy || (!signup && locked > 0)}
          className="bg-brand text-brand-foreground hover:bg-brand/90 focus-visible:outline-brand flex h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
        >
          {busy
            ? signup
              ? "Creating your account..."
              : "Logging in..."
            : signup
              ? "Create my account"
              : "Log in"}
          {!busy && <ArrowRight className="size-4" />}
        </button>
      </form>

      {GOOGLE_ON && (
        <>
          <div className="text-muted my-7 flex items-center gap-4 text-sm">
            <span className="bg-foreground/[0.08] h-px flex-1" />
            or
            <span className="bg-foreground/[0.08] h-px flex-1" />
          </div>
          <button
            type="button"
            onClick={google}
            className="border-foreground/[0.08] bg-foreground/[0.04] hover:bg-foreground/[0.08] flex h-14 w-full items-center justify-center gap-3 rounded-xl border text-base font-semibold transition-colors"
          >
            <GoogleMark />
            Continue with Google
          </button>
        </>
      )}

      <p className="text-muted mt-8 text-center text-[15px]">
        {signup ? "Already have an account? " : "New to Jaguar? "}
        <Link
          href={signup ? "/login" : "/signup"}
          className="text-foreground font-semibold hover:underline"
        >
          {signup ? "Log in" : "Create a free account"}
        </Link>
      </p>
      <p className="text-muted mt-3 text-center text-[14px]">
        No account needed to practise:{" "}
        <Link href="/trade" className="text-foreground font-semibold hover:underline">
          trade as a guest
        </Link>
        .
      </p>
      {signup && (
        <p className="text-muted mt-6 text-center text-xs leading-relaxed">
          Jaguar is practice trading with virtual money. It is not a broker and nothing here is
          financial advice.
        </p>
      )}
    </div>
  );
}

/** Weak / okay / strong, as you type a new password. */
export function StrengthMeter({ level }: { level: 0 | 1 | 2 }) {
  const word = ["Weak: longer is better", "Okay", "Strong"][level];
  return (
    <div className="mt-2 flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              i <= level ? "bg-brand" : "bg-foreground/[0.08]",
            )}
          />
        ))}
      </div>
      <span className="text-muted w-36 text-right text-xs">{word}</span>
    </div>
  );
}

/** "Send the link again", with a short wait between sends. */
function ResendLink({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "busy" | "sent" | string>("idle");
  const resend = async () => {
    setState("busy");
    const res = await supabase()?.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    setState(res?.error ? friendlyError(res.error.message) : "sent");
  };
  if (state === "sent")
    return <p className="text-muted mt-1 text-sm">Sent. Check your inbox (and spam folder).</p>;
  return (
    <p className="mt-1 text-sm">
      <button
        type="button"
        onClick={resend}
        disabled={state === "busy"}
        className="font-semibold underline"
      >
        Send the link again
      </button>
      {state !== "idle" && state !== "busy" && <span className="text-loss ml-2">{state}</span>}
    </p>
  );
}

/** After sign-up when Supabase wants the email confirmed. */
function CheckEmail({ email, onBack }: { email: string; onBack: () => void }) {
  return (
    <div className="w-full max-w-[460px] text-center">
      <span className="bg-brand text-brand-foreground mx-auto grid size-14 place-items-center rounded-2xl">
        <MailCheck className="size-6" aria-hidden />
      </span>
      <h2 className="mt-6 text-3xl font-semibold tracking-tight">Check your email</h2>
      <p className="text-muted mt-3 text-[16px] leading-relaxed text-pretty">
        We sent a link to <span className="text-foreground font-semibold">{email}</span>. Open it to
        finish creating your account. It can take a minute; look in spam too.
      </p>
      <div className="mt-5">
        <ResendLink email={email} />
      </div>
      <button type="button" onClick={onBack} className="text-muted mt-6 text-sm hover:underline">
        Wrong email? Go back
      </button>
      <ButtonLink
        href="/trade"
        variant="secondary"
        className="mt-8 h-14 w-full rounded-xl text-base font-semibold"
      >
        Practise while you wait
      </ButtonLink>
    </div>
  );
}

/** Opening Log in or Sign up while already logged in. */
function AlreadyIn({ name, email, next }: { name: string; email: string; next: string }) {
  return (
    <div className="w-full max-w-[460px] text-center">
      <span className="bg-brand text-brand-foreground mx-auto grid size-14 place-items-center rounded-2xl text-xl font-bold">
        {name[0]?.toUpperCase() ?? "J"}
      </span>
      <h2 className="mt-6 text-3xl font-semibold tracking-tight">You&apos;re logged in</h2>
      <p className="text-muted mt-3 text-[16px]">
        As <span className="text-foreground font-semibold">{name}</span> ({email}).
      </p>
      <ButtonLink href={next} className="mt-8 h-14 w-full rounded-xl text-base font-semibold">
        Go to Jaguar
        <ArrowRight className="size-4" />
      </ButtonLink>
      <button
        type="button"
        onClick={() => void signOut()}
        className="text-muted hover:text-foreground mt-5 inline-flex items-center gap-2 text-sm"
      >
        <LogOut className="size-4" aria-hidden />
        Log out
      </button>
    </div>
  );
}

/** "Forgot password?": emails a link to choose a new one (to the email typed above). */
function ForgotPassword({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "sent" | string>("idle");
  const send = async () => {
    if (!EMAIL.test(email)) return setState("Type your email in the box above first.");
    const sb = supabase();
    if (!sb) return setState("Accounts aren't switched on here yet.");
    setState("busy");
    const { error } = await sb.auth.resetPasswordForEmail(email.toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setState(error ? friendlyError(error.message) : "sent");
  };
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="text-brand-ink text-sm font-semibold hover:underline"
      >
        Forgot password?
      </button>
      {open && (
        <div className="text-muted bg-foreground/[0.04] mt-2 rounded-xl px-4 py-3 text-sm leading-relaxed">
          {state === "sent" ? (
            <p>
              If there&apos;s an account for{" "}
              <span className="text-foreground font-semibold">{email}</span>, a link to choose a new
              password is on its way. Check spam too.
            </p>
          ) : (
            <>
              <p>We&apos;ll email you a link to choose a new password.</p>
              <button
                type="button"
                onClick={send}
                disabled={state === "busy"}
                className="text-foreground mt-2 font-semibold underline"
              >
                {state === "busy" ? "Sending..." : "Send me the link"}
              </button>
              {state !== "idle" && state !== "busy" && <p className="text-loss mt-1">{state}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Shown after a valid form when accounts aren't switched on (no Supabase keys). */
function ComingSoon({ signup }: { signup: boolean }) {
  return (
    <div className="w-full max-w-[460px] text-center">
      <span className="bg-brand/15 text-brand mx-auto grid size-14 place-items-center rounded-2xl">
        <Info className="size-6" aria-hidden />
      </span>
      <h2 className="mt-6 text-3xl font-semibold tracking-tight">Accounts open soon</h2>
      <p className="text-muted mt-3 text-[16px] leading-relaxed text-pretty">
        {signup
          ? "Thanks for wanting in! Accounts aren't switched on here yet, so we didn't save anything you typed."
          : "Logging in isn't switched on here yet, so we didn't send anything you typed."}{" "}
        You don&apos;t need an account to practise: your paper trades are already saved in this
        browser.
      </p>
      <ul className="mx-auto mt-6 max-w-sm space-y-2.5 text-left text-[15px]">
        {[
          "Trade live prices with your own starting balance",
          "Your journal, plans and notes stay on this device",
          "When accounts open, you'll be able to move them over",
        ].map((t) => (
          <li key={t} className="flex gap-2.5">
            <Check className="text-profit mt-0.5 size-4 shrink-0" aria-hidden />
            {t}
          </li>
        ))}
      </ul>
      <ButtonLink href="/trade" className="mt-8 h-14 w-full rounded-xl text-base font-semibold">
        Start paper trading
        <ArrowRight className="size-4" />
      </ButtonLink>
      <p className="text-muted mt-5 flex items-center justify-center gap-2 text-xs">
        <ShieldCheck className="size-4" aria-hidden />
        Nothing you typed left your browser.
      </p>
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  ok,
  extra,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  ok?: boolean;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = label === "Your name" ? "name" : label.toLowerCase().replace(/\s+/g, "-");
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[15px] font-semibold">
          {label}
        </label>
        {ok && !error && <Check className="text-profit size-4" aria-label="Looks good" />}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-loss mt-2 text-sm">
          {error}
        </p>
      ) : (
        hint && <p className="text-muted mt-2 text-sm">{hint}</p>
      )}
      {extra && <div className="mt-2">{extra}</div>}
    </div>
  );
}

export function inputClass(bad: boolean) {
  return cn(
    "h-14 w-full rounded-xl border bg-foreground/[0.04] px-4 text-base text-foreground placeholder:text-foreground/30 outline-none transition-colors",
    "focus:border-brand/60 focus:bg-foreground/[0.06]",
    bad ? "border-loss/60" : "border-foreground/[0.06]",
  );
}

/** Google's "G" mark, as Google asks sign-in buttons to show it. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}
