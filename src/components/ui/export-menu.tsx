"use client";
/**
 * "Download" menu: Excel, CSV, Word or PDF of whatever the page builds
 * (an ExportDoc, see src/lib/export). The file is made in the browser;
 * nothing is uploaded. `build` runs only when a format is picked, so a big
 * journal costs nothing until then.
 */
import { Download } from "lucide-react";
import { useRef } from "react";
import { EXPORT_FORMATS, exportDoc } from "@/lib/export/download";
import type { ExportDoc } from "@/lib/export/table";

export function ExportMenu({ build, fileBase }: { build: () => ExportDoc; fileBase: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={menu} className="relative">
      <summary className="border-border hover:bg-foreground/5 flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium">
        <Download className="size-3.5" aria-hidden /> Download
      </summary>
      <div className="border-border bg-surface absolute right-0 z-30 mt-1 w-64 rounded-lg border p-1 shadow-lg">
        {EXPORT_FORMATS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              exportDoc(build(), f.id, fileBase);
              menu.current?.removeAttribute("open");
            }}
            className="hover:bg-foreground/5 block w-full rounded-md px-2.5 py-1.5 text-left"
          >
            <span className="text-foreground block text-[12.5px] font-medium">{f.label}</span>
            <span className="text-muted block text-[11px]">{f.hint}</span>
          </button>
        ))}
      </div>
    </details>
  );
}
