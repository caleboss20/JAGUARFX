/**
 * Your notes, saved in this browser (localStorage), like the rest of Jaguar.
 *
 * A note is a title and plain text. Lines starting with "## " are headings,
 * "- " bullets and "[ ] " / "[x] " tick boxes (the editor's toolbar adds them).
 * Pinned notes stay at the top of the list.
 */
import { asList } from "@/lib/stored";
import { useSyncExternalStore } from "react";

/** Colour tags. Not green or red: those mean profit and loss in Jaguar. */
export const NOTE_COLORS = {
  blue: "#3b82f6",
  purple: "#8b5cf6",
  teal: "#14b8a6",
  pink: "#ec4899",
  amber: "#f59e0b",
  gray: "#94a3b8",
} as const;
export type NoteColor = keyof typeof NOTE_COLORS;

export type Note = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  /** The folder it lives in ("Strategies", "Reviews"...); none = loose. */
  folder?: string;
  /** Added to the journal on this day ("2026-12-03"); shows on that calendar day. */
  journalDay?: string;
  /** Which template it started from ("blank", "weekly"...), for its icon. */
  kind: string;
  /** A colour tag to find it at a glance (none = no tag). */
  color?: NoteColor;
  createdAt: number;
  updatedAt: number;
};

const KEY = "jaguar-notes-v1";
const EMPTY: Note[] = [];

const memory = new Map<string, string>();
let cache: { raw: string | null; value: Note[] } = { raw: null, value: EMPTY };
const listeners = new Set<() => void>();

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory.get(KEY) ?? null;
  }
}

export function getNotes(): Note[] {
  const raw = readRaw();
  if (raw !== cache.raw) {
    let value = EMPTY;
    try {
      value = raw ? asList<Note>(JSON.parse(raw)) : EMPTY;
    } catch {
      /* corrupted: start fresh */
    }
    cache = { raw, value };
  }
  return cache.value;
}

function commit(next: Note[]) {
  const raw = JSON.stringify(next);
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    memory.set(KEY, raw);
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useNotes(): Note[] {
  return useSyncExternalStore(subscribe, getNotes, () => EMPTY);
}

export function createNote(from: Pick<Note, "title" | "body" | "kind">): string {
  const now = Date.now();
  const note: Note = {
    ...from,
    id: crypto.randomUUID(),
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };
  commit([note, ...getNotes()]);
  return note.id;
}

export function updateNote(id: string, patch: Partial<Pick<Note, "title" | "body">>) {
  commit(getNotes().map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)));
}

/** Show a note on a journal day (or take it off with undefined). */
export function setJournalDay(id: string, day: string | undefined) {
  commit(getNotes().map((n) => (n.id === id ? { ...n, journalDay: day } : n)));
}

/** Put a note in a folder (a new name makes a new folder), or take it out. */
export function setNoteFolder(id: string, folder: string | undefined) {
  const name = folder?.trim().slice(0, 30) || undefined;
  commit(getNotes().map((n) => (n.id === id ? { ...n, folder: name } : n)));
}

export function setNoteColor(id: string, color: NoteColor | undefined) {
  commit(getNotes().map((n) => (n.id === id ? { ...n, color } : n)));
}

export function togglePin(id: string) {
  commit(getNotes().map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)));
}

export function deleteNote(id: string) {
  commit(getNotes().filter((n) => n.id !== id));
}
