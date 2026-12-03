"use client";
/**
 * Sign up / Log in screen, laid out like EquityEdge's account page:
 *
 *   [ dark card: logo, "Your trading journey starts here", turning diamond ]   [ Log in | Sign up  + form ]
 *
 * Accounts are not switched on yet (they arrive with cloud save, see the
 * README roadmap). Until then the form checks what you typed, then explains
 * kindly that accounts open soon and that you can already trade: your paper
 * account is saved in this browser. NOTHING you type is sent or stored.
 *
 * Beginner-first: few fields (no phone number), labels above every box,
 * errors under the box they belong to, a show/hide eye on the password, and
 * the marketing tick box OFF by default.
 */
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Eye, EyeOff, Info, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { SiteThemeToggle } from "@/components/theme/theme-toggle";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Mode = "signup" | "login";
type Errors = Partial<Record<"name" | "email" | "password", string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function AuthScreen({ mode }: { mode: Mode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-[1400px] gap-6 p-3 md:p-5 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
      <Showcase />
      <div className="relative flex items-center justify-center px-2 py-10 md:px-8">
        <SiteThemeToggle className="absolute top-2 right-2" />
        <Form key={mode} mode={mode} />
      </div>
    </main>
  );
}

/** Left side: the brand card with the live diamond. Hidden on phones to keep the form first. */
function Showcase() {
  return (
    <section className="border-foreground/[0.06] bg-surface relative isolate hidden overflow-hidden rounded-[2rem] border lg:sticky lg:top-5 lg:flex lg:h-[calc(100dvh-2.5rem)] lg:flex-col lg:self-start">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgb(255_163_26/0.10),transparent_70%)]"
      />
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
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-[radial-gradient(ellipse_55%_50%_at_50%_60%,rgb(255_163_26/0.22),transparent_70%)]"
        />
        <Image
          src="/home/3d/coins.webp"
          alt=""
          width={830}
          height={716}
          sizes="420px"
          preload
          className="w-full max-w-[420px] drop-shadow-[0_30px_40px_rgb(0_0_0/0.45)]"
        />
      </div>
    </section>
  );
}

function Form({ mode }: { mode: Mode }) {
  const signup = mode === "signup";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [news, setNews] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState(false);

  const check = (): Errors => {
    const e: Errors = {};
    if (signup && !name.trim()) e.name = "Please add your name.";
    if (!EMAIL.test(email.trim())) e.email = "That email doesn't look right. Check for a typo.";
    if (signup && password.length < 8) e.password = "Use at least 8 characters.";
    if (!signup && !password) e.password = "Please type your password.";
    return e;
  };

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = check();
    setErrors(e);
    if (Object.keys(e).length === 0) setSent(true);
  };

  if (sent) return <ComingSoon signup={signup} />;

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
          hint={signup ? "At least 8 characters." : undefined}
          extra={!signup && <ForgotPassword />}
        >
          <div className="relative">
            <input
              id="password"
              type={show ? "text" : "password"}
              autoComplete={signup ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={signup ? "Make it hard to guess" : "Your password"}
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

        <button
          type="submit"
          className="bg-brand text-brand-foreground hover:bg-brand/90 focus-visible:outline-brand flex h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {signup ? "Create my account" : "Log in"}
          <ArrowRight className="size-4" />
        </button>
      </form>

      <div className="text-muted my-7 flex items-center gap-4 text-sm">
        <span className="bg-foreground/[0.08] h-px flex-1" />
        or
        <span className="bg-foreground/[0.08] h-px flex-1" />
      </div>

      <button
        type="button"
        onClick={() => setSent(true)}
        className="border-foreground/[0.08] bg-foreground/[0.04] hover:bg-foreground/[0.08] flex h-14 w-full items-center justify-center gap-3 rounded-xl border text-base font-semibold transition-colors"
      >
        <GoogleMark />
        {signup ? "Sign up with Google" : "Log in with Google"}
      </button>

      <p className="text-muted mt-8 text-center text-[15px]">
        {signup ? "Already have an account? " : "New to Jaguar? "}
        <Link
          href={signup ? "/login" : "/signup"}
          className="text-foreground font-semibold hover:underline"
        >
          {signup ? "Log in" : "Create a free account"}
        </Link>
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

/**
 * "Forgot password?" link. There are no accounts yet, so there is no password
 * to reset: clicking it says so plainly instead of leading nowhere.
 */
function ForgotPassword() {
  const [open, setOpen] = useState(false);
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
        <p className="text-muted bg-foreground/[0.04] mt-2 rounded-xl px-4 py-3 text-sm leading-relaxed">
          Accounts aren&apos;t open yet, so there&apos;s no password to reset. Your practice is
          saved in this browser:{" "}
          <Link href="/trade" className="text-foreground font-semibold underline">
            go straight to trading
          </Link>
          .
        </p>
      )}
    </div>
  );
}

/** Shown after a valid form: accounts aren't on yet, but trading already works. */
function ComingSoon({ signup }: { signup: boolean }) {
  return (
    <div className="w-full max-w-[460px] text-center">
      <span className="bg-brand/15 text-brand mx-auto grid size-14 place-items-center rounded-2xl">
        <Info className="size-6" aria-hidden />
      </span>
      <h2 className="mt-6 text-3xl font-semibold tracking-tight">Accounts open soon</h2>
      <p className="text-muted mt-3 text-[16px] leading-relaxed text-pretty">
        {signup
          ? "Thanks for wanting in! We're still building accounts, so we didn't save anything you typed."
          : "Logging in isn't switched on yet, so we didn't send anything you typed."}{" "}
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

function Field({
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
  const id = label === "Your name" ? "name" : label.toLowerCase();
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

function inputClass(bad: boolean) {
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
