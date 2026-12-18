"use client";
/**
 * Showing your profile photo in one class. Always the person's own choice, asked
 * once in plain sight; "Not now" is remembered, and it can be changed at any time.
 */
import { useState } from "react";
import { Avatar } from "@/features/auth/components/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { useProfile } from "@/features/auth/profile";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import { SOFT_CARD } from "./figures";

/** The same for both sides; `seenBy` says who would see the photo. */
type Props = {
  classId: string;
  isShown: boolean;
  /** "your mentor" or "your students". */
  seenBy: string;
  onChoose: (show: boolean) => Promise<void>;
};

/** One click at a time, so a slow answer can't be overtaken by a second click. */
function useChoose(onChoose: Props["onChoose"]) {
  const [busy, setBusy] = useState(false);
  const choose = async (show: boolean) => {
    setBusy(true);
    await onChoose(show);
    setBusy(false);
  };
  return { busy, choose };
}

/** Asks until they answer. Nothing shows after that. */
export function PhotoPrompt({ classId, isShown, seenBy, onChoose }: Props) {
  const profile = useProfile();
  const [later, setLater] = useLocalPref<boolean>(`jaguar-class-photo-later-${classId}`, false);
  const { busy, choose } = useChoose(onChoose);
  if (isShown || later || !profile) return null;
  return (
    <section className={cn(SOFT_CARD, "flex flex-wrap items-center gap-x-4 gap-y-3 p-5")}>
      <Avatar name={profile.name} picture={profile.picture} className="size-12 text-[17px]" />
      <div className="min-w-52 flex-1">
        <h2 className="text-[15px] font-semibold">Let {seenBy} see who you are</h2>
        <p className="text-muted mt-0.5 text-[13.5px] leading-relaxed">
          {profile.picture
            ? "Your profile photo can show beside your name in this class."
            : "Add a profile photo in Settings first, then choose to show it here."}
        </p>
      </div>
      <div className="flex gap-2">
        {profile.picture ? (
          <Button className="h-10" disabled={busy} onClick={() => choose(true)}>
            Show my photo
          </Button>
        ) : (
          <ButtonLink href="/settings" className="h-10">
            Add a photo
          </ButtonLink>
        )}
        <Button variant="secondary" className="h-10" onClick={() => setLater(true)}>
          Not now
        </Button>
      </div>
    </section>
  );
}

/** The quiet way to change it later. */
export function PhotoSwitch({ isShown, seenBy, onChoose }: Props) {
  const profile = useProfile();
  const { busy, choose } = useChoose(onChoose);
  if (!isShown && !profile?.picture) return null;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => choose(!isShown)}
      className="text-[13px] font-medium underline underline-offset-2"
    >
      {isShown ? `Stop showing ${seenBy} my photo` : `Show ${seenBy} my photo`}
    </button>
  );
}
