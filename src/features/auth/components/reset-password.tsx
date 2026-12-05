"use client";
/**
 * /reset-password: where the "Forgot password?" email lands. The link signs
 * you in for this one step (Supabase reads it from the address), then you
 * pick a new password with the same rules as sign up.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, KeyRound } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { doneResetting, useAccount } from "../auth-store";
import { friendlyError, passwordProblem, passwordStrength } from "../auth-rules";
import { Field, inputClass, StrengthMeter } from "./auth-screen";

export function ResetPassword() {
  const account = useAccount();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const problem = password ? passwordProblem(password, account?.email) : null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = passwordProblem(password, account?.email);
    if (p) return setError(p);
    setBusy(true);
    const res = await supabase()?.auth.updateUser({ password });
    setBusy(false);
    if (!res || res.error) return setError(friendlyError(res?.error?.message));
    doneResetting();
    router.push("/dashboard");
  };

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-[460px]">
        <Logo />
        {account === undefined ? (
          <p className="text-muted mt-10 text-[15px]">Checking your link...</p>
        ) : account === null ? (
          <div className="mt-10">
            <h1 className="text-3xl font-semibold tracking-tight">This link has run out</h1>
            <p className="text-muted mt-3 text-[16px] leading-relaxed">
              Reset links work once and only for a short time. Ask for a new one from the log in
              page (&quot;Forgot password?&quot;).
            </p>
            <Link
              href="/login"
              className="bg-brand text-brand-foreground mt-8 flex h-14 items-center justify-center gap-2 rounded-xl text-base font-semibold"
            >
              Back to log in
              <ArrowRight className="size-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={save} noValidate className="mt-10 space-y-5">
            <span className="bg-brand text-brand-foreground grid size-12 place-items-center rounded-2xl">
              <KeyRound className="size-5" aria-hidden />
            </span>
            <div>
              <h1 className="text-3xl font-semibold tracking-tight">Choose a new password</h1>
              <p className="text-muted mt-2 text-[15px]">For {account.email}</p>
            </div>
            <Field
              label="New password"
              error={error ?? undefined}
              hint="At least 8 characters, with a letter and a number."
            >
              <div className="relative">
                <input
                  id="new-password"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  maxLength={72}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  className={cn(inputClass(!!error), "pr-14")}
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
              {password && !problem && <StrengthMeter level={passwordStrength(password)} />}
            </Field>
            <button
              type="submit"
              disabled={busy}
              className="bg-brand text-brand-foreground hover:bg-brand/90 flex h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold transition-colors disabled:opacity-60"
            >
              {busy ? "Saving..." : "Save my new password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
