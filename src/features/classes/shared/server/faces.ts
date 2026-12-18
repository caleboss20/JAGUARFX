/**
 * Where a person's profile photo is. Every photo has the same address, made from
 * the person's own id, so the database only says yes or no (class_show_photo)
 * and nobody can put another address here.
 */
import { supabase } from "@/lib/supabase";
import { asRecord } from "@/lib/stored";

/** Only a proper id may go into an address, so a row can't point the picture elsewhere. */
const isId = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

/** `since`: when they switched it on, so browsers fetch a changed photo again. */
export function photoOf(person: unknown, since: unknown): string | undefined {
  const at = typeof since === "string" ? Date.parse(since) : NaN;
  const sb = supabase();
  if (!sb || !isId(person) || !Number.isFinite(at)) return undefined;
  const { publicUrl } = sb.storage.from("avatars").getPublicUrl(`${person}/avatar.webp`).data;
  return `${publicUrl}?v=${at}`;
}

/** The mentor's photo, as a student's answers carry it. */
export const readPhoto = (v: unknown) => {
  const photo = asRecord<{ person: unknown; at: unknown }>(v);
  return photo ? photoOf(photo.person, photo.at) : undefined;
};
