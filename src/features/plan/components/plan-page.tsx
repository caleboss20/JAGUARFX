"use client";
/**
 * The plan section (/plan): build your trading playbooks and the rules that
 * protect your account.
 *
 *   ┌ left:  Overview, My plans (the active one marked) + ready-made templates
 *   └ right: the overview (every plan as a card, side by side), or the selected plan
 *        ├ the plan as a 4-stage journey: Find it → Check it → Manage it → Exit it
 *        ├ notes and example charts
 *        └ side: your rules (risk controls) with today's live meters
 *
 * Everything saves as you type. The active plan follows you to the Trade
 * screen (checklist + rule warnings) and sets the paper account's daily limits.
 */
import { REVENGE_MINUTES_CHOICES, revengeWindowMs } from "../plan-rules";
import {
  Check,
  LayoutGrid,
  CircleCheck,
  Copy,
  Crosshair,
  ImagePlus,
  ListChecks,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { todayStats, usePaperAccount } from "@/features/trade/paper-engine";
import { breakEndsAt, lossStreak, SESSIONS, type RiskControls } from "../plan-rules";
import { shrinkImage } from "./shrink-image";
import { StepsEditor } from "./steps-editor";
import { PictureViewer } from "@/components/ui/picture-viewer";
import {
  createPlan,
  deletePlan,
  setExamples,
  setActivePlan,
  updatePlan,
  updateRisk,
  usePlans,
  type Plan,
} from "../plan-store";
import { TEMPLATES, type Template } from "../templates";
import { ConfirmHost, confirmAction } from "@/features/trade/components/confirm-dialog";
import { useNow } from "../use-now";
import { PlanRecord } from "./plan-record";

type Selection =
  { kind: "overview" } | { kind: "plan"; id: string } | { kind: "template"; key: string };

export function PlanPage() {
  const { plans, activeId } = usePlans();
  const [picked, setPicked] = useState<Selection | null>(null);

  // Default: the overview of every plan (a deleted plan falls back to it too).
  const selection: Selection =
    picked && (picked.kind !== "plan" || plans.some((p) => p.id === picked.id))
      ? picked
      : { kind: "overview" };

  const plan = selection.kind === "plan" ? plans.find((p) => p.id === selection.id) : undefined;
  const template =
    selection.kind === "template" ? TEMPLATES.find((t) => t.key === selection.key) : undefined;

  return (
    <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      {/* ---- Plan list ---- */}
      <aside className="border-border bg-surface h-fit rounded-xl border p-2 lg:sticky lg:top-6">
        <button
          type="button"
          onClick={() => setPicked({ kind: "overview" })}
          className={cn(
            "mb-2 flex h-9 w-full items-center gap-2 rounded-lg border px-2.5 text-[13px] font-semibold transition-colors",
            selection.kind === "overview"
              ? "border-border bg-surface-raised"
              : "hover:bg-foreground/[0.03] border-transparent",
          )}
        >
          <LayoutGrid className="text-muted size-4" /> All at a glance
        </button>
        <div className="flex items-center px-2 pt-1 pb-2">
          <p className="text-muted text-[10.5px] font-semibold tracking-[0.1em] uppercase">
            My plans
          </p>
          <button
            type="button"
            onClick={() => setPicked({ kind: "plan", id: createPlan() })}
            className="text-brand-ink hover:bg-brand/10 ml-auto flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-semibold"
          >
            <Plus className="size-3.5" /> New
          </button>
        </div>
        {plans.length === 0 && (
          <p className="text-muted px-2 pb-2 text-[12px]">
            No plans yet. Start from a template below, or make your own.
          </p>
        )}
        {plans.map((p) => (
          <ListItem
            key={p.id}
            title={p.name || "Untitled plan"}
            sub={p.summary || planMeta(p)}
            selected={plan?.id === p.id}
            badge={p.id === activeId ? "Active" : undefined}
            onClick={() => setPicked({ kind: "plan", id: p.id })}
          />
        ))}
        <p className="text-muted mt-3 px-2 pb-1 text-[10.5px] font-semibold tracking-[0.1em] uppercase">
          Templates
        </p>
        {TEMPLATES.map((t) => (
          <ListItem
            key={t.key}
            title={t.name}
            sub={t.summary}
            selected={template?.key === t.key}
            tag={t.level}
            onClick={() => setPicked({ kind: "template", key: t.key })}
          />
        ))}
      </aside>

      {/* ---- Overview, or the selected plan ---- */}
      {selection.kind === "overview" ? (
        <Overview
          plans={plans}
          activeId={activeId}
          onOpen={(id) => setPicked({ kind: "plan", id })}
          onTemplate={(key) => setPicked({ kind: "template", key })}
          onNew={() => setPicked({ kind: "plan", id: createPlan() })}
        />
      ) : plan ? (
        <PlanView
          key={plan.id}
          plan={plan}
          active={plan.id === activeId}
          onSelect={(id) => setPicked({ kind: "plan", id })}
        />
      ) : template ? (
        <TemplateView
          key={template.key}
          template={template}
          onUse={() => {
            const { key, level, ...rest } = template;
            void level;
            setPicked({ kind: "plan", id: createPlan({ ...rest, from: key }) });
          }}
        />
      ) : null}
      <ConfirmHost />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overview: every plan side by side, so you can compare them at a glance
// ---------------------------------------------------------------------------

function Overview({
  plans,
  activeId,
  onOpen,
  onTemplate,
  onNew,
}: {
  plans: Plan[];
  activeId: string | null | undefined;
  onOpen: (id: string) => void;
  onTemplate: (key: string) => void;
  onNew: () => void;
}) {
  return (
    <section className="border-border bg-surface min-w-0 rounded-xl border p-4">
      <h2 className="text-[16px] font-semibold tracking-tight">My plans</h2>
      <p className="text-muted text-[12.5px]">
        Click a plan to open and edit it. The <b className="text-foreground">active</b> one is the
        plan you see on the Trade screen.
      </p>

      {plans.length === 0 ? (
        <div className="border-border mt-3 rounded-lg border border-dashed px-4 py-6 text-center">
          <p className="text-[13px] font-medium">You don&apos;t have a plan yet.</p>
          <p className="text-muted mt-0.5 text-[12px]">
            Start from one of the ready-made plans below, or write your own.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="bg-brand text-brand-foreground mt-3 inline-flex h-8 items-center gap-1 rounded-md px-3 text-[12px] font-semibold"
          >
            <Plus className="size-3.5" /> Write my own plan
          </button>
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => (
            <PlanCard
              key={p.id}
              name={p.name || "Untitled plan"}
              summary={p.summary}
              steps={p.steps}
              criteria={p.criteria}
              active={p.id === activeId}
              onClick={() => onOpen(p.id)}
            />
          ))}
        </div>
      )}

      <h3 className="mt-6 text-[14px] font-semibold">Ready-made plans</h3>
      <p className="text-muted text-[12.5px]">
        Plans that work for many traders. Open one to read it, then use it as your own.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {TEMPLATES.map((t) => (
          <PlanCard
            key={t.key}
            name={t.name}
            summary={t.summary}
            steps={t.steps}
            criteria={t.criteria}
            tag={t.level}
            onClick={() => onTemplate(t.key)}
          />
        ))}
      </div>
    </section>
  );
}

/** One plan as a card: name, what it's about, its steps and its checklist. */
function PlanCard(props: {
  name: string;
  summary: string;
  steps: string[];
  criteria: string[];
  active?: boolean;
  tag?: string;
  onClick: () => void;
}) {
  const MAX = 4; // keep cards short; the rest is one click away
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={cn(
        "border-border hover:border-foreground/25 flex flex-col rounded-lg border p-3 text-left transition-colors",
        props.active && "border-brand/60 hover:border-brand",
      )}
    >
      <span className="flex items-center gap-2">
        <span className="truncate text-[13.5px] font-semibold">{props.name}</span>
        {props.active && (
          <span className="bg-brand/15 text-brand-ink ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold">
            Active
          </span>
        )}
        {props.tag && (
          <span className="text-muted ml-auto shrink-0 text-[10.5px]">{props.tag}</span>
        )}
      </span>
      {props.summary && (
        <span className="text-muted mt-0.5 line-clamp-2 text-[11.5px]">{props.summary}</span>
      )}

      <span className="text-muted mt-3 text-[10px] font-semibold tracking-[0.1em] uppercase">
        Steps on the chart
      </span>
      {props.steps.length ? (
        <ol className="mt-1 space-y-1">
          {props.steps.slice(0, MAX).map((s, i) => (
            <li key={i} className="flex gap-2 text-[11.5px] leading-snug">
              <span className="bg-foreground/[0.06] text-muted grid size-4 shrink-0 place-items-center rounded-full text-[9.5px] font-semibold">
                {i + 1}
              </span>
              <span className="line-clamp-2">{s}</span>
            </li>
          ))}
        </ol>
      ) : (
        <span className="text-muted/70 mt-1 text-[11.5px]">None yet</span>
      )}
      {props.steps.length > MAX && (
        <span className="text-muted mt-1 text-[11px]">+{props.steps.length - MAX} more</span>
      )}

      <span className="text-muted mt-3 text-[10px] font-semibold tracking-[0.1em] uppercase">
        Checklist before you enter
      </span>
      {props.criteria.length ? (
        <ul className="mt-1 space-y-1">
          {props.criteria.slice(0, MAX).map((c, i) => (
            <li key={i} className="flex gap-2 text-[11.5px] leading-snug">
              <span className="border-foreground/25 mt-0.5 size-3 shrink-0 rounded-[3px] border" />
              <span className="line-clamp-2">{c}</span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-muted/70 mt-1 text-[11.5px]">None yet</span>
      )}
      {props.criteria.length > MAX && (
        <span className="text-muted mt-1 text-[11px]">+{props.criteria.length - MAX} more</span>
      )}
    </button>
  );
}

/** "3 steps · 2 checks" when a plan has no summary yet. */
function planMeta(p: Plan) {
  const parts = [
    p.steps.length && `${p.steps.length} step${p.steps.length > 1 ? "s" : ""}`,
    p.criteria.length && `${p.criteria.length} check${p.criteria.length > 1 ? "s" : ""}`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Empty: add your steps";
}

function ListItem(props: {
  title: string;
  sub: string;
  selected: boolean;
  badge?: string;
  tag?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={cn(
        "flex w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors",
        props.selected
          ? "border-border bg-surface-raised"
          : "hover:bg-foreground/[0.03] border-transparent",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-semibold">{props.title}</span>
          {props.badge && (
            <span className="text-foreground ml-auto flex shrink-0 items-center gap-1 text-[10.5px] font-medium">
              <CircleCheck className="size-3.5" /> {props.badge}
            </span>
          )}
          {props.tag && (
            <span className="text-muted ml-auto shrink-0 text-[10.5px]">{props.tag}</span>
          )}
        </span>
        {props.sub && (
          <span className="text-muted block text-[11.5px] leading-snug">{props.sub}</span>
        )}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Your plan (editable)
// ---------------------------------------------------------------------------

/** The four stages every plan walks through, in trading order. */
const STAGES = [
  {
    field: "steps",
    title: "Find it",
    hint: "On the chart: the steps you follow to spot a trade. Add a chart picture to any step.",
    icon: Search,
    add: "Add a step",
    numbered: true,
  },
  {
    field: "criteria",
    title: "Check it",
    hint: "Enter only if ALL of these are true. You'll tick them on the Trade screen.",
    icon: ListChecks,
    add: "Add a box to tick",
    numbered: false,
  },
  {
    field: "management",
    title: "Manage it",
    hint: "While the trade is open: partials, moving your stop…",
    icon: Crosshair,
    add: "Add a rule",
    numbered: false,
  },
  {
    field: "exits",
    title: "Exit it",
    hint: "When you get out, decided before you get in",
    icon: LogOut,
    add: "Add an exit rule",
    numbered: false,
  },
] as const;

function PlanView({
  plan,
  active,
  onSelect,
}: {
  plan: Plan;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  const set = (patch: Partial<Plan>) => updatePlan(plan.id, patch);

  /** Make a copy and open it, so you can try changes without touching this plan. */
  function duplicate() {
    const { id, createdAt, ...rest } = plan;
    void id;
    void createdAt;
    onSelect(createPlan({ ...rest, name: `${plan.name || "Untitled plan"} (copy)` }));
  }
  async function remove() {
    const ok = await confirmAction({
      title: `Delete "${plan.name || "Untitled plan"}"?`,
      body: (
        <>
          Its steps, checklist and guardrails are removed for good. Trades already in your journal
          keep their record.
          {active && " It is your active plan, so the Trade screen goes back to the safe defaults."}
        </>
      ),
      confirmLabel: "Delete plan",
      cancelLabel: "Keep it",
      tone: "loss",
    });
    if (ok) deletePlan(plan.id);
  }
  const now = useNow();
  const reviewedDays =
    plan.reviewedAt !== undefined && now
      ? Math.max(0, Math.floor((now - plan.reviewedAt) / 86_400_000))
      : undefined;

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="border-border bg-surface min-w-0 rounded-xl border p-5">
        {/* Title */}
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <input
              value={plan.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="Name your plan"
              aria-label="Plan name"
              className="placeholder:text-muted w-full bg-transparent text-[20px] font-semibold tracking-tight outline-none"
            />
            <input
              value={plan.summary}
              onChange={(e) => set({ summary: e.target.value })}
              placeholder="One line: what is this plan about?"
              aria-label="Plan summary"
              className="text-muted placeholder:text-muted/60 w-full bg-transparent text-[13px] outline-none"
            />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <TextAction
              onClick={duplicate}
              title="Make a copy of this plan to try changes. The copy opens; this one stays as it is."
            >
              <Copy className="size-3.5" /> Duplicate
            </TextAction>
            <TextAction onClick={remove} title="Delete this plan (asks first)" danger>
              <Trash2 className="size-3.5" /> Delete
            </TextAction>
          </div>
        </div>

        {/* Active switch */}
        <label
          className={cn(
            "border-border mt-4 flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5",
            !active && "border-dashed",
          )}
        >
          <Switch on={active} onChange={(on) => setActivePlan(on ? plan.id : undefined)} />
          <span className="text-[13px]">
            <b className="font-semibold">{active ? "This is your active plan" : "Not active"}</b>
            <span className="text-muted block text-[12px]">
              {active
                ? "The Trade screen shows its checklist, warns you when an order breaks a rule, and uses its daily limits."
                : "Turn it on to use it on the Trade screen. One plan is active at a time."}
            </span>
          </span>
        </label>

        {/* The four stages */}
        <ol className="relative mt-6">
          {STAGES.map((stage, i) => (
            <li key={stage.field} className="relative flex gap-4 pb-6 last:pb-0">
              {/* the line that joins the stages */}
              {i < STAGES.length - 1 && (
                <span
                  className="bg-border absolute top-8 bottom-0 left-[13.5px] w-px"
                  aria-hidden
                />
              )}
              <span
                className={cn(
                  "relative grid size-7 shrink-0 place-items-center rounded-full border text-[12px] font-semibold",
                  plan[stage.field].some(Boolean)
                    ? "bg-foreground text-background border-foreground"
                    : "border-border text-muted bg-surface",
                )}
              >
                {plan[stage.field].some(Boolean) ? <Check className="size-3.5" /> : i + 1}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="flex items-center gap-2 text-[14px] font-semibold">
                  {stage.title}
                  <stage.icon className="text-muted size-3.5" aria-hidden />
                </p>
                <p className="text-muted text-[12px]">{stage.hint}</p>
                {stage.field === "steps" ? (
                  <StepsEditor plan={plan} addLabel={stage.add} />
                ) : (
                  <EditableList
                    items={plan[stage.field]}
                    onChange={(items) => set({ [stage.field]: items })}
                    addLabel={stage.add}
                    marker={stage.field === "criteria" ? "box" : stage.numbered ? "number" : "dot"}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>

        {/* Notes */}
        <div className="border-border mt-6 border-t pt-5">
          <p className="text-[14px] font-semibold">Notes to self</p>
          <p className="text-muted text-[12px]">Reminders you want to read before every session.</p>
          <textarea
            value={plan.notes}
            onChange={(e) => set({ notes: e.target.value })}
            rows={3}
            placeholder="e.g. If I can't explain the trade in one sentence, I don't take it."
            className="border-border focus:border-foreground/40 mt-2 w-full rounded-md border bg-transparent px-3 py-2 text-[13px] leading-relaxed outline-none"
          />
        </div>

        <Examples
          plan={plan}
          which="examples"
          onChange={(examples) => set({ examples })}
          title="What a good setup looks like"
          text="Add chart pictures of this setup done right, as many as you like, so you recognise it fast."
        />
        <Examples
          plan={plan}
          which="badExamples"
          onChange={(badExamples) => set({ badExamples })}
          title="What a bad setup looks like"
          text="Add pictures of setups that lost you money or that you shouldn't take, so you spot them before you trade. On the chart: right-click, then Add to my strategy as a bad setup."
        />

        <div className="border-border mt-6 flex flex-wrap items-center gap-3 border-t pt-4">
          <button
            type="button"
            onClick={() => set({ reviewedAt: Date.now() })}
            className="bg-brand text-brand-foreground flex h-9 items-center gap-1.5 rounded-md px-4 text-[13px] font-semibold hover:opacity-90"
          >
            <CircleCheck className="size-4" /> I&apos;ve read my plan
          </button>
          <span className="text-muted text-[12px]">
            {reviewedDays === undefined
              ? "Read it before you trade. It takes a minute and saves bad trades."
              : reviewedDays === 0
                ? "Read today. Good habit."
                : `Last read ${reviewedDays} day${reviewedDays > 1 ? "s" : ""} ago.`}
          </span>
        </div>
      </section>

      <div className="flex flex-col gap-4 xl:sticky xl:top-6 xl:h-fit">
        <RulesCard risk={plan.risk} onChange={(patch) => updateRisk(plan.id, patch)} />
        {active && <TodayCard risk={plan.risk} />}
        <PlanRecord planId={plan.id} />
      </div>
    </div>
  );
}

/** A list where every line is editable in place: Enter adds a line, × removes one. */
function EditableList({
  items,
  onChange,
  addLabel,
  marker,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  addLabel: string;
  marker: "number" | "box" | "dot";
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const add = (at = items.length) => {
    onChange([...items.slice(0, at), "", ...items.slice(at)]);
    requestAnimationFrame(() => refs.current[at]?.focus());
  };
  return (
    <ul className="mt-2 space-y-1">
      {items.map((item, i) => (
        <li key={i} className="group flex items-center gap-2.5">
          {marker === "number" ? (
            <span className="bg-foreground/[0.06] text-muted grid size-5 shrink-0 place-items-center rounded-full text-[10.5px] font-semibold">
              {i + 1}
            </span>
          ) : marker === "box" ? (
            <span className="border-foreground/25 size-4 shrink-0 rounded border-[1.5px]" />
          ) : (
            <span className="bg-foreground/30 ml-1.5 size-1.5 shrink-0 rounded-full" />
          )}
          <input
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={item}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(i + 1);
              } else if (e.key === "Backspace" && item === "" && items.length > 0) {
                e.preventDefault();
                onChange(items.filter((_, j) => j !== i));
                requestAnimationFrame(() => refs.current[Math.max(0, i - 1)]?.focus());
              }
            }}
            placeholder="Type here…"
            className="hover:bg-foreground/[0.03] focus:bg-foreground/[0.04] min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-[13px] outline-none"
          />
          <button
            type="button"
            aria-label="Remove"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="text-muted hover:text-loss opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={() => add()}
          className="text-muted hover:text-foreground flex items-center gap-1.5 rounded-md px-1 py-1 text-[12px] font-medium"
        >
          <Plus className="size-3.5" /> {addLabel}
        </button>
      </li>
    </ul>
  );
}

/** Example chart pictures: shrunk to a small JPEG so they fit in browser storage. */
function Examples({
  plan,
  which,
  onChange,
  title,
  text,
}: {
  plan: Plan;
  which: "examples" | "badExamples";
  onChange: (examples: string[]) => void;
  title: string;
  text: string;
}) {
  const pictures = plan[which] ?? [];
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [big, setBig] = useState<number | null>(null);
  async function addFiles(files: FileList | null) {
    if (!files) return;
    setError(null);
    const picked = [...files].filter((f) => f.type.startsWith("image/"));
    try {
      const shrunk = await Promise.all(picked.map(shrinkImage));
      // One at a time, so as many as fit are kept when the browser runs out of room.
      let list = pictures;
      for (const src of shrunk) {
        if (!setExamples(plan.id, [...list, src], which)) {
          setError(
            "This browser has no room left for more pictures. Remove an old one, or use smaller ones.",
          );
          break;
        }
        list = [...list, src];
      }
    } catch {
      setError("Couldn't add that picture. Try a smaller PNG or JPG.");
    }
  }

  return (
    <div className="border-border mt-6 border-t pt-5">
      <p className="text-[14px] font-semibold">{title}</p>
      <p className="text-muted text-[12px]">{text}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {pictures.map((src, i) => (
          <div
            key={i}
            className="border-border group relative aspect-[4/3] overflow-hidden rounded-lg border"
          >
            <button
              type="button"
              onClick={() => setBig(i)}
              aria-label={`See example ${i + 1} big`}
              className="size-full cursor-zoom-in"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
              <img src={src} alt={`Example ${i + 1}`} className="size-full object-cover" />
            </button>
            <button
              type="button"
              aria-label="Remove picture"
              onClick={() => onChange(pictures.filter((_, j) => j !== i))}
              className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="border-border text-muted hover:text-foreground hover:border-foreground/30 flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-[12px]"
          >
            <ImagePlus className="size-5" />
            Add picture
          </button>
        }
      </div>
      {error && <p className="text-loss mt-2 text-[12px]">{error}</p>}
      {big !== null && pictures[big] && (
        <PictureViewer
          pictures={pictures}
          index={big}
          onIndex={setBig}
          onClose={() => setBig(null)}
        />
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          void addFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rules card + today's meters
// ---------------------------------------------------------------------------

/**
 * Guardrails: the risk rules the trader sets for THEMSELVES. Every trader is
 * different, so nothing here is forced: any guardrail can be switched off, set
 * to any value (typed or with − / +), and daily limits can lock trading or
 * just warn. Jaguar only adds a gentle note when a value is very aggressive.
 */
function RulesCard({
  risk,
  onChange,
}: {
  risk: RiskControls;
  onChange: (patch: Partial<RiskControls>) => void;
}) {
  const { startingBalance } = usePaperAccount();
  const money = (pct: number) => formatMoney((startingBalance * pct) / 100);
  return (
    <section className="border-border bg-surface rounded-xl border p-4">
      <h2 className="flex items-center gap-2 text-[14px] font-semibold">
        <ShieldCheck className="text-brand size-4" /> Guardrails
        <span className="text-muted -ml-1 text-[12px] font-normal">(risk management)</span>
        <InfoTip title="Guardrails (risk management)" className="-ml-1">
          Guardrails are your risk rules: limits you set before trading so emotions can&apos;t
          decide for you in the moment. Prop firms (the companies that fund traders) use the same
          idea: daily loss limits, max risk per trade. Here, you set your own.
        </InfoTip>
      </h2>
      <p className="text-muted text-[12px]">
        Rules that protect your money, like the guardrails on a road. Set them your way, switch any
        off, experiment.
      </p>
      <div className="mt-3 space-y-2.5">
        <NumberRule
          label="Max risk per trade"
          tip="The most of your balance one trade can lose. Many pros use 0.5% to 1%; it's your call."
          value={risk.riskPerTradePct}
          whenOn={1}
          suffix="%"
          step={0.25}
          min={0.1}
          max={100}
          note={risk.riskPerTradePct ? money(risk.riskPerTradePct) : undefined}
          caution={
            risk.riskPerTradePct > 2
              ? `Heads up: 5 losses in a row at ${risk.riskPerTradePct}% is about −${Math.round((1 - (1 - risk.riskPerTradePct / 100) ** 5) * 100)}% of your account.`
              : undefined
          }
          onChange={(v) => onChange({ riskPerTradePct: v })}
        />
        <NumberRule
          label="Max trades a day"
          tip="Stops overtrading. Switch it off if your strategy takes many small trades."
          value={risk.maxTradesPerDay}
          whenOn={3}
          step={1}
          min={1}
          max={100}
          onChange={(v) => onChange({ maxTradesPerDay: v })}
        />
        <NumberRule
          label="Daily loss limit"
          tip="The most you're willing to lose in one day. It stops one bad day from becoming a disaster."
          value={risk.dailyLossPct}
          whenOn={3}
          suffix="%"
          step={0.5}
          min={0.5}
          max={100}
          note={risk.dailyLossPct ? money(risk.dailyLossPct) : undefined}
          onChange={(v) => onChange({ dailyLossPct: v })}
        />
        <NumberRule
          label="Daily profit target"
          tip="Stop for the day once you've made this much. Many traders give back a good day by carrying on. Off by default: switch it on if it suits you."
          value={risk.dailyProfitPct ?? 0}
          whenOn={2}
          suffix="%"
          step={0.5}
          min={0.5}
          max={100}
          note={risk.dailyProfitPct ? money(risk.dailyProfitPct) : undefined}
          onChange={(v) => onChange({ dailyProfitPct: v })}
        />
        {(risk.dailyProfitPct ?? 0) > 0 && (
          <div className="bg-foreground/[0.05] grid grid-cols-2 rounded-lg p-0.5">
            {(
              [
                ["warn", "Just tell me"],
                ["lock", "Stop me for the day"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={(risk.profitMode ?? "warn") === mode}
                onClick={() => onChange({ profitMode: mode })}
                className={cn(
                  "h-7 rounded-md text-[12px] font-medium",
                  (risk.profitMode ?? "warn") === mode
                    ? "bg-surface shadow-sm"
                    : "text-muted hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <NumberRule
          label="Smallest reward : risk"
          tip="The least you aim to make for each $1 risked. Some strategies win often with small targets; set what fits yours."
          value={risk.minRewardRisk}
          whenOn={2}
          prefix="1 :"
          step={0.5}
          min={0.1}
          max={20}
          onChange={(v) => onChange({ minRewardRisk: v })}
        />
        <NumberRule
          label="Break after losses in a row"
          tip="After this many losses in a row, take a pause. Trading angry is how small losses become big ones."
          value={risk.breakAfterLosses}
          whenOn={2}
          step={1}
          min={1}
          max={20}
          onChange={(v) => onChange({ breakAfterLosses: v })}
        />
        {risk.breakAfterLosses > 0 && (
          <NumberRule
            label="Break length"
            value={risk.breakMinutes}
            suffix="min"
            step={5}
            min={1}
            max={1440}
            onChange={(v) => onChange({ breakMinutes: v })}
          />
        )}
      </div>

      {/* Lock or warn */}
      <div className="mt-4">
        <p className="flex items-center text-[12px] font-medium">
          When I hit a daily limit
          <InfoTip title="Lock or warn" className="ml-1">
            &quot;Lock me out&quot; stops new trades until tomorrow: the strongest protection.
            &quot;Just warn me&quot; shows a warning and lets you decide, for when you&apos;re
            experimenting.
          </InfoTip>
        </p>
        <div className="bg-foreground/[0.05] mt-1.5 grid grid-cols-2 rounded-lg p-0.5">
          {(
            [
              ["lock", "Lock me out"],
              ["warn", "Just warn me"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={risk.limitMode === mode}
              onClick={() => onChange({ limitMode: mode })}
              className={cn(
                "h-7 rounded-md text-[12px] font-medium",
                risk.limitMode === mode
                  ? "bg-surface shadow-sm"
                  : "text-muted hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="flex items-center text-[12px] font-medium">
          When I trade
          <InfoTip title="Trading sessions" className="ml-1">
            Asia 00:00-07:00, London 07:00-16:00, New York 12:00-21:00 (UTC). Pick the ones you
            trade; Jaguar warns you outside them. None picked = any time.
          </InfoTip>
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {SESSIONS.map((s) => {
            const on = risk.sessions.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    sessions: on ? risk.sessions.filter((x) => x !== s) : [...risk.sessions, s],
                  })
                }
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[12px] font-medium",
                  on
                    ? "border-brand bg-brand/15 text-brand-ink"
                    : "border-border text-muted hover:text-foreground",
                )}
              >
                {s}
              </button>
            );
          })}
          {risk.sessions.length === 0 && (
            <span className="text-muted self-center text-[11px]">Any time</span>
          )}
        </div>
      </div>

      <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[12.5px]">
        <Switch on={risk.requireStop} onChange={(on) => onChange({ requireStop: on })} />
        Every trade needs a stop loss
      </label>

      <label className="mt-2.5 flex cursor-pointer items-center gap-2.5 text-[12.5px]">
        <Switch
          on={risk.revengeCheck !== false}
          onChange={(on) => onChange({ revengeCheck: on })}
        />
        Ask me after a loss
        <InfoTip title="Ask me after a loss">
          For a few minutes after a losing trade, the Trade button goes lighter and asks: is this a
          revenge trade, or are you staying disciplined? You answer once, then trade as normal.
        </InfoTip>
        {risk.revengeCheck !== false && (
          <select
            value={revengeWindowMs(risk) / 60_000}
            onChange={(e) => onChange({ revengeMinutes: Number(e.target.value) })}
            onClick={(e) => e.preventDefault()}
            aria-label="For how long after a loss"
            className="border-border bg-surface ml-auto h-7 rounded-md border px-1.5 text-[12px]"
          >
            {REVENGE_MINUTES_CHOICES.map((m) => (
              <option key={m} value={m}>
                for {m} min
              </option>
            ))}
          </select>
        )}
      </label>

      <label className="mt-2.5 flex cursor-pointer items-center gap-2.5 text-[12.5px]">
        <Switch on={!!risk.mapBeforeTrade} onChange={(on) => onChange({ mapBeforeTrade: on })} />
        Map my structure before I trade
        <InfoTip title="Map before you trade">
          Before your first order on a market each day, draw on its chart: your key highs and lows,
          a zone or a trend line. So you never trade just because price moved. Lock: orders wait
          until you&apos;ve drawn. Warn: you&apos;re reminded and choose.
        </InfoTip>
        {risk.mapBeforeTrade && (
          <select
            aria-label="When I haven't mapped"
            value={risk.mapMode ?? "lock"}
            onChange={(e) => onChange({ mapMode: e.target.value as "lock" | "warn" })}
            onClick={(e) => e.preventDefault()}
            className="border-border bg-surface ml-auto h-7 rounded-md border px-1.5 text-[12px]"
          >
            <option value="lock">Lock orders</option>
            <option value="warn">Just warn me</option>
          </select>
        )}
      </label>
      <label className="mt-2.5 flex cursor-pointer items-center gap-2.5 text-[12.5px]">
        <Switch
          on={risk.reviewYesterday !== false}
          onChange={(on) => onChange({ reviewYesterday: on })}
        />
        Review yesterday&apos;s trades first
        <InfoTip title="Review yesterday first">
          Your first visit to the Trade page each day offers to go through yesterday&apos;s trades
          you haven&apos;t reviewed. &ldquo;Later&rdquo; skips it for the day.
        </InfoTip>
      </label>

      {/* When I don't trade: days off, locked hours, time off */}
      <div className="border-border mt-4 border-t pt-3">
        <p className="flex items-center text-[12px] font-medium">
          When I don&apos;t trade
          <InfoTip title="No-trade times" className="ml-1">
            Days off, hours when the charts are for watching only, or time off until a date. Trading
            locks then; change it here any time.
          </InfoTip>
        </p>
        <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Days off">
          {DAY_SHORT.map((label, day) => {
            const off = (risk.daysOff ?? []).includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={off}
                title={off ? "A day off: click to trade this day" : "Click to make this a day off"}
                onClick={() =>
                  onChange({
                    daysOff: off
                      ? (risk.daysOff ?? []).filter((d) => d !== day)
                      : [...(risk.daysOff ?? []), day].sort(),
                  })
                }
                className={cn(
                  "h-7 min-w-10 rounded-md border px-2 text-[11.5px] font-medium",
                  off
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted hover:text-foreground",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        <p className="text-muted mt-1 text-[11px]">Dark days are days off.</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!!risk.lockedHours}
              onChange={(e) =>
                onChange({ lockedHours: e.target.checked ? { from: 22, to: 7 } : null })
              }
              className="accent-brand size-3.5"
            />
            No trading from
          </label>
          {risk.lockedHours && (
            <>
              <HourSelect
                value={risk.lockedHours.from}
                onChange={(from) => onChange({ lockedHours: { ...risk.lockedHours!, from } })}
                label="From"
              />
              <span className="text-muted">to</span>
              <HourSelect
                value={risk.lockedHours.to}
                onChange={(to) => onChange({ lockedHours: { ...risk.lockedHours!, to } })}
                label="To"
              />
            </>
          )}
        </div>
        <label className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
          Time off until
          <input
            type="date"
            value={risk.offUntil ?? ""}
            onChange={(e) => onChange({ offUntil: e.target.value || undefined })}
            className="border-border bg-surface h-7 rounded-md border px-1.5 text-[12px]"
          />
          {risk.offUntil && (
            <button
              type="button"
              onClick={() => onChange({ offUntil: undefined })}
              className="text-muted hover:text-foreground text-[11.5px] underline-offset-2 hover:underline"
            >
              Clear
            </button>
          )}
        </label>
      </div>

      {/* The trader's own guardrails, in their words */}
      <div className="border-border mt-4 border-t pt-3">
        <p className="flex items-center text-[12px] font-medium">
          My own guardrails
          <InfoTip title="Your own guardrails" className="ml-1">
            Anything that fits your strategy, in your words: &quot;No trading 30 min before big
            news&quot;, &quot;Only 1 trade per pair a day&quot;. They show as reminders on the Trade
            screen.
          </InfoTip>
        </p>
        <EditableList
          items={risk.custom}
          onChange={(custom) => onChange({ custom })}
          addLabel="Add your own guardrail"
          marker="dot"
        />
      </div>
    </section>
  );
}

export function NumberRule(props: {
  label: string;
  tip?: string;
  value: number;
  /** Optional guardrail: 0 = off; switching on restores this value. */
  whenOn?: number;
  prefix?: string;
  suffix?: string;
  step: number;
  min: number;
  max: number;
  note?: string;
  /** A gentle note when the value is very aggressive (never blocks). */
  caution?: string;
  /** Smaller, for the narrow order panel. */
  compact?: boolean;
  onChange: (v: number) => void;
}) {
  const clamp = (v: number) => Math.min(props.max, Math.max(props.min, Math.round(v * 100) / 100));
  const optional = props.whenOn !== undefined;
  const on = !optional || props.value > 0;
  return (
    <div>
      <div className="flex items-center gap-2">
        {optional && (
          <Switch on={on} onChange={(next) => props.onChange(next ? props.whenOn! : 0)} />
        )}
        <span
          className={cn(
            "flex min-w-0 flex-1 items-center",
            // In the narrow order panel a long amount may push the name onto two lines.
            props.compact ? "text-[11px] leading-tight" : "text-[12.5px] whitespace-nowrap",
            !on && "text-muted",
          )}
        >
          {props.label}
          {props.tip && (
            <InfoTip title={props.label} className="ml-1 shrink-0">
              {props.tip}
            </InfoTip>
          )}
        </span>
        {on ? (
          <>
            {props.note && <span className="text-muted text-[11px]">{props.note}</span>}
            <div
              className={cn(
                "border-border flex items-center rounded-md border",
                props.compact ? "h-7 text-[11px]" : "h-8",
              )}
            >
              <button
                type="button"
                aria-label={`Less ${props.label}`}
                onClick={() => props.onChange(clamp(props.value - props.step))}
                className={cn(
                  "text-muted hover:text-foreground h-full",
                  props.compact ? "w-5" : "w-6",
                )}
              >
                −
              </button>
              {props.prefix && <span className="text-muted text-[11px]">{props.prefix}</span>}
              <input
                type="number"
                inputMode="decimal"
                aria-label={props.label}
                value={props.value}
                min={props.min}
                max={props.max}
                step={props.step}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (e.target.value !== "" && Number.isFinite(v)) props.onChange(clamp(v));
                }}
                className={cn(
                  "tabular [appearance:textfield] bg-transparent text-center font-semibold outline-none [&::-webkit-inner-spin-button]:appearance-none",
                  props.compact ? "w-8 text-[11px]" : "w-11 text-[12.5px]",
                )}
              />
              {props.suffix && <span className="text-muted text-[11px]">{props.suffix}</span>}
              <button
                type="button"
                aria-label={`More ${props.label}`}
                onClick={() => props.onChange(clamp(props.value + props.step))}
                className={cn(
                  "text-muted hover:text-foreground h-full",
                  props.compact ? "w-5" : "w-6",
                )}
              >
                +
              </button>
            </div>
          </>
        ) : (
          <span className="text-muted text-[11px]">Off</span>
        )}
      </div>
      {on && props.caution && (
        <p className="text-brand-ink mt-1 text-[11px] leading-snug">{props.caution}</p>
      )}
    </div>
  );
}

/** Live meters: how much of today's limits you've used. */
function TodayCard({ risk }: { risk: RiskControls }) {
  const account = usePaperAccount();
  const t = todayStats(account);
  const lossLimit = (account.startingBalance * risk.dailyLossPct) / 100; // 0 = off
  const streak = lossStreak(account.closed);
  const now = useNow();
  const breakEnd = now ? breakEndsAt(risk, streak, now) : undefined;
  const limitHit =
    (risk.maxTradesPerDay > 0 && t.tradesToday >= risk.maxTradesPerDay) ||
    (lossLimit > 0 && t.lossUsed >= lossLimit);
  const lockedOut = limitHit && risk.limitMode === "lock";

  return (
    <section className="border-border bg-surface rounded-xl border p-4">
      <h2 className="text-[14px] font-semibold">Today</h2>
      <p
        className={cn(
          "mt-1 rounded-md px-2.5 py-1.5 text-[12px] font-medium",
          lockedOut
            ? "bg-loss/10 text-loss"
            : breakEnd || limitHit
              ? "bg-brand/10 text-brand-ink"
              : "bg-profit/10 text-profit",
        )}
      >
        {lockedOut
          ? "Done for today. Your limits are hit: come back tomorrow."
          : limitHit
            ? 'Past your daily limit. You chose "just warn me", so it\'s your call.'
            : breakEnd
              ? `On a break after ${streak.count} losses in a row.`
              : "You're good to trade, within your rules."}
      </p>
      {risk.maxTradesPerDay > 0 ? (
        <Meter
          label="Trades"
          used={t.tradesToday}
          limit={risk.maxTradesPerDay}
          text={`${t.tradesToday} of ${risk.maxTradesPerDay}`}
        />
      ) : (
        <p className="text-muted mt-3 text-[12px]">
          Trades today: <b className="text-foreground">{t.tradesToday}</b> (no limit)
        </p>
      )}
      {lossLimit > 0 && (
        <Meter
          label="Loss used"
          used={t.lossUsed}
          limit={lossLimit}
          text={`${formatMoney(t.lossUsed)} of ${formatMoney(lossLimit)}`}
        />
      )}
      <p className="text-muted mt-3 text-[12px]">
        Losses in a row: <b className="text-foreground">{streak.count}</b>
        {risk.breakAfterLosses ? ` (break at ${risk.breakAfterLosses})` : ""}
      </p>
    </section>
  );
}

function Meter({
  label,
  used,
  limit,
  text,
}: {
  label: string;
  used: number;
  limit: number;
  text: string;
}) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div className="mt-3">
      <div className="flex text-[12px]">
        <span className="text-muted">{label}</span>
        <span className="tabular ml-auto font-medium">{text}</span>
      </div>
      <div className="bg-foreground/[0.06] mt-1 h-1.5 overflow-hidden rounded-full">
        <div
          className={cn(
            "h-full rounded-full transition-[width]",
            pct >= 100 ? "bg-loss" : pct >= 66 ? "bg-brand" : "bg-profit",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Template preview (read-only)
// ---------------------------------------------------------------------------

function TemplateView({ template: t, onUse }: { template: Template; onUse: () => void }) {
  return (
    <section className="border-border bg-surface min-w-0 rounded-xl border p-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-muted text-[11px] font-medium">Template · {t.level}</p>
          <h2 className="text-[20px] font-semibold tracking-tight">{t.name}</h2>
          <p className="text-muted text-[13px]">{t.summary}</p>
        </div>
        <button
          type="button"
          onClick={onUse}
          className="bg-brand text-brand-foreground flex h-9 items-center gap-1.5 rounded-md px-4 text-[13px] font-semibold hover:opacity-90"
        >
          <Check className="size-4" /> Use this template
        </button>
      </div>
      <p className="bg-foreground/[0.04] text-muted mt-4 rounded-lg px-3 py-2 text-[12px]">
        A starting point, not a promise. Copy it, then change anything so it fits how you trade.
      </p>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {STAGES.map((stage, i) => (
          <div key={stage.field}>
            <p className="flex items-center gap-2 text-[13px] font-semibold">
              <span className="border-border text-muted grid size-5 place-items-center rounded-full border text-[10.5px]">
                {i + 1}
              </span>
              {stage.title}
            </p>
            <ul className="text-muted mt-1.5 space-y-1 text-[12.5px] leading-relaxed">
              {t[stage.field].map((x) => (
                <li key={x} className="flex gap-2">
                  <span className="bg-foreground/30 mt-2 size-1 shrink-0 rounded-full" />
                  {x}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-border mt-5 grid grid-cols-2 gap-3 border-t pt-4 text-[12.5px] sm:grid-cols-4">
        <Fact label="Risk per trade" value={`${t.risk.riskPerTradePct}%`} />
        <Fact label="Max trades a day" value={`${t.risk.maxTradesPerDay}`} />
        <Fact label="Daily loss limit" value={`${t.risk.dailyLossPct}%`} />
        <Fact
          label="When"
          value={t.risk.sessions.length ? t.risk.sessions.join(", ") : "Any time"}
        />
      </div>
      {t.notes && <p className="mt-4 text-[13px] italic">&ldquo;{t.notes}&rdquo;</p>}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-muted text-[11px]">{label}</p>
      <p className="font-semibold">{value}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

export function Switch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={(e) => {
        e.preventDefault();
        onChange(!on);
      }}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors",
        on ? "bg-brand" : "bg-foreground/20",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]",
          on ? "left-[18px]" : "left-0.5",
        )}
      />
    </button>
  );
}

/** A small bordered button that says what it does (no guessing what an icon means). */
function TextAction(props: {
  title: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={props.title}
      onClick={props.onClick}
      className={cn(
        "border-border flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors",
        props.danger
          ? "text-muted hover:border-loss/40 hover:text-loss"
          : "text-foreground hover:bg-foreground/[0.04]",
      )}
    >
      {props.children}
    </button>
  );
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** An hour of the day, 00:00 to 23:00, your local time. */
function HourSelect({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (hour: number) => void;
  label: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label={label}
      className="border-border bg-surface h-7 rounded-md border px-1.5 text-[12px]"
    >
      {Array.from({ length: 24 }, (_, h) => (
        <option key={h} value={h}>
          {String(h).padStart(2, "0")}:00
        </option>
      ))}
    </select>
  );
}
