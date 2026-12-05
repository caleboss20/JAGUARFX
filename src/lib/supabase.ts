/**
 * The Supabase connection (accounts now, cloud save next).
 *
 * Browser only for now: the session (who you are) is kept in this browser by
 * Supabase itself, and every table is locked so each person can only read and
 * write their own rows (row level security, set up in Supabase).
 *
 * The URL and publishable key are public by design (they ship in the website).
 * Nothing secret belongs here: the service role key never goes in the app.
 *
 * No keys set (a fresh clone, a preview without them)? `supabase()` returns
 * null and Jaguar works exactly as before, in this browser only.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when accounts can be used (both values are set). */
export const accountsOn = !!(URL && KEY);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!accountsOn || typeof window === "undefined") return null;
  client ??= createClient(URL!, KEY!, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Links in emails (confirm, reset password) carry the sign-in in the URL.
      // "implicit" works even when the link is opened in another browser.
      detectSessionInUrl: true,
      flowType: "implicit",
    },
  });
  return client;
}
