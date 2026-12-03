"use client";
/**
 * Notes (/notes): your trading notebook.
 *
 *   ┌ left:  search, + New note, Pinned, All notes (newest first)
 *   └ right: the open note (title + text, saves as you type), or the
 *            templates to start from when nothing is open.
 *
 * Templates (note-templates.ts) include weekly and monthly reviews that come
 * FILLED IN with your numbers from the journal. Text helpers: "## " heading,
 * "- " bullet, "[ ] " tick box. Download any note as PDF, Word or text.
 */
import {
  CheckSquare,
  Download,
  Heading2,
  List,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { useReviews } from "@/features/journal/journal-store";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { ConfirmHost, confirmAction } from "@/features/trade/components/confirm-dialog";
import { useNow } from "@/features/plan/use-now";
import { downloadPdf, downloadText, downloadWord } from "../note-export";
import { fromTemplate, NOTE_TEMPLATES } from "../note-templates";
import { createNote, deleteNote, togglePin, updateNote, useNotes, type Note } from "../notes-store";

/** Read the clock only when a button is pressed (keeps rendering pure). */
const currentTime = () => Date.now();

export function NotesPage() {
  const notes = useNotes();
  const account = usePaperAccount();
  const reviews = useReviews();
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [choosing, setChoosing] = useState(false);
  const open = notes.find((n) => n.id === openId);

  const q = query.trim().toLowerCase();
  const shown = notes
    .filter((n) => !q || `${n.title}\n${n.body}`.toLowerCase().includes(q))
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
    setOpenId(createNote(n));
    setChoosing(false);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* ---- List ---- */}
      <aside className="border-border bg-surface h-fit rounded-xl border p-2 lg:sticky lg:top-6">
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
        <Editor key={open.id} note={open} onDeleted={() => setOpenId(null)} />
      ) : (
        <section className="border-border bg-surface rounded-xl border p-5">
          <h2 className="text-[16px] font-semibold tracking-tight">Start a note</h2>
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
  const preview = note.body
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
        <span className="truncate">{note.title || "Untitled note"}</span>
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

function Editor({ note, onDeleted }: { note: Note; onDeleted: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Grow the text box with its text (no inner scrollbar).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [note.body]);

  /** Put "## ", "- " or "[ ] " at the start of the line the cursor is on. */
  function prefix(p: string) {
    const el = ref.current;
    if (!el) return;
    const at = el.selectionStart;
    const lineStart = note.body.lastIndexOf("\n", at - 1) + 1;
    const body = note.body.slice(0, lineStart) + p + note.body.slice(lineStart);
    updateNote(note.id, { body });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(at + p.length, at + p.length);
    });
  }

  async function remove() {
    const ok = await confirmAction({
      title: `Delete "${note.title || "Untitled note"}"?`,
      body: "The note is removed from this browser for good.",
      confirmLabel: "Delete note",
      tone: "loss",
    });
    if (ok) {
      deleteNote(note.id);
      onDeleted();
    }
  }

  return (
    <section className="border-border bg-surface min-w-0 rounded-xl border">
      <div className="border-border flex flex-wrap items-center gap-1 border-b px-3 py-2">
        <Tool label="Heading" onClick={() => prefix("## ")}>
          <Heading2 className="size-4" />
        </Tool>
        <Tool label="Bullet point" onClick={() => prefix("- ")}>
          <List className="size-4" />
        </Tool>
        <Tool label="Tick box" onClick={() => prefix("[ ] ")}>
          <CheckSquare className="size-4" />
        </Tool>
        <span className="text-muted ml-1 hidden text-[11px] md:inline">Saves as you type</span>
        <div className="ml-auto flex items-center gap-1">
          <Tool label={note.pinned ? "Unpin" : "Pin to the top"} onClick={() => togglePin(note.id)}>
            {note.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
          </Tool>
          <DownloadMenu note={note} />
          <Tool label="Delete note" onClick={() => void remove()}>
            <Trash2 className="size-4" />
          </Tool>
        </div>
      </div>
      <div className="px-6 py-5">
        <input
          value={note.title}
          onChange={(e) => updateNote(note.id, { title: e.target.value })}
          placeholder="Title"
          className="placeholder:text-muted w-full bg-transparent text-[20px] font-semibold tracking-tight outline-none"
        />
        <textarea
          ref={ref}
          value={note.body}
          onChange={(e) => updateNote(note.id, { body: e.target.value })}
          placeholder="Start writing… What did you see in the market? What did you learn?"
          className="placeholder:text-muted mt-3 min-h-[50vh] w-full resize-none bg-transparent text-[13.5px] leading-relaxed outline-none"
        />
      </div>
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

function DownloadMenu({ note }: { note: Note }) {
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
                o.run(note);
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
