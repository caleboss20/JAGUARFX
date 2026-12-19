"use client";
/**
 * First visit: "What brings you to Jaguar?" Prop-firm challenges, chart
 * analysis only (the Trade page in Analysis mode), a class, or everything. Asked
 * once; change it any time in Settings, or with the switch on the Trade page.
 * Not asked on the class pages: whoever opened one has already said why they came.
 */
import { usePathname, useRouter } from "next/navigation";
import { CLASSES_READY } from "@/features/classes/shared/rules/class-rules";
import { cn } from "@/lib/utils";
import { ArrowRight } from "lucide-react";
import { WORK_MODE_KEY } from "@/features/trade/components/work-mode";
import { setFocus, useFocus, type Focus } from "../focus";

export function FocusChoice() {
  const focus = useFocus();
  const router = useRouter();
  const pathname = usePathname();
  if (focus !== null || pathname.startsWith("/class")) return null;
  const pick = (f: Focus | "analysis" | "class") => {
    if (f === "class") {
      setFocus("everything");
      return router.push("/class");
    }
    if (f === "analysis") {
      try {
        localStorage.setItem(WORK_MODE_KEY, "analysis");
      } catch {}
      setFocus("everything");
      return router.push("/trade");
    }
    setFocus(f);
    if (f === "challenges") router.push("/challenges");
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="focus-title"
      className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4"
    >
      <div className="bg-surface w-full max-w-3xl rounded-2xl p-6 shadow-2xl sm:p-8">
        <h2 id="focus-title" className="text-[26px] font-bold tracking-tight">
          What brings you to Jaguar?
        </h2>
        <p className="text-muted mt-2 text-[15px] leading-6">
          We&apos;ll put that first. Nothing is locked: everything else stays one click away, and
          you can change this any time in Settings.
        </p>
        <div className={cn("mt-6 grid gap-4", CLASSES_READY ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
          <Choice
            title="Prop-firm challenges first"
            text="Practise Equity Edge and FTMO challenges with their exact rules, until you pass them."
            onClick={() => pick("challenges")}
          />
          <Choice
            title="Chart analysis"
            text="Read charts with all the drawing tools and indicators, without a paper account in the way."
            onClick={() => pick("analysis")}
          />
          <Choice
            title="Everything"
            text="Learn and practise trading step by step: Cub, Wild and Apex, Hunt, journal and challenges."
            onClick={() => pick("everything")}
          />
          {CLASSES_READY && (
            <Choice
              title="A class"
              text="Learn with a mentor who sent you a link, or teach your own students."
              onClick={() => pick("class")}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Choice({ title, text, onClick }: { title: string; text: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="border-border hover:border-brand hover:bg-brand/5 flex flex-col rounded-xl border p-5 text-left transition-colors"
    >
      <span className="text-[17px] font-semibold">{title}</span>
      <span className="text-muted mt-2 text-[14px] leading-6">{text}</span>
      <span className="text-brand-ink mt-4 flex items-center gap-1.5 text-[14px] font-semibold">
        Choose <ArrowRight className="size-4" />
      </span>
    </button>
  );
}
