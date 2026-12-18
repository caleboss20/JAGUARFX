/**
 * The rules for accounts, in one place (pure, tested in auth-rules.test.ts).
 *
 *   Password   at least 8 characters, a letter and a number, not your email,
 *              not one of the passwords everyone tries first
 *   Strength   weak / okay / strong, shown as you type
 *   Attempts   5 wrong passwords in a row: wait a minute (guessing is slow)
 *   Errors     Supabase's messages turned into plain words
 */

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_PASSWORD = 8;
export const MAX_ATTEMPTS = 5;
export const LOCK_MS = 60_000;

const COMMON = new Set([
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "qwertyuiop",
  "iloveyou1",
  "abc12345",
  "trading123",
  "jaguar123",
  "forex123",
  "bitcoin123",
  "letmein1",
  "welcome1",
  "11111111",
  "00000000",
]);

/** What's wrong with a new password, or null when it's fine. */
export function passwordProblem(password: string, email = ""): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (password.length > 72) return "That's too long. Use 72 characters or fewer.";
  if (!/[a-z]/i.test(password) || !/\d/.test(password))
    return "Use at least one letter and one number.";
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return "That's one of the first passwords people guess. Pick another.";
  const name = email.toLowerCase().split("@")[0];
  if (name.length >= 4 && lower.includes(name))
    return "Don't use your email name in your password.";
  return null;
}

/** 0 = weak, 1 = okay, 2 = strong. Only meaningful once the rules above pass. */
export function passwordStrength(password: string): 0 | 1 | 2 {
  let kinds = 0;
  if (/[a-z]/.test(password)) kinds++;
  if (/[A-Z]/.test(password)) kinds++;
  if (/\d/.test(password)) kinds++;
  if (/[^a-z0-9]/i.test(password)) kinds++;
  if (password.length >= 14 || (password.length >= 11 && kinds >= 3)) return 2;
  if (password.length >= 10 || kinds >= 3) return 1;
  return 0;
}

/** Too many wrong passwords: how long to wait (ms), or 0. */
export function lockLeft(fails: number, lastFailAt: number, now: number): number {
  if (fails < MAX_ATTEMPTS) return 0;
  return Math.max(0, lastFailAt + LOCK_MS - now);
}

/** Supabase's error message, said plainly. */
export function friendlyError(message: string | undefined): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("invalid login credentials")) return "That email or password isn't right.";
  if (m.includes("email not confirmed"))
    return "Please confirm your email first: open the link we sent you.";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "There's already an account with this email. Log in instead.";
  if (m.includes("email address") && m.includes("invalid"))
    return "That email address can't receive mail. Check it, or use another one.";
  if (m.includes("sending") && m.includes("email"))
    return "We couldn't send the email just now. Try again in a few minutes.";
  // Asked for the same email again too soon: Supabase says how many seconds.
  const secs = m.match(/after (\d+) seconds?/);
  if (m.includes("security purposes") && secs)
    return `We just sent you an email. Wait ${secs[1]} seconds before asking for another one.`;
  // Supabase's built-in email sender only sends a few emails an hour, for the whole site.
  if (m.includes("email rate limit"))
    return "Jaguar has sent its emails for this hour. Please try again in an hour.";
  if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes"))
    return "Too many tries from this connection in a short time. Wait a few minutes, then try again.";
  if (m.includes("password") && (m.includes("weak") || m.includes("at least")))
    return "That password is too easy to guess. Make it longer, with letters and numbers.";
  if (m.includes("same") && m.includes("password"))
    return "That's your current password. Pick a new one.";
  if (m.includes("fetch") || m.includes("network"))
    return "Couldn't reach Jaguar's servers. Check your internet and try again.";
  return "Something went wrong. Please try again.";
}

/**
 * Where to go after logging in (?next=/journal), else the Dashboard. Only pages
 * on this site: browsers read "//x.com" and "/\\x.com" as another website.
 */
export function safeNext(next: string | null): string {
  return next && /^\/(?![/\\])/.test(next) && !/[\u0000-\u001f]/.test(next) ? next : "/dashboard";
}

/**
 * Where the link in the confirmation email leads. A student goes back to their
 * mentor's invite, which they may not find again; everyone else starts on the
 * Dashboard. Supabase only follows addresses on its own allowed list (Redirect
 * URLs in its dashboard) and opens the homepage for any other, so a new place
 * here must be allowed there too.
 */
export const afterConfirming = (next: string): string =>
  next.startsWith("/join/") ? next : "/dashboard";
