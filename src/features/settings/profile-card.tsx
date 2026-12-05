"use client";
/**
 * Settings → Profile: your picture and the name Jaguar shows (sidebar).
 * Logged in: saved to your account. Guest: saved in this browser, with a
 * nudge to log in so it follows you everywhere.
 */
import { useRef, useState } from "react";
import Link from "next/link";
import { Camera, Check, LogOut, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/features/auth/components/avatar";
import { signOut } from "@/features/auth/auth-store";
import {
  PICTURE_TYPES,
  removePicture,
  saveName,
  savePicture,
  useProfile,
} from "@/features/auth/profile";

export function ProfileCard() {
  const profile = useProfile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState<"picture" | "name" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (!profile) return <section className="border-border bg-surface h-40 rounded-xl border" />;
  const typed = name ?? profile.name;

  const run = async (kind: "picture" | "name", fn: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    setSaved(false);
    try {
      await fn();
      if (kind === "name") {
        setName(null);
        setSaved(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="border-border bg-surface rounded-xl border px-4 py-4">
      <h2 className="text-muted pb-3 text-[10.5px] font-semibold tracking-[0.1em] uppercase">
        Profile
      </h2>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy !== null}
          aria-label={profile.picture ? "Change your picture" : "Add a picture"}
          className="group relative shrink-0 rounded-full"
        >
          <Avatar name={profile.name} picture={profile.picture} className="size-20 text-[28px]" />
          <span className="bg-foreground/55 absolute inset-0 grid place-items-center rounded-full text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <Camera className="size-5" aria-hidden />
          </span>
          {busy === "picture" && (
            <span className="bg-surface/70 absolute inset-0 grid place-items-center rounded-full text-[11px] font-medium">
              Saving...
            </span>
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={PICTURE_TYPES.join(",")}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void run("picture", () => savePicture(f));
          }}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{profile.name}</p>
          <p className="text-muted truncate text-[12.5px]">
            {profile.signedIn ? profile.email : "Guest: saved in this browser only"}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy !== null}
              className="border-border hover:bg-foreground/[0.04] inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium"
            >
              <Camera className="size-3.5" aria-hidden />
              {profile.picture ? "Change picture" : "Add a picture"}
            </button>
            {profile.picture && (
              <button
                type="button"
                onClick={() => void run("picture", removePicture)}
                disabled={busy !== null}
                className="text-muted hover:text-foreground inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[12.5px]"
              >
                <Trash2 className="size-3.5" aria-hidden />
                Remove
              </button>
            )}
          </div>
        </div>
      </div>

      <form
        className="border-border mt-4 flex flex-wrap items-end gap-2 border-t pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run("name", () => saveName(typed));
        }}
      >
        <label className="min-w-48 flex-1">
          <span className="text-[13px] font-medium">Your name</span>
          <span className="text-muted block text-[12px]">Shown in the sidebar.</span>
          <input
            value={typed}
            maxLength={60}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
            className="border-border bg-background focus:border-brand/60 mt-1.5 h-9 w-full rounded-md border px-3 text-[13px] outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={busy !== null || !typed.trim() || typed.trim() === profile.name}
          className="bg-brand inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-[13px] font-semibold text-white disabled:opacity-50"
        >
          {busy === "name" ? "Saving..." : "Save name"}
        </button>
        {saved && (
          <span className="text-muted flex h-9 items-center gap-1 text-[12.5px]">
            <Check className="size-3.5" aria-hidden /> Saved
          </span>
        )}
      </form>

      {error && (
        <p role="alert" className="text-loss mt-3 text-[12.5px]">
          {error}
        </p>
      )}

      <div
        className={cn(
          "border-border mt-4 flex flex-wrap items-center gap-3 border-t pt-4 text-[12.5px]",
        )}
      >
        {profile.signedIn ? (
          <>
            <p className="text-muted flex-1">Your name and picture follow you on every device.</p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="text-muted hover:text-foreground inline-flex items-center gap-1.5"
            >
              <LogOut className="size-3.5" aria-hidden />
              Log out
            </button>
          </>
        ) : (
          <>
            <p className="text-muted flex-1">Log in to keep your profile on every device.</p>
            <Link
              href="/login?next=/settings"
              className="text-foreground font-semibold hover:underline"
            >
              Log in or sign up
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
