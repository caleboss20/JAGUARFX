"use client";
/**
 * Toolbar menus for how the chart looks (chart type) and the indicators on it
 * (any number, the same one several times, templates), plus the small legend
 * chips that name each indicator on the chart.
 * Every indicator has a plain-English "What is this?" so beginners know what
 * they're looking at before they rely on it.
 */
import {
  ChartArea,
  ChartCandlestick,
  ChartLine,
  ChartNoAxesColumn,
  ChartSpline,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Save,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CHART_TYPES, type ChartType } from "../chart-studies";
import {
  EXTRA_COLORS,
  GROUPS,
  INDICATORS,
  INDICATOR_TYPES,
  MAX_INDICATORS,
  STARTER_TEMPLATES,
  clampParam,
  defaultParams,
  fromTemplate,
  indicatorLabel,
  newIndicator,
  readTemplates,
  type Indicator,
  type IndicatorTemplate,
  type IndicatorType,
  withoutId,
} from "../indicators";
import { useLocalPref } from "../use-local-pref";
import {
  MAX_VELA_INDICATORS,
  newVelaStudy,
  VELA_GROUPS,
  VELA_INDICATORS,
  velaStudyLabel,
  type VelaStudy,
} from "@/features/charting/vela-indicators";
import { cn } from "@/lib/utils";

/** Closes a dropdown on a click outside it or on Esc. */
function useDropdown() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  return { open, setOpen, ref };
}

function TypeIcon({ type, className }: { type: ChartType; className?: string }) {
  if (type === "line") return <ChartLine className={className} />;
  if (type === "area") return <ChartArea className={className} />;
  if (type === "bars") return <ChartNoAxesColumn className={className} />;
  if (type === "hollow")
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        className={className}
      >
        <path d="M8 3v3M8 15v6M16 3v5M16 14v4" strokeLinecap="round" />
        <rect x="5" y="6" width="6" height="9" rx="1" />
        <rect x="13" y="8" width="6" height="6" rx="1" fill="currentColor" />
      </svg>
    );
  if (type === "heikin")
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        className={className}
      >
        <path d="M6 4v3M6 13v4M12 6v3M12 15v3M18 9v3M18 17v3" strokeLinecap="round" />
        <rect x="4" y="7" width="4" height="6" rx="1" fill="currentColor" />
        <rect x="10" y="9" width="4" height="6" rx="1" fill="currentColor" />
        <rect x="16" y="12" width="4" height="5" rx="1" fill="currentColor" />
      </svg>
    );
  return <ChartCandlestick className={className} />;
}

export function ChartTypeMenu({
  type,
  onChange,
}: {
  type: ChartType;
  onChange: (t: ChartType) => void;
}) {
  const { open, setOpen, ref } = useDropdown();
  const current = CHART_TYPES.find((t) => t.id === type) ?? CHART_TYPES[0];
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Chart type: ${current.label}`}
        title={`Chart type: ${current.label}`}
        className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-7 place-items-center rounded-md"
      >
        <TypeIcon type={type} className="size-4" />
      </button>
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 w-72 rounded-lg border p-1.5 shadow-xl">
          <p className="text-muted px-2 pt-1 pb-1.5 text-[10.5px] font-semibold tracking-wide uppercase">
            Chart type
          </p>
          {CHART_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={type === t.id}
              onClick={() => {
                onChange(t.id);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-start gap-3 rounded-md px-2 py-2 text-left",
                type === t.id ? "bg-brand/10" : "hover:bg-foreground/5",
              )}
            >
              <TypeIcon
                type={t.id}
                className={cn(
                  "mt-px size-4 shrink-0",
                  type === t.id ? "text-brand-ink" : "text-muted",
                )}
              />
              <span className="min-w-0">
                <span
                  className={cn(
                    "block text-[12.5px]",
                    type === t.id ? "text-brand-ink font-semibold" : "font-medium",
                  )}
                >
                  {t.label}
                </span>
                <span className="text-muted block text-[11.5px] leading-snug">{t.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NumberField({
  label,
  hint,
  value,
  step,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  step: number;
  onChange: (v: number) => void;
}) {
  // Typed text is kept while editing; it's checked when you leave the box.
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const v = Number(text);
    if (Number.isFinite(v) && text.trim() !== "") onChange(v);
    setText(null);
  };
  return (
    <label className="flex items-center gap-1.5 text-[11.5px]" title={hint}>
      <span className="text-muted">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        value={text ?? String(value)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        className="border-border bg-surface tabular focus:border-brand h-7 w-14 rounded-md border px-1.5 text-[12px] outline-none"
      />
    </label>
  );
}

/**
 * The Indicators menu:
 *   On your chart   every indicator added, each with its own settings and colour
 *   Templates       ready-made sets for beginners + your own saved sets
 *   Add indicator   the library, searchable, grouped; add the same one many times
 */
export function IndicatorsMenu({
  value,
  onChange,
  vela,
}: {
  value: Indicator[];
  onChange: (list: Indicator[]) => void;
  /** On the Vela chart the library is Vela's own, with Vela's settings window. */
  vela?: VelaMenu;
}) {
  const { open, setOpen, ref } = useDropdown();
  const [editing, setEditing] = useState<string | null>(null);
  const [explain, setExplain] = useState<IndicatorType | null>(null);
  const [query, setQuery] = useState("");
  const [templatesRaw, setTemplatesRaw] = useLocalPref<string>("jaguar-indicator-templates", "");
  const saved = readTemplates(templatesRaw);
  const [naming, setNaming] = useState<string | null>(null);
  const count = value.length + (vela?.list.length ?? 0);
  const full = value.length >= MAX_INDICATORS;

  const update = (id: string, patch: Partial<Indicator>) =>
    onChange(value.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const add = (type: IndicatorType) => {
    if (full) return;
    const ind = newIndicator(type, value);
    onChange([...value, ind]);
    setEditing(ind.id);
  };
  const saveTemplate = (name: string) => {
    const clean = name.trim().slice(0, 40);
    if (!clean || !count) return;
    const tpl: IndicatorTemplate = {
      name: clean,
      indicators: value.map((i) => withoutId(i)),
      ...(vela?.list.length ? { vela: vela.list } : {}),
    };
    setTemplatesRaw(JSON.stringify([...saved.filter((t) => t.name !== clean), tpl]));
    setNaming(null);
  };

  const q = query.trim().toLowerCase();
  const matches = INDICATOR_TYPES.filter((t) => {
    if (!q) return true;
    const d = INDICATORS[t];
    return `${d.name} ${d.short} ${d.group} ${t}`.toLowerCase().includes(q);
  });

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Indicators: add as many as you like, the same one several times, and save sets as templates"
        className={cn(
          "flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium",
          count
            ? "text-brand-ink bg-brand/10"
            : "text-muted hover:text-foreground hover:bg-foreground/5",
        )}
      >
        <ChartSpline className="size-4" />
        <span className="@max-[44rem]:hidden">Indicators</span>
        {count > 0 && <span className="tabular text-[11px]">{count}</span>}
        <ChevronDown className="size-3 opacity-60" />
      </button>
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 max-h-[78vh] w-[24rem] overflow-y-auto overscroll-contain rounded-xl border p-2 shadow-xl">
          <div className="flex items-center px-2 pt-1 pb-1">
            <p className="text-[13px] font-semibold">Indicators</p>
            {count > 0 && (
              <button
                type="button"
                onClick={() => {
                  onChange([]);
                  vela?.onChange([]);
                }}
                className="text-muted hover:text-foreground ml-auto text-[11.5px] font-medium"
              >
                Remove all
              </button>
            )}
          </div>
          <p className="text-muted px-2 pb-2 text-[11.5px] leading-snug">
            Tools that turn past prices into lines to help you read the chart. They describe what
            already happened; none of them can tell you what happens next. Add as many as you like,
            even the same one twice (say EMA 9 and EMA 21).
          </p>

          {/* ---- On your chart ---- */}
          {count > 0 && (
            <Section title={`On your chart (${count})`}>
              <ul className="space-y-0.5">
                {value.map((ind) => (
                  <ActiveRow
                    key={ind.id}
                    ind={ind}
                    editing={editing === ind.id}
                    onEdit={() => setEditing(editing === ind.id ? null : ind.id)}
                    onUpdate={(patch) => update(ind.id, patch)}
                    onRemove={() => onChange(value.filter((i) => i.id !== ind.id))}
                    onDuplicate={() =>
                      !full &&
                      onChange([
                        ...value,
                        { ...newIndicator(ind.type, value), params: { ...ind.params } },
                      ])
                    }
                  />
                ))}
                {vela?.list.map((s) => (
                  <VelaRow
                    key={s.id}
                    study={s}
                    menu={vela}
                    onSettings={() => {
                      setOpen(false);
                      vela.onSettings(s.id);
                    }}
                  />
                ))}
              </ul>
            </Section>
          )}

          {/* ---- Templates ---- */}
          <Section title="Templates">
            <div className="flex flex-wrap gap-1.5 px-2">
              {[...STARTER_TEMPLATES, ...saved].map((tpl) => (
                <span
                  key={(tpl.builtIn ? "b:" : "s:") + tpl.name}
                  className="border-border group/tpl flex h-7 items-center rounded-md border text-[11.5px]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onChange(fromTemplate(tpl));
                      vela?.onChange((tpl.vela ?? []).map((s) => newVelaStudy(s.type, s.inputs)));
                    }}
                    title={`Use: ${[
                      ...tpl.indicators.map((i) => INDICATORS[i.type].label(i.params)),
                      ...(tpl.vela ?? []).map(velaStudyLabel),
                    ].join(", ")} (replaces what's on the chart)`}
                    className="hover:bg-foreground/5 h-full rounded-md px-2 font-medium"
                  >
                    {tpl.name}
                  </button>
                  {!tpl.builtIn && (
                    <button
                      type="button"
                      onClick={() =>
                        setTemplatesRaw(JSON.stringify(saved.filter((t) => t.name !== tpl.name)))
                      }
                      aria-label={`Delete template ${tpl.name}`}
                      className="text-muted hover:text-foreground grid h-full w-5 place-items-center"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="mt-2 px-2">
              {naming === null ? (
                <button
                  type="button"
                  disabled={!count}
                  onClick={() => setNaming("")}
                  className="text-brand-ink inline-flex items-center gap-1 text-[11.5px] font-semibold hover:underline disabled:pointer-events-none disabled:opacity-40"
                >
                  <Save className="size-3.5" /> Save what&apos;s on the chart as a template
                </button>
              ) : (
                <form
                  className="flex gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveTemplate(naming);
                  }}
                >
                  <input
                    autoFocus
                    value={naming}
                    onChange={(e) => setNaming(e.target.value)}
                    placeholder="Name, e.g. My scalping set"
                    aria-label="Template name"
                    className="border-border bg-surface focus:border-brand h-7 min-w-0 flex-1 rounded-md border px-2 text-[12px] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!naming.trim()}
                    className="bg-brand text-brand-foreground h-7 rounded-md px-2.5 text-[11.5px] font-semibold disabled:opacity-40"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setNaming(null)}
                    className="text-muted hover:text-foreground px-1 text-[11.5px]"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          </Section>

          {/* ---- Library ---- */}
          <Section title="Add an indicator">
            <div className="relative mx-2 mb-1.5">
              <Search className="text-muted pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  vela
                    ? `Search ${VELA_INDICATORS.length}: RSI, trend, volume...`
                    : "Search: RSI, trend, volume..."
                }
                aria-label="Search indicators"
                className="border-border bg-surface focus:border-brand h-8 w-full rounded-md border pr-2 pl-7 text-[12px] outline-none"
              />
            </div>
            {vela && <VelaLibrary menu={vela} query={q} />}
            {!vela && full && (
              <p className="text-muted px-2 pb-1 text-[11px]">
                {MAX_INDICATORS} on one chart is the most. Remove one to add another.
              </p>
            )}
            {!vela &&
              GROUPS.map((g) => {
                const types = matches.filter((t) => INDICATORS[t].group === g);
                if (!types.length) return null;
                return (
                  <div key={g} className="mb-1">
                    <p className="text-muted px-2 pt-1.5 pb-0.5 text-[10.5px] font-semibold tracking-wide uppercase">
                      {g}
                    </p>
                    {types.map((t) => {
                      const d = INDICATORS[t];
                      const n = value.filter((i) => i.type === t).length;
                      return (
                        <div key={t} className="hover:bg-foreground/[0.035] rounded-lg px-2 py-1.5">
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-[12.5px] font-semibold">
                                {d.name}
                                {n > 0 && (
                                  <span className="text-muted ml-1.5 text-[11px] font-medium">
                                    {n} on chart
                                  </span>
                                )}
                              </p>
                              <p className="text-muted text-[11.5px] leading-snug">{d.short}</p>
                              <button
                                type="button"
                                aria-expanded={explain === t}
                                onClick={() => setExplain(explain === t ? null : t)}
                                className="text-brand-ink text-[11px] font-medium underline-offset-2 hover:underline"
                              >
                                {explain === t ? "Hide explanation" : "What is this?"}
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => add(t)}
                              disabled={full}
                              aria-label={`Add ${d.name}`}
                              className="border-border hover:bg-foreground/5 flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11.5px] font-semibold disabled:opacity-40"
                            >
                              <Plus className="size-3.5" /> Add
                            </button>
                          </div>
                          {explain === t && <Explain type={t} />}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            {!vela && !matches.length && (
              <p className="text-muted px-2 py-2 text-[12px]">Nothing matches that search.</p>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

type VelaMenu = {
  list: VelaStudy[];
  onChange: (list: VelaStudy[]) => void;
  /** Opens Vela's settings window for one indicator. */
  onSettings: (id: string) => void;
};

/** Vela's own indicators, grouped, with a line each on what they tell you. */
function VelaLibrary({ menu, query }: { menu: VelaMenu; query: string }) {
  const { list, onChange } = menu;
  const full = list.length >= MAX_VELA_INDICATORS;
  const matches = VELA_INDICATORS.filter((i) =>
    `${i.name} ${i.short} ${i.group} ${i.type}`.toLowerCase().includes(query),
  );
  return (
    <>
      {full && (
        <p className="text-muted px-2 pb-1 text-[11px]">
          {MAX_VELA_INDICATORS} on one chart is the most. Remove one to add another.
        </p>
      )}
      {VELA_GROUPS.map((g) => {
        const rows = matches.filter((i) => i.group === g);
        if (!rows.length) return null;
        return (
          <div key={g} className="mb-1">
            <p className="text-muted px-2 pt-1.5 pb-0.5 text-[10.5px] font-semibold tracking-wide uppercase">
              {g}
            </p>
            {rows.map((i) => {
              const n = list.filter((s) => s.type === i.type).length;
              // The volume profile is one per chart.
              const single = i.type === "vpvr" && n > 0;
              return (
                <div
                  key={i.type}
                  className="hover:bg-foreground/[0.035] flex items-center gap-2 rounded-lg px-2 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold">
                      {i.name}
                      {n > 0 && (
                        <span className="text-muted ml-1.5 text-[11px] font-medium">
                          {n} on chart
                        </span>
                      )}
                    </p>
                    <p className="text-muted text-[11.5px] leading-snug">{i.short}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChange([...list, newVelaStudy(i.type)])}
                    disabled={full || single}
                    aria-label={`Add ${i.name}`}
                    className="border-border hover:bg-foreground/5 flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11.5px] font-semibold disabled:opacity-40"
                  >
                    <Plus className="size-3.5" /> Add
                  </button>
                </div>
              );
            })}
          </div>
        );
      })}
      {!matches.length && (
        <p className="text-muted px-2 py-2 text-[12px]">Nothing matches that search.</p>
      )}
    </>
  );
}

/** One of Vela's indicators on the chart: show / hide, settings, copy, remove. */
function VelaRow({
  study,
  menu,
  onSettings,
}: {
  study: VelaStudy;
  menu: VelaMenu;
  onSettings: () => void;
}) {
  const { list, onChange } = menu;
  const label = velaStudyLabel(study);
  return (
    <li className="flex items-center gap-2 rounded-lg px-2 py-1">
      <button
        type="button"
        onClick={onSettings}
        className={cn(
          "min-w-0 flex-1 truncate text-left text-[12.5px] font-medium",
          study.hidden && "text-muted line-through",
        )}
        title={`${label}: click for its settings`}
      >
        {label}
      </button>
      <IconBtn
        label={study.hidden ? "Show on chart" : "Hide from chart"}
        onClick={() =>
          onChange(list.map((s) => (s.id === study.id ? { ...s, hidden: !s.hidden } : s)))
        }
      >
        {study.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
      </IconBtn>
      <IconBtn label="Settings and colours" onClick={onSettings}>
        <Settings2 className="size-3.5" />
      </IconBtn>
      {study.type !== "vpvr" && (
        <IconBtn
          label="Add a copy (same settings)"
          onClick={() =>
            list.length < MAX_VELA_INDICATORS &&
            onChange([...list, newVelaStudy(study.type, study.inputs)])
          }
        >
          <Copy className="size-3.5" />
        </IconBtn>
      )}
      <IconBtn label="Remove" onClick={() => onChange(list.filter((s) => s.id !== study.id))}>
        <X className="size-3.5" />
      </IconBtn>
    </li>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-border border-t pt-2 pb-2">
      <p className="text-muted px-2 pb-1.5 text-[10.5px] font-semibold tracking-wide uppercase">
        {title}
      </p>
      {children}
    </div>
  );
}

function Explain({ type }: { type: IndicatorType }) {
  const d = INDICATORS[type];
  return (
    <div className="border-border mt-2 ml-4 space-y-2 rounded-lg border p-2.5 text-[12px] leading-relaxed">
      <p>
        <b className="font-semibold">What it shows. </b>
        {d.what}
      </p>
      <p>
        <b className="font-semibold">How traders use it. </b>
        {d.how}
      </p>
      <p className="text-muted text-[11.5px]">
        {d.pane === "own"
          ? "Shown in its own panel under the price."
          : "Drawn on top of the price."}
      </p>
    </div>
  );
}

/** One indicator on the chart: colour, name, show / hide, settings, copy, remove. */
function ActiveRow({
  ind,
  editing,
  onEdit,
  onUpdate,
  onRemove,
  onDuplicate,
}: {
  ind: Indicator;
  editing: boolean;
  onEdit: () => void;
  onUpdate: (patch: Partial<Indicator>) => void;
  onRemove: () => void;
  onDuplicate: () => void;
}) {
  const d = INDICATORS[ind.type];
  const changed = d.params.some((p) => ind.params[p.key] !== p.def);
  return (
    <li className={cn("rounded-lg px-2 py-1", editing && "bg-foreground/[0.035]")}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onEdit}
          className={cn(
            "min-w-0 flex-1 truncate text-left text-[12.5px] font-medium",
            ind.hidden && "text-muted line-through",
          )}
          title={`${d.name}: click for its settings`}
        >
          {indicatorLabel(ind)}
        </button>
        <IconBtn
          label={ind.hidden ? "Show on chart" : "Hide from chart"}
          onClick={() => onUpdate({ hidden: !ind.hidden })}
        >
          {ind.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
        </IconBtn>
        <IconBtn label="Settings" onClick={onEdit} active={editing}>
          <Settings2 className="size-3.5" />
        </IconBtn>
        <IconBtn label="Add a copy (same settings, new colour)" onClick={onDuplicate}>
          <Copy className="size-3.5" />
        </IconBtn>
        <IconBtn label="Remove" onClick={onRemove}>
          <X className="size-3.5" />
        </IconBtn>
      </div>
      {editing && (
        <div className="mt-1.5 mb-1 space-y-2 pl-[18px]">
          {d.params.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {d.params.map((p) => (
                <NumberField
                  key={p.key}
                  label={p.label}
                  hint={p.hint}
                  step={p.step}
                  value={ind.params[p.key]}
                  onChange={(v) =>
                    onUpdate({ params: { ...ind.params, [p.key]: clampParam(ind.type, p.key, v) } })
                  }
                />
              ))}
              {changed && (
                <button
                  type="button"
                  onClick={() => onUpdate({ params: defaultParams(ind.type) })}
                  className="text-muted hover:text-foreground text-[11.5px] underline-offset-2 hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          ) : (
            <p className="text-muted text-[11.5px]">No settings needed.</p>
          )}
          <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Colour">
            <span className="text-muted mr-1 text-[11.5px]">Colour</span>
            {[d.color, ...EXTRA_COLORS.filter((c) => c !== d.color)].slice(0, 8).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={ind.color === c}
                aria-label={`Colour ${c}`}
                onClick={() => onUpdate({ color: c })}
                className={cn(
                  "size-4 rounded-full",
                  ind.color === c &&
                    "ring-foreground ring-2 ring-offset-1 ring-offset-[var(--color-surface)]",
                )}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

function IconBtn({
  label,
  onClick,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded",
        active
          ? "bg-foreground/10 text-foreground"
          : "text-muted hover:text-foreground hover:bg-foreground/5",
      )}
    >
      {children}
    </button>
  );
}

/** "MA 20  EMA 50 ×" chips beside the chart's legend: hide / show or remove one. */
export function StudyChips({
  value,
  onChange,
}: {
  value: Indicator[];
  onChange: (list: Indicator[]) => void;
}) {
  if (!value.length) return null;
  return (
    <>
      {value.map((ind) => (
        <span
          key={ind.id}
          className="group/chip bg-surface/80 pointer-events-auto flex items-center gap-1 rounded px-1 text-[11px] font-medium"
          title={INDICATORS[ind.type].short}
        >
          <span
            style={{ color: ind.color }}
            className={cn(ind.hidden && "line-through opacity-50")}
          >
            {indicatorLabel(ind)}
          </span>
          <button
            type="button"
            aria-label={ind.hidden ? `Show ${indicatorLabel(ind)}` : `Hide ${indicatorLabel(ind)}`}
            onClick={() =>
              onChange(value.map((i) => (i.id === ind.id ? { ...i, hidden: !i.hidden } : i)))
            }
            className="text-muted hover:text-foreground grid size-4 place-items-center rounded opacity-0 group-hover/chip:opacity-100 focus-visible:opacity-100"
          >
            {ind.hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
          </button>
          <button
            type="button"
            aria-label={`Remove ${indicatorLabel(ind)}`}
            onClick={() => onChange(value.filter((i) => i.id !== ind.id))}
            className="text-muted hover:text-foreground grid size-4 place-items-center rounded opacity-60 group-hover/chip:opacity-100"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
    </>
  );
}
