"use client";
/**
 * Your profile: the name and picture Jaguar shows (sidebar, Settings).
 *
 *   Logged in   name and picture live in your account (Supabase): the picture
 *               in the "avatars" storage bucket, its address on your account.
 *               They follow you to every device.
 *   Guest       kept in this browser (a small picture, about 20 KB).
 *
 * Pictures are cropped to a square from the middle and shrunk to 256 x 256
 * before saving, so a 5 MB phone photo becomes a few KB.
 */
import { useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { useAccount } from "./auth-store";

export type Profile = {
  name: string;
  picture: string | null;
  email: string | null;
  signedIn: boolean;
};

const GUEST_KEY = "jaguar-profile";
type Guest = { name?: string; picture?: string };

// ---- Guest profile (this browser) ----
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Guest } = { raw: null, value: {} };

function readGuest(): Guest {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(GUEST_KEY);
  } catch {}
  if (raw !== cache.raw) {
    let value: Guest = {};
    try {
      value = raw ? (JSON.parse(raw) as Guest) : {};
    } catch {}
    cache = { raw, value };
  }
  return cache.value;
}

function writeGuest(next: Guest) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(next));
  } catch {
    throw new Error("This browser won't let Jaguar save. Check it isn't in private mode.");
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === GUEST_KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

const EMPTY: Guest = {};

/** Who you are, for display. `undefined` while the account is still loading. */
export function useProfile(): Profile | undefined {
  const account = useAccount();
  const guest = useSyncExternalStore(subscribe, readGuest, () => EMPTY);
  if (account === undefined) return undefined;
  if (account)
    return { name: account.name, picture: account.avatar, email: account.email, signedIn: true };
  return {
    name: guest.name?.trim() || "Trader",
    picture: guest.picture ?? null,
    email: null,
    signedIn: false,
  };
}

// ---- Saving ----

export async function saveName(name: string): Promise<void> {
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new Error("Please type a name.");
  const sb = supabase();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  if (sb && data.session) {
    const { error } = await sb.auth.updateUser({ data: { name: clean } });
    if (error) throw new Error("Couldn't save your name. Check your internet and try again.");
    return;
  }
  writeGuest({ ...readGuest(), name: clean });
}

export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_INPUT = 10 * 1024 * 1024;

/** Crop to a centred square and shrink to `size` px. */
export async function squarePicture(file: File, size = 256): Promise<Blob> {
  if (!PICTURE_TYPES.includes(file.type)) throw new Error("Pick a photo (JPG, PNG, WebP or GIF).");
  if (file.size > MAX_INPUT) throw new Error("That picture is over 10 MB. Pick a smaller one.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Couldn't open that picture. Try another one.");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  );
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Couldn't prepare that picture."))),
      "image/webp",
      0.85,
    ),
  );
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Couldn't read that picture."));
    r.readAsDataURL(blob);
  });
}

/** Save a new picture: to your account when logged in, else to this browser. */
export async function savePicture(file: File): Promise<void> {
  const blob = await squarePicture(file);
  const sb = supabase();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  const user = data.session?.user;
  if (sb && user) {
    const path = `${user.id}/avatar.webp`;
    const up = await sb.storage
      .from("avatars")
      .upload(path, blob, { upsert: true, contentType: "image/webp", cacheControl: "3600" });
    if (up.error)
      throw new Error(
        up.error.message.toLowerCase().includes("bucket")
          ? "Picture storage isn't set up yet on Jaguar's server."
          : "Couldn't upload your picture. Check your internet and try again.",
      );
    const url = `${sb.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    const { error } = await sb.auth.updateUser({ data: { avatar_url: url } });
    if (error) throw new Error("Couldn't save your picture. Try again.");
    return;
  }
  writeGuest({ ...readGuest(), picture: await toDataUrl(blob) });
}

export async function removePicture(): Promise<void> {
  const sb = supabase();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  const user = data.session?.user;
  if (sb && user) {
    await sb.storage.from("avatars").remove([`${user.id}/avatar.webp`]);
    const { error } = await sb.auth.updateUser({ data: { avatar_url: null } });
    if (error) throw new Error("Couldn't remove your picture. Try again.");
    return;
  }
  const { picture: _gone, ...rest } = readGuest();
  void _gone;
  writeGuest(rest);
}
