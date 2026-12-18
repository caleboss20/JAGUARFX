"use client";
/** A quiet link that asks "are you sure?" in the same place before it does anything. */
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function AskFirst({
  action,
  label,
  yes,
  no,
  disabled = false,
  onYes,
}: {
  action: string;
  /** For screen readers: the action and who or what it is about. */
  label: string;
  yes: string;
  no: string;
  disabled?: boolean;
  onYes: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button
        type="button"
        aria-label={label}
        onClick={() => setAsking(true)}
        className="text-muted text-[13px] font-medium underline underline-offset-2"
      >
        {action}
      </button>
    );
  return (
    <div className="flex items-center gap-3">
      <Button variant="secondary" className="h-9" disabled={disabled} onClick={onYes}>
        {yes}
      </Button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        className="text-[13px] font-medium underline underline-offset-2"
      >
        {no}
      </button>
    </div>
  );
}
