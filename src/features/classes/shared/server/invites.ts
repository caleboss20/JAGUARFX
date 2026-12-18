"use client";
/**
 * The link and code a mentor gives students, kept only on the device where
 * they were made.
 *
 * The database makes both (class-server.ts, newInvite) and keeps only hashes,
 * so a copy of the database is no use to anyone who wants to get into a class.
 * It also means nobody, us included, can look them up again later. That is why
 * this file exists, and why its key is in DEVICE_KEYS (auth/data-owner.ts): the
 * cloud save and the backup file skip it, or they would hold in plain words
 * what the hashing hides.
 *
 * On another device the mentor makes a new link and code, which ends the old
 * ones. The card notices that by itself (components/invite-card.tsx).
 */
import { useLocalPref } from "@/features/trade/use-local-pref";
import { asRecord, parseStored } from "@/lib/stored";
import { isLink } from "./joining";

/** On this device only: see the first lines of the file. */
export const INVITES_KEY = "jaguar-class-invites";

/** Both halves of the way in. The database can't show either again. */
export type Invite = {
  /** The secret end of the address: /join/<link>. */
  link: string;
  /** "K7QM-4TXW": read out loud or sent apart from the link. */
  code: string;
  /** With the class's `inviteDays`, says when both end. */
  madeAt: number;
};

/** The saved invites by class id. Anything damaged is left out, so the mentor can make a new one. */
export function readInvites(raw: string): Record<string, Invite> {
  const saved = asRecord<Record<string, unknown>>(parseStored<unknown>(raw, {})) ?? {};
  return Object.fromEntries(
    Object.entries(saved).flatMap(([id, v]) => {
      const i = asRecord<Invite>(v);
      return i && isLink(i.link) && typeof i.code === "string" && Number.isFinite(i.madeAt)
        ? [[id, { link: i.link, code: i.code, madeAt: i.madeAt }]]
        : [];
    }),
  );
}

/** The invites kept here, by class id, and a way to keep a new one in place of the old. */
export function useInvites() {
  const [raw, setRaw] = useLocalPref<string>(INVITES_KEY, "");
  const invites = readInvites(raw);
  return {
    invites,
    keepInvite: (classId: string, invite: Invite) =>
      setRaw(JSON.stringify({ ...invites, [classId]: invite })),
  };
}
