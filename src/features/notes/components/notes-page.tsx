"use client";
/**
 * Notes (/notes): your trading notebook.
 *
 *   ┌ left:  search, + New note, Pinned, All notes (newest first).
 *   │        Can be folded away for a wide page, or resized by dragging
 *   │        its edge (list-width.ts; both remembered).
 *   └ right: the open note (title + text, saves as you type), or the
 *            templates to start from when nothing is open.
 *
 * Templates (note-templates.ts) include weekly and monthly reviews that come
 * FILLED IN with your numbers from the journal. The editor (rich-editor.tsx)
 * works like Google Docs: styles, bold, colour, lists, checklists, pictures.
 * Download any note as PDF, Word or text.
 */
import {
  ArrowRight,
  BookOpen,
  Check,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Plus,
  Search,
  Folder,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { bodyHtml, htmlToText, noteName, plainToHtml } from "../note-format";
import { dayKey } from "@/features/journal/journal-stats";
import { RichEditor } from "./rich-editor";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { useReviews } from "@/features/journal/journal-store";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { ConfirmHost, confirmAction } from "@/features/trade/components/confirm-dialog";
import { useNow } from "@/features/plan/use-now";
import { useLocalPref } from "@/features/trade/use-local-pref";
import {
  LIST_WIDTH_DEFAULT,
  LIST_WIDTH_MAX,
  LIST_WIDTH_MIN,
  LIST_WIDTH_STEP,
  dragListWidth,
  readListWidth,
} from "../list-width";
import { downloadPdf, downloadText, downloadWord } from "../note-export";
import { fromTemplate, NOTE_TEMPLATES } from "../note-templates";
import {
  createNote,
  deleteNote,
  getNotes,
  setJournalDay,
  setNoteFolder,
  togglePin,
  setNoteColor,
  NOTE_COLORS,
  type NoteColor,
  updateNote,
  useNotes,
  type Note,
} from "../notes-store";

/** Read the clock only when a button is pressed (keeps rendering pure). */
const currentTime = () => Date.now();

export function NotesPage() {
  const notes = useNotes();
  const account = usePaperAccount();
  const reviews = useReviews();
  // A link like /notes?note=<id> (from the journal) opens that note.
  const linked = useSearchParams().get("note");
  const [openId, setOpenId] = useState<string | null>(linked);
  const [query, setQuery] = useState("");
  const [choosing, setChoosing] = useState(false);
  /** The folder you're looking at ("all" = every note). */
  const [folder, setFolder] = useState<string>("all");
  const folders = [...new Set(notes.map((n) => n.folder).filter((f): f is string => !!f))].sort();
  // Fold the list away for a wide page to write and draw on.
  const [listHidden, setListHidden] = useLocalPref<boolean>("jaguar-notes-list-hidden", false);
  const [savedListWidth, setListWidth] = useLocalPref<number>(
    "jaguar-notes-list-width",
    LIST_WIDTH_DEFAULT,
  );
  const listWidth = readListWidth(savedListWidth);
  const listToggle = (
    <Tool
      label={listHidden ? "Show your notes list" : "Hide the notes list (wider page)"}
      onClick={() => setListHidden(!listHidden)}
    >
      {listHidden ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
    </Tool>
  );
  const open = notes.find((n) => n.id === openId);

  const q = query.trim().toLowerCase();
  const shown = notes
    .filter((n) => !q || `${n.title}\n${htmlToText(n.body)}`.toLowerCase().includes(q))
    .filter((n) => folder === "all" || n.folder === folder)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const pinned = shown.filter((n) => n.pinned);
  const rest = shown.filter((n) => !n.pinned);

  function startFrom(kind: string) {
    const n = fromTemplate(
      kind,
      currentTime(),
      account.closed,
      reviews,
      (s) => marketInfo(s)?.displayName ?? s,
    );
    const id = createNote({ ...n, body: plainToHtml(n.body) });
    if (folder !== "all") setNoteFolder(id, folder); // new notes land in the folder you're in
    setOpenId(id);
    setChoosing(false);
  }

  return (
    <div
      className={cn("grid gap-4", !listHidden && "lg:grid-cols-[var(--list-w)_minmax(0,1fr)]")}
      style={{ "--list-w": `${listWidth}px` } as React.CSSProperties}
    >
      {/* ---- List ---- */}
      <aside
        className={cn(
          "border-border bg-surface relative h-fit rounded-xl border p-2 lg:sticky lg:top-6",
          listHidden && "hidden",
        )}
      >
        <ListEdge width={listWidth} onWidth={setListWidth} onFold={() => setListHidden(true)} />
        <label className="bg-foreground/[0.04] flex h-8 items-center gap-2 rounded-md px-2.5">
          <Search className="text-muted size-3.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes"
            className="placeholder:text-muted min-w-0 flex-1 bg-transparent text-[12.5px] outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            setOpenId(null);
            setChoosing(true);
          }}
          className="bg-brand text-brand-foreground mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-md text-[12.5px] font-semibold hover:opacity-90"
        >
          <Plus className="size-3.5" /> New note
        </button>

        {folders.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1" role="tablist" aria-label="Folders">
            {["all", ...folders].map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={folder === f}
                onClick={() => setFolder(f)}
                className={cn(
                  "flex h-6 items-center gap-1 rounded-full border px-2 text-[11.5px]",
                  folder === f
                    ? "border-brand bg-brand/10 text-foreground font-medium"
                    : "border-border text-muted hover:text-foreground",
                )}
              >
                {f === "all" ? (
                  "All"
                ) : (
                  <>
                    <Folder className="size-3" aria-hidden /> {f}
                  </>
                )}
              </button>
            ))}
          </div>
        )}
        {pinned.length > 0 && <Heading>Pinned</Heading>}
        {pinned.map((n) => (
          <NoteItem
            key={n.id}
            note={n}
            selected={n.id === openId}
            onClick={() => setOpenId(n.id)}
          />
        ))}
        <Heading>{q ? `Found ${shown.length}` : `All notes · ${rest.length}`}</Heading>
        {rest.map((n) => (
          <NoteItem
            key={n.id}
            note={n}
            selected={n.id === openId}
            onClick={() => setOpenId(n.id)}
          />
        ))}
        {notes.length === 0 && (
          <p className="text-muted px-2 pb-2 text-[12px]">
            No notes yet. Press <b className="text-foreground">New note</b> to write your first.
          </p>
        )}
        {notes.length > 0 && shown.length === 0 && (
          <p className="text-muted px-2 pb-2 text-[12px]">No note matches “{query}”.</p>
        )}
      </aside>

      {/* ---- Open note, or templates ---- */}
      {open && !choosing ? (
        <Editor
          key={open.id}
          note={open}
          onDeleted={() => setOpenId(null)}
          listToggle={listToggle}
        />
      ) : (
        <section className="border-border bg-surface rounded-xl border p-5">
          <div className="flex items-center gap-2">
            {listToggle}
            <h2 className="text-[16px] font-semibold tracking-tight">Start a note</h2>
          </div>
          <p className="text-muted text-[12.5px]">
            Pick a starting point. The reviews come filled in with your numbers from the journal.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {NOTE_TEMPLATES.map((t) => (
              <button
                key={t.kind}
                type="button"
                onClick={() => startFrom(t.kind)}
                className="border-border hover:border-foreground/25 rounded-lg border p-3 text-left transition-colors"
              >
                <span className="block text-[13px] font-semibold">{t.name}</span>
                <span className="text-muted mt-0.5 block text-[11.5px]">{t.hint}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <ConfirmHost />
    </div>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted mt-3 px-2 pb-1 text-[10.5px] font-semibold tracking-[0.1em] uppercase">
      {children}
    </p>
  );
}

function NoteItem({
  note,
  selected,
  onClick,
}: {
  note: Note;
  selected: boolean;
  onClick: () => void;
}) {
  const now = useNow();
  const preview = htmlToText(note.body)
    .split("\n")
    .map((l) => l.replace(/^(## |- |\[[ x]\] )/i, "").trim())
    .find(Boolean);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full flex-col rounded-lg border px-2.5 py-2 text-left transition-colors",
        selected
          ? "border-border bg-surface-raised"
          : "hover:bg-foreground/[0.03] border-transparent",
      )}
    >
      <span className="flex items-center gap-1.5 text-[12.5px] font-semibold">
        {note.color && (
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ background: NOTE_COLORS[note.color] }}
            aria-label={`${note.color} tag`}
          />
        )}
        <span className="truncate">{noteName(note)}</span>
        {note.journalDay && (
          <BookOpen className="text-muted size-3 shrink-0" aria-label="In your journal" />
        )}
        {note.pinned && <Pin className="text-muted ml-auto size-3 shrink-0" />}
      </span>
      {preview && <span className="text-muted truncate text-[11.5px]">{preview}</span>}
      <span className="text-muted/80 text-[10.5px]">{ago(note.updatedAt, now)}</span>
    </button>
  );
}

function ago(ms: number, now: number) {
  if (!now) return "";
  const min = Math.floor((now - ms) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

function Editor({
  note,
  onDeleted,
  listToggle,
}: {
  note: Note;
  onDeleted: () => void;
  listToggle: React.ReactNode;
}) {
  // Typing is saved a moment after you pause (pictures make notes big, so we
  // don't write on every key). "Save note" writes straight away.
  const pending = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [status, setStatus] = useState<"saved" | "saving" | "just-saved">("saved");
  const id = note.id;

  // Save on leaving the note or closing the page.
  useEffect(() => {
    const flushNow = () => {
      window.clearTimeout(timer.current);
      if (pending.current !== null) updateNote(id, { body: pending.current });
      pending.current = null;
    };
    window.addEventListener("beforeunload", flushNow);
    return () => {
      window.removeEventListener("beforeunload", flushNow);
      flushNow();
    };
  }, [id]);

  function flush() {
    window.clearTimeout(timer.current);
    if (pending.current !== null) updateNote(id, { body: pending.current });
    pending.current = null;
  }

  function onChange(html: string) {
    pending.current = html;
    setStatus("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      flush();
      setStatus("saved");
    }, 800);
  }

  function save() {
    flush();
    setStatus("just-saved");
    window.setTimeout(() => setStatus("saved"), 2000);
  }

  async function remove() {
    const ok = await confirmAction({
      title: `Delete "${noteName(note)}"?`,
      body: "The note is removed from this browser for good.",
      confirmLabel: "Delete note",
      tone: "loss",
    });
    if (ok) {
      pending.current = null;
      deleteNote(id);
      onDeleted();
    }
  }

  return (
    <section className="border-border bg-surface min-w-0 rounded-xl border">
      <div className="flex flex-wrap items-center gap-2 px-6 pt-5 pb-3">
        <span className="-ml-2">{listToggle}</span>
        <input
          value={note.title}
          onChange={(e) => updateNote(id, { title: e.target.value })}
          placeholder="Title (optional)"
          aria-label="Note title"
          className="placeholder:text-muted min-w-0 flex-1 bg-transparent text-[22px] font-semibold tracking-tight outline-none"
        />
        <span className="text-muted text-[11.5px]" aria-live="polite">
          {status === "saving" ? "Saving…" : "All changes saved"}
        </span>
        <button
          type="button"
          onClick={save}
          className="bg-brand text-brand-foreground flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-semibold hover:opacity-90"
        >
          {status === "just-saved" ? (
            <>
              <Check className="size-3.5" /> Saved
            </>
          ) : (
            "Save note"
          )}
        </button>
        <JournalButton note={note} />
        <FolderPicker note={note} />
        <ColorTags note={note} />
        <Tool label={note.pinned ? "Unpin" : "Pin to the top"} onClick={() => togglePin(id)}>
          {note.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
        </Tool>
        <DownloadMenu note={note} beforeDownload={flush} />
        <Tool label="Delete note" onClick={() => void remove()}>
          <Trash2 className="size-4" />
        </Tool>
      </div>
      <RichEditor content={bodyHtml(note.body)} onChange={onChange} />
    </section>
  );
}

function Tool({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-8 place-items-center rounded-md"
    >
      {children}
    </button>
  );
}

function DownloadMenu({ note, beforeDownload }: { note: Note; beforeDownload: () => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  const options = [
    { label: "PDF", hint: "Choose “Save as PDF” in the window that opens", run: downloadPdf },
    { label: "Word (.doc)", hint: "Opens in Word and Google Docs", run: downloadWord },
    { label: "Text (.txt)", hint: "Plain text, exactly as written", run: downloadText },
  ];
  return (
    <div ref={rootRef} className="relative">
      <Tool label="Download" onClick={() => setOpen((o) => !o)}>
        <Download className="size-4" />
      </Tool>
      {open && (
        <div
          role="menu"
          className="border-border bg-surface absolute top-full right-0 z-50 mt-1 w-60 rounded-xl border p-1.5 shadow-lg"
        >
          <p className="text-muted px-2.5 pt-1 pb-1.5 text-[11px]">Download this note as</p>
          {options.map((o) => (
            <button
              key={o.label}
              type="button"
              role="menuitem"
              onClick={() => {
                beforeDownload();
                // Use the freshest copy (just saved above).
                o.run(getNotes().find((n) => n.id === note.id) ?? note);
                setOpen(false);
              }}
              className="hover:bg-foreground/[0.05] block w-full rounded-md px-2.5 py-1.5 text-left"
            >
              <span className="block text-[12.5px] font-medium">{o.label}</span>
              <span className="text-muted block text-[11px]">{o.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * "Add to journal": pick a day and the note shows on that day in the journal
 * calendar (and in the day's replay), next to that day's trades.
 */
function JournalButton({ note }: { note: Note }) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(note.journalDay ?? "");
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  const label = (d: string) =>
    new Date(`${d}T12:00`).toLocaleDateString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
    });

  return (
    <div ref={rootRef} className="relative">
      {note.journalDay ? (
        <button
          type="button"
          onClick={() => {
            setDay(note.journalDay!);
            setOpen((o) => !o);
          }}
          title="This note is in your journal. Click to change the day or remove it."
          className="bg-brand/10 text-brand-ink flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium"
        >
          <BookOpen className="size-3.5" /> Journal · {label(note.journalDay)}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setDay(dayKey(currentTime()));
            setOpen((o) => !o);
          }}
          title="Show this note on a day in your journal"
          className="border-border hover:bg-foreground/[0.04] flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium"
        >
          <BookOpen className="size-3.5" /> Add to journal
        </button>
      )}
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1 w-64 rounded-xl border p-3 shadow-lg">
          <p className="text-[12.5px] font-semibold">Add to which day?</p>
          <p className="text-muted mt-0.5 text-[11.5px]">
            It shows on that day in your journal, next to the day&apos;s trades.
          </p>
          <input
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="border-border bg-surface mt-2 h-9 w-full rounded-md border px-2 text-[13px]"
          />
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              disabled={!day}
              onClick={() => {
                setJournalDay(note.id, day);
                setOpen(false);
              }}
              className="bg-brand text-brand-foreground h-8 flex-1 rounded-md text-[12px] font-semibold disabled:opacity-50"
            >
              {note.journalDay ? "Move to this day" : "Add to journal"}
            </button>
            {note.journalDay && (
              <button
                type="button"
                onClick={() => {
                  setJournalDay(note.id, undefined);
                  setOpen(false);
                }}
                title="Take it off the journal (the note stays in Notes)"
                className="border-border hover:bg-foreground/[0.04] flex h-8 items-center gap-1 rounded-md border px-2 text-[12px]"
              >
                <X className="size-3.5" /> Remove
              </button>
            )}
          </div>
          {note.journalDay && (
            <Link
              href={`/journal?day=${note.journalDay}`}
              className="text-brand-ink group mt-2 flex items-center gap-1 text-[12px] font-semibold hover:underline"
            >
              Open that day in the journal{" "}
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

/** Which folder this note is in: pick one, make a new one, or none. */
function FolderPicker({ note }: { note: Note }) {
  const folders = [
    ...new Set(
      getNotes()
        .map((n) => n.folder)
        .filter((f): f is string => !!f),
    ),
  ].sort();
  const [making, setMaking] = useState(false);
  const [name, setName] = useState("");
  if (making)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) setNoteFolder(note.id, name);
          setMaking(false);
          setName("");
        }}
        className="flex items-center gap-1"
      >
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => setMaking(false)}
          placeholder="Folder name"
          maxLength={30}
          aria-label="New folder name"
          className="border-border focus:border-brand h-8 w-32 rounded-md border bg-transparent px-2 text-[12.5px] outline-none"
        />
      </form>
    );
  return (
    <label className="text-muted flex items-center gap-1 text-[12px]" title="Folder">
      <Folder className="size-4" aria-hidden />
      <select
        value={note.folder ?? ""}
        onChange={(e) => {
          if (e.target.value === "__new") setMaking(true);
          else setNoteFolder(note.id, e.target.value || undefined);
        }}
        aria-label="Folder"
        className="border-border bg-surface text-foreground h-8 max-w-32 rounded-md border px-1.5 text-[12.5px]"
      >
        <option value="">No folder</option>
        {folders.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
        <option value="__new">New folder…</option>
      </select>
    </label>
  );
}

/** Colour tag: a row of dots; the chosen one again removes it. */
function ColorTags({ note }: { note: Note }) {
  return (
    <div className="flex items-center gap-1 px-1" role="group" aria-label="Colour tag">
      {(Object.keys(NOTE_COLORS) as NoteColor[]).map((c) => (
        <button
          key={c}
          type="button"
          title={note.color === c ? `Remove the ${c} tag` : `Tag ${c}`}
          aria-pressed={note.color === c}
          onClick={() => setNoteColor(note.id, note.color === c ? undefined : c)}
          className={cn(
            "size-4 rounded-full ring-offset-2 ring-offset-[var(--color-surface)] transition-transform hover:scale-110",
            note.color === c && "ring-foreground/60 ring-2",
          )}
          style={{ background: NOTE_COLORS[c] }}
        />
      ))}
    </div>
  );
}

/**
 * The list's right edge: drag it to resize the list (and so the note), or
 * use the arrow keys on it. Dragged very narrow, the list folds away; the
 * button in the note's toolbar brings it back. Double-click: back to normal.
 */
function ListEdge({
  width,
  onWidth,
  onFold,
}: {
  width: number;
  onWidth: (width: number) => void;
  onFold: () => void;
}) {
  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const next = dragListWidth(startWidth, ev.clientX - startX);
      if (!next.fold) onWidth(next.width);
    };
    const up = (ev: PointerEvent) => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      if (dragListWidth(startWidth, ev.clientX - startX).fold) onFold();
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the notes list"
      aria-valuenow={width}
      aria-valuemin={LIST_WIDTH_MIN}
      aria-valuemax={LIST_WIDTH_MAX}
      tabIndex={0}
      title="Drag to resize the list (drag it right off to hide it). Double-click for the normal width."
      onPointerDown={startDrag}
      onDoubleClick={() => onWidth(LIST_WIDTH_DEFAULT)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onWidth(readListWidth(width - LIST_WIDTH_STEP));
        else if (e.key === "ArrowRight") onWidth(readListWidth(width + LIST_WIDTH_STEP));
        else return;
        e.preventDefault();
      }}
      className="group absolute inset-y-2 -right-[11px] z-10 hidden w-[9px] cursor-col-resize touch-none justify-center outline-none lg:flex"
    >
      <span className="bg-border group-hover:bg-brand group-focus-visible:bg-brand h-full w-px transition-colors" />
    </div>
  );
}
