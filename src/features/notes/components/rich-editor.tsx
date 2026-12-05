"use client";
/**
 * The note editor: a simple word processor, like Google Docs.
 *
 *   ↶ ↷ | Normal text ▾ | 14 ▾ | B I U S | A (colour) 🖍 (highlight) | 🔗 🖼 |
 *   • 1. ☑ | ⟸ ≡ ⟹ | ❝ — | clear formatting
 *   ✎ Draw: a pen drawing block (ink-block.tsx), like an exercise book
 *
 * Built on TipTap (tiptap.dev, open source). Text is saved as HTML a moment
 * after you stop typing; the Save button saves straight away and shows
 * "Saved". Pictures (insert, paste or drop) are shrunk first so they fit in
 * this browser's storage.
 */
import { VoiceButton } from "@/components/ui/voice-button";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { InkNode } from "./ink-block";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  PenLine,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Shrink a picture to at most 1200px wide, as a JPEG (keeps notes light). */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new window.Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = Math.min(1, 1200 / img.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function insertImages(editor: Editor, files: File[]) {
  for (const f of files.filter((f) => f.type.startsWith("image/")))
    editor
      .chain()
      .focus()
      .setImage({ src: await shrinkImage(f) })
      .run();
}

export function RichEditor({
  content,
  onChange,
}: {
  content: string;
  onChange: (html: string) => void;
}) {
  const editorRef = useRef<Editor | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  // Built ONCE. TipTap re-applies its settings whenever this object changes,
  // and that rebuilds drawings mid-stroke (lines broke into pieces after each
  // autosave). The text you open with is only needed the first time.
  const [options] = useState(() => ({
    immediatelyRender: false, // the page is server-rendered first
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] as (1 | 2 | 3)[] },
        link: { openOnClick: false, autolink: true },
      }),
      TextStyleKit,
      Highlight,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Image.configure({ allowBase64: true }),
      InkNode,
      Placeholder.configure({
        placeholder: "Start writing… What did you see in the market? What did you learn?",
      }),
    ],
    content,
    editorProps: {
      attributes: { class: "note-doc min-h-[50vh] outline-none" },
      // Paste or drop pictures straight into the note.
      handlePaste: (_view: unknown, event: ClipboardEvent) => {
        const files = [...(event.clipboardData?.files ?? [])];
        if (!files.some((f) => f.type.startsWith("image/")) || !editorRef.current) return false;
        void insertImages(editorRef.current, files);
        return true;
      },
      handleDrop: (_view: unknown, event: DragEvent) => {
        const files = [...(event.dataTransfer?.files ?? [])];
        if (!files.some((f) => f.type.startsWith("image/")) || !editorRef.current) return false;
        void insertImages(editorRef.current, files);
        return true;
      },
    },
    onCreate: ({ editor }: { editor: Editor }) => {
      editorRef.current = editor;
    },
    onUpdate: ({ editor }: { editor: Editor }) => onChangeRef.current(editor.getHTML()),
  }));
  const editor = useEditor(options);

  if (!editor) return <div className="min-h-[50vh]" />;
  return (
    <div>
      <Toolbar editor={editor} />
      <EditorContent editor={editor} className="px-6 pb-6" />
    </div>
  );
}

const STYLES = [
  { label: "Normal text", level: 0 },
  { label: "Title", level: 1 },
  { label: "Heading", level: 2 },
  { label: "Subheading", level: 3 },
] as const;

const SIZES = ["12px", "14px", "16px", "18px", "24px", "32px"];

const COLORS = [
  { name: "Default", value: "" },
  { name: "Grey", value: "#6b7280" },
  { name: "Red", value: "#dc2626" },
  { name: "Orange", value: "#ea580c" },
  { name: "Green", value: "#16a34a" },
  { name: "Blue", value: "#2563eb" },
  { name: "Purple", value: "#7c3aed" },
];

function Toolbar({ editor }: { editor: Editor }) {
  const fileRef = useRef<HTMLInputElement>(null);
  // Re-render the toolbar when the selection's formatting changes.
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      level: ([1, 2, 3] as const).find((l) => e.isActive("heading", { level: l })) ?? 0,
      size: (e.getAttributes("textStyle").fontSize as string | undefined) ?? "",
      color: (e.getAttributes("textStyle").color as string | undefined) ?? "",
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      highlight: e.isActive("highlight"),
      link: e.isActive("link"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      center: e.isActive({ textAlign: "center" }),
      right: e.isActive({ textAlign: "right" }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();

  function setLink() {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link address (leave empty to remove the link)", prev ?? "https://");
    if (url === null) return;
    if (!url.trim() || url === "https://") c().unsetLink().run();
    else c().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  return (
    <div className="border-border bg-surface sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b px-2 py-1.5">
      <VoiceButton className="mr-1" onText={(t) => c().insertContent(`${t} `).run()} />
      <Btn label="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={() => c().undo().run()}>
        <Undo2 />
      </Btn>
      <Btn label="Redo (Ctrl+Y)" disabled={!s.canRedo} onClick={() => c().redo().run()}>
        <Redo2 />
      </Btn>
      <Sep />
      <select
        aria-label="Text style"
        value={s.level}
        onChange={(e) => {
          const l = Number(e.target.value) as 0 | 1 | 2 | 3;
          if (l === 0) c().setParagraph().run();
          else c().setHeading({ level: l }).run();
        }}
        className="hover:bg-foreground/5 h-8 rounded-md bg-transparent px-1.5 text-[12.5px]"
      >
        {STYLES.map((o) => (
          <option key={o.level} value={o.level}>
            {o.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Text size"
        title="Text size"
        value={s.size}
        onChange={(e) =>
          e.target.value ? c().setFontSize(e.target.value).run() : c().unsetFontSize().run()
        }
        className="hover:bg-foreground/5 tabular h-8 rounded-md bg-transparent px-1.5 text-[12.5px]"
      >
        <option value="">Size</option>
        {SIZES.map((x) => (
          <option key={x} value={x}>
            {parseInt(x)}
          </option>
        ))}
      </select>
      <Sep />
      <Btn label="Bold (Ctrl+B)" on={s.bold} onClick={() => c().toggleBold().run()}>
        <Bold />
      </Btn>
      <Btn label="Italic (Ctrl+I)" on={s.italic} onClick={() => c().toggleItalic().run()}>
        <Italic />
      </Btn>
      <Btn label="Underline (Ctrl+U)" on={s.underline} onClick={() => c().toggleUnderline().run()}>
        <Underline />
      </Btn>
      <Btn label="Strikethrough" on={s.strike} onClick={() => c().toggleStrike().run()}>
        <Strikethrough />
      </Btn>
      <label
        title="Text colour"
        className="hover:bg-foreground/5 relative grid size-8 place-items-center rounded-md"
      >
        <span className="text-[13px] leading-none font-bold">A</span>
        <span
          className="absolute bottom-1.5 left-2 h-[3px] w-4 rounded-full"
          style={{ background: s.color || "currentColor" }}
        />
        <select
          aria-label="Text colour"
          value={s.color}
          onChange={(e) =>
            e.target.value ? c().setColor(e.target.value).run() : c().unsetColor().run()
          }
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          {COLORS.map((x) => (
            <option key={x.name} value={x.value}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <Btn label="Highlight" on={s.highlight} onClick={() => c().toggleHighlight().run()}>
        <Highlighter />
      </Btn>
      <Sep />
      <Btn label="Link" on={s.link} onClick={setLink}>
        <Link2 />
      </Btn>
      <button
        type="button"
        onClick={() => c().insertDrawing().run()}
        title="Draw with a pen, like in an exercise book"
        className="text-muted hover:text-foreground hover:bg-foreground/5 flex h-8 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium"
      >
        <PenLine className="size-4" /> Draw
      </button>
      <Btn label="Add a picture (or paste one)" onClick={() => fileRef.current?.click()}>
        <ImagePlus />
      </Btn>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void insertImages(editor, [...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      <Sep />
      <Btn label="Bullet list" on={s.bullet} onClick={() => c().toggleBulletList().run()}>
        <List />
      </Btn>
      <Btn label="Numbered list" on={s.ordered} onClick={() => c().toggleOrderedList().run()}>
        <ListOrdered />
      </Btn>
      <Btn label="Checklist" on={s.task} onClick={() => c().toggleTaskList().run()}>
        <ListChecks />
      </Btn>
      <Sep />
      <Btn
        label="Align left"
        on={!s.center && !s.right}
        onClick={() => c().setTextAlign("left").run()}
      >
        <AlignLeft />
      </Btn>
      <Btn label="Centre" on={s.center} onClick={() => c().setTextAlign("center").run()}>
        <AlignCenter />
      </Btn>
      <Btn label="Align right" on={s.right} onClick={() => c().setTextAlign("right").run()}>
        <AlignRight />
      </Btn>
      <Sep />
      <Btn label="Quote" on={s.quote} onClick={() => c().toggleBlockquote().run()}>
        <Quote />
      </Btn>
      <Btn label="Divider line" onClick={() => c().setHorizontalRule().run()}>
        <Minus />
      </Btn>
      <Btn
        label="Clear formatting"
        onClick={() => c().unsetAllMarks().clearNodes().unsetTextAlign().run()}
      >
        <RemoveFormatting />
      </Btn>
    </div>
  );
}

function Sep() {
  return <span className="bg-border mx-1 h-5 w-px" aria-hidden />;
}

function Btn({
  label,
  on,
  disabled,
  onClick,
  children,
}: {
  label: string;
  on?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={on}
      title={label}
      className={cn(
        "grid size-8 place-items-center rounded-md transition-colors disabled:opacity-35 [&_svg]:size-4",
        on
          ? "bg-brand/15 text-brand-ink"
          : "text-muted hover:text-foreground hover:bg-foreground/5",
      )}
    >
      {children}
    </button>
  );
}
