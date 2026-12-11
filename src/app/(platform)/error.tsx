"use client";
/** A page that breaks says so in plain words, instead of going blank. */
import Link from "next/link";
import { useEffect } from "react";

export default function PlatformError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div
      role="alert"
      className="flex min-h-[70vh] flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <h1 className="text-xl font-semibold">This page stopped working</h1>
      <p className="text-muted max-w-md text-sm">
        Your trades, journal and notes are still saved. Try the page again; if it keeps happening,
        reload the browser tab.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => retry()}
          className="bg-brand text-brand-foreground h-9 rounded-md px-4 text-sm font-semibold"
        >
          Try again
        </button>
        <Link
          href="/dashboard"
          className="border-border flex h-9 items-center rounded-md border px-4 text-sm font-medium"
        >
          Dashboard
        </Link>
      </div>
    </div>
  );
}
