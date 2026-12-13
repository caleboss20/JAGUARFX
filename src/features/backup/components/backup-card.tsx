"use client";
/**
 * Settings > Backup: download all your Jaguar data as one file, and restore
 * it (backup.ts). Words only, no icons (the founder's rule, 13 Dec 2026).
 *
 * Restoring asks first, says what changes, and offers a backup of what you
 * have now. After writing, cloud save sends the restored items up before the
 * page reloads, so your other devices get them too.
 */
import { useRef, useState } from "react";
import { saveFile } from "@/lib/export/download";
import { pushNow } from "@/features/cloud/cloud-sync";
import {
  backupFileName,
  makeBackup,
  MAX_BACKUP_CHARS,
  readBackup,
  restoreBackup,
  type Backup,
} from "../backup";

/** How long the restore waits for cloud save before reloading anyway. */
const PUSH_WAIT_MS = 8000;

type Stage =
  | { kind: "idle" }
  | { kind: "saved"; items: number }
  | { kind: "error"; text: string }
  | { kind: "confirm"; backup: Backup; items: number }
  | { kind: "restoring" };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function downloadBackup(): number {
  const backup = makeBackup(localStorage, Date.now());
  saveFile(backupFileName(backup.createdAt), "application/json", JSON.stringify(backup));
  return Object.keys(backup.data).length;
}

export function BackupCard() {
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const fileInput = useRef<HTMLInputElement>(null);

  async function chooseFile(file: File | undefined) {
    if (!file) return;
    // Checked before reading, so a huge file never fills the page's memory.
    if (file.size > MAX_BACKUP_CHARS)
      return setStage({ kind: "error", text: "This file is too big to be a Jaguar backup." });
    const result = readBackup(await file.text().catch(() => ""));
    setStage(
      result.ok
        ? { kind: "confirm", backup: result.backup, items: result.items }
        : { kind: "error", text: result.reason },
    );
  }

  async function restore(backup: Backup) {
    setStage({ kind: "restoring" });
    const result = restoreBackup(localStorage, backup);
    if (!result.ok) return setStage({ kind: "error", text: result.reason });
    await Promise.race([pushNow(), new Promise((done) => setTimeout(done, PUSH_WAIT_MS))]);
    window.location.reload();
  }

  return (
    <div className="py-2">
      <p className="text-muted text-[12.5px] leading-relaxed">
        One file with all your Jaguar data: trades, journal, notes, drawings, plans and settings
        that follow you. Keep it somewhere safe; Restore puts it back, here or in another browser.
      </p>

      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStage({ kind: "saved", items: downloadBackup() })}
          className="bg-brand rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-white"
        >
          Download backup
        </button>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={stage.kind === "restoring"}
          className="border-border hover:bg-foreground/5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium disabled:opacity-60"
        >
          Restore from a file
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label="Choose a Jaguar backup file"
          className="sr-only"
          onChange={(e) => {
            void chooseFile(e.target.files?.[0]);
            e.target.value = ""; // the same file can be chosen again
          }}
        />
      </div>

      {stage.kind === "saved" && (
        <p className="text-muted mt-2 text-[12px]" role="status">
          Backup downloaded: {plural(stage.items, "item")}. Keep the file somewhere safe.
        </p>
      )}
      {stage.kind === "error" && (
        <p className="text-foreground mt-2 text-[12px]" role="alert">
          {stage.text}
        </p>
      )}
      {stage.kind === "restoring" && (
        <p className="text-muted mt-2 text-[12px]" role="status">
          Restoring, then reloading the page...
        </p>
      )}
      {stage.kind === "confirm" && (
        <div className="bg-foreground/[0.04] mt-2.5 rounded-lg p-3 text-[12.5px] leading-relaxed">
          <p>
            <span className="font-semibold">
              Backup from{" "}
              {stage.backup.createdAt
                ? new Date(stage.backup.createdAt).toLocaleDateString(undefined, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })
                : "an unknown date"}
              , {plural(stage.items, "item")}.
            </span>{" "}
            Restoring replaces those items here with the backup&apos;s copies. Anything the backup
            doesn&apos;t have stays as it is. Not sure? Download what you have now first.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void restore(stage.backup)}
              className="bg-brand rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-white"
            >
              Restore
            </button>
            <button
              type="button"
              onClick={() => downloadBackup()}
              className="border-border hover:bg-foreground/5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium"
            >
              Download what I have now
            </button>
            <button
              type="button"
              onClick={() => setStage({ kind: "idle" })}
              className="text-muted hover:text-foreground px-2 py-1.5 text-[12.5px]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
