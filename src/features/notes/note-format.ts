/**
 * A note's text is stored as HTML (from the editor). Older notes and the
 * templates are plain text with simple markers ("## " heading, "- " bullet,
 * "[ ] " / "[x] " tick box): plainToHtml turns those into the same HTML.
 */

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const isHtml = (body: string) => body.trimStart().startsWith("<");

export function plainToHtml(text: string): string {
  const out: string[] = [];
  let list: "ul" | "task" | null = null;
  const close = () => {
    if (list) out.push("</ul>");
    list = null;
  };
  const open = (kind: "ul" | "task") => {
    if (list === kind) return;
    close();
    out.push(kind === "task" ? '<ul data-type="taskList">' : "<ul>");
    list = kind;
  };
  for (const line of text.split("\n")) {
    const box = /^\[( |x)\] ?(.*)$/i.exec(line);
    if (line.startsWith("## ")) {
      close();
      out.push(`<h2>${escape(line.slice(3))}</h2>`);
    } else if (box) {
      open("task");
      out.push(
        `<li data-type="taskItem" data-checked="${box[1].toLowerCase() === "x"}"><p>${escape(box[2])}</p></li>`,
      );
    } else if (line.startsWith("- ")) {
      open("ul");
      out.push(`<li><p>${escape(line.slice(2))}</p></li>`);
    } else {
      close();
      out.push(`<p>${escape(line)}</p>`);
    }
  }
  close();
  return out.join("");
}

/** The note's body as HTML, whatever it was saved as. */
export const bodyHtml = (body: string) => (isHtml(body) ? body : plainToHtml(body));

/** Plain words (for search, previews and .txt downloads). */
export function htmlToText(html: string): string {
  if (!isHtml(html)) return html;
  return html
    .replace(/<li[^>]*data-checked="true"[^>]*>/g, "[x] ")
    .replace(/<li[^>]*data-checked="false"[^>]*>/g, "[ ] ")
    .replace(/<li[^>]*>/g, "- ")
    .replace(/<figure[^>]*data-type="ink"[^>]*>[\s\S]*?<\/figure>/g, "[drawing]\n")
    .replace(/<img[^>]*>/g, "[picture]")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<\/(p|h[1-6]|li|blockquote|ul|ol)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
