"use client";
/**
 * Bell in the top bar: your price alerts, your indicator alerts, and what alerts you and how (Sounds). Sound on/off, volume, sound
 * style, desktop notifications and a per-event list (entry hit, TP hit, SL
 * hit, ...). Every change is saved at once; "Test" plays the sound.
 */
import { useLocalPref } from "../use-local-pref";
import { SESSIONS } from "@/features/plan/plan-rules";
import {
  readSessionReminders,
  REMINDER_MINUTES,
  SESSION_REMINDERS_PREF,
} from "../session-reminders";
import { Bell, BellOff, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
  ALERT_EVENT_LABELS,
  ALERT_SETTINGS_KEY,
  desktopSupported,
  playAlertSound,
  readAlertSettings,
  requestDesktopPermission,
  type AlertSettings,
  type AlertStyle,
} from "../alerts";
import { usePriceAlerts } from "../price-alerts";
import { isWaiting } from "@/features/indicator-alerts/indicator-alerts";
import { useIndicatorAlerts } from "@/features/indicator-alerts/use-indicator-alerts";
import { IndicatorAlertsPanel } from "@/features/indicator-alerts/components/indicator-alerts-panel";
import { PriceAlertsPanel } from "./price-alerts-menu";

const STYLES: { id: AlertStyle; label: string }[] = [
  { id: "chime", label: "Chime" },
  { id: "bell", label: "Bell" },
  { id: "digital", label: "Digital" },
];

export function AlertSettingsMenu({
  priceAlerts,
}: {
  /** The chart's market, timeframe and live price, for the two alert tabs. */
  priceAlerts?: {
    symbol: string;
    interval: string;
    price: number | undefined;
    onPickOnChart: () => void;
  };
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"price" | "indicators" | "sounds">("price");
  const waiting =
    usePriceAlerts().filter((a) => !a.triggeredAt).length +
    useIndicatorAlerts().filter(isWaiting).length;
  const [s, setS] = useState<AlertSettings | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  function save(next: AlertSettings) {
    setS(next);
    try {
      localStorage.setItem(ALERT_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // storage full / blocked: settings last for this visit only
    }
  }

  async function toggleDesktop(on: boolean) {
    if (!s) return;
    if (!on) return save({ ...s, desktop: false });
    const p = await requestDesktopPermission();
    if (p === "granted") {
      setNote(null);
      save({ ...s, desktop: true });
    } else if (p === "unsupported") {
      setNote("This browser can't show desktop notifications.");
    } else {
      setNote(
        "Notifications are blocked for this site. Allow them in your browser's site settings (the icon left of the address bar), then try again.",
      );
    }
  }

  const muted = s ? !s.sound : false;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          if (!open) setS(readAlertSettings());
          setNote(null);
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-label="Alerts"
        title="Alerts: price alerts, sounds and notifications"
        className="text-muted hover:text-foreground hover:bg-foreground/5 relative grid size-9 place-items-center rounded-md"
      >
        {muted ? <BellOff className="size-4" /> : <Bell className="size-4" />}
        {waiting > 0 && (
          <span
            className="bg-brand absolute top-1 right-1 grid h-3.5 min-w-3.5 place-items-center rounded-full px-0.5 text-[9px] leading-none font-bold text-white"
            aria-label={`${waiting} alert${waiting === 1 ? "" : "s"} waiting`}
          >
            {waiting}
          </span>
        )}
      </button>
      {open && s && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-2 w-80 rounded-lg border p-3 text-[12px] shadow-xl">
          {priceAlerts && (
            <div role="tablist" className="bg-foreground/[0.05] mb-3 flex rounded-md p-0.5">
              {(
                [
                  ["price", "Price"],
                  ["indicators", "Indicators"],
                  ["sounds", "Sounds"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={cn(
                    "h-7 flex-1 rounded text-[12px] font-medium",
                    tab === id ? "bg-surface text-foreground" : "text-muted hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {priceAlerts && tab === "price" ? (
            <PriceAlertsPanel
              symbol={priceAlerts.symbol}
              price={priceAlerts.price}
              onPickOnChart={priceAlerts.onPickOnChart}
              onClose={() => setOpen(false)}
            />
          ) : priceAlerts && tab === "indicators" ? (
            <IndicatorAlertsPanel
              symbol={priceAlerts.symbol}
              interval={priceAlerts.interval}
              onClose={() => setOpen(false)}
            />
          ) : (
            <>
              <p className="font-semibold">Trade alerts</p>
              <p className="text-muted mt-1 text-[10.5px] leading-snug">
                Hear a sound when your entry, take profit or stop loss is hit, even if you&apos;re
                looking at another tab.
              </p>

              <Row label="Sound">
                <Switch on={s.sound} onChange={(v) => save({ ...s, sound: v })} label="Sound" />
              </Row>

              <div className={cn("space-y-2.5", !s.sound && "pointer-events-none opacity-40")}>
                <div className="flex items-center gap-2">
                  <span className="text-muted w-14 shrink-0">Volume</span>
                  <Slider
                    value={Math.round(s.volume * 100)}
                    min={0}
                    max={100}
                    onChange={(v) => save({ ...s, volume: v / 100 })}
                    label="Alert volume"
                  />
                  <span className="tabular text-muted w-8 text-right">
                    {Math.round(s.volume * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted w-14 shrink-0">Sound</span>
                  <div className="border-border flex flex-1 rounded-md border p-0.5">
                    {STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          const next = { ...s, style: st.id };
                          save(next);
                          playAlertSound("tp", next);
                        }}
                        className={cn(
                          "h-6 flex-1 rounded text-[11px] font-medium",
                          s.style === st.id
                            ? "bg-brand text-brand-foreground"
                            : "hover:bg-foreground/5",
                        )}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {(
                    [
                      ["entry", "Entry"],
                      ["tp", "TP"],
                      ["sl", "SL"],
                    ] as const
                  ).map(([k, l]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => playAlertSound(k, s)}
                      className="border-border hover:bg-foreground/5 flex h-7 flex-1 items-center justify-center gap-1 rounded-md border text-[11px] font-medium"
                      title={`Test the ${ALERT_EVENT_LABELS[k].toLowerCase()} sound`}
                    >
                      <Play className="size-3" /> {l}
                    </button>
                  ))}
                </div>
              </div>

              {desktopSupported() && (
                <Row
                  label="Desktop notifications"
                  hint="A pop-up from your computer, even when the browser is minimised."
                >
                  <Switch
                    on={s.desktop}
                    onChange={(v) => void toggleDesktop(v)}
                    label="Desktop notifications"
                  />
                </Row>
              )}
              {note && <p className="text-loss mt-1.5 text-[10.5px] leading-snug">{note}</p>}

              <p className="text-muted mt-3 mb-1.5 text-[10.5px] font-semibold tracking-wide uppercase">
                Alert me when
              </p>
              <div className="space-y-1">
                {(Object.keys(ALERT_EVENT_LABELS) as (keyof AlertSettings["events"])[]).map((k) => (
                  <label key={k} className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input
                      type="checkbox"
                      checked={s.events[k]}
                      onChange={(e) =>
                        save({ ...s, events: { ...s.events, [k]: e.target.checked } })
                      }
                      className="accent-brand size-3.5"
                    />
                    {ALERT_EVENT_LABELS[k]}
                  </label>
                ))}
              </div>
              <SessionReminderSettings />
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** "London opens in 10 minutes": which sessions, and how long before (session-reminders.ts). */
function SessionReminderSettings() {
  const [raw, setRaw] = useLocalPref<string>(SESSION_REMINDERS_PREF, "");
  const settings = readSessionReminders(raw);
  const save = (next: typeof settings) => setRaw(JSON.stringify(next));
  return (
    <>
      <p className="text-muted mt-3 mb-1.5 text-[10.5px] font-semibold tracking-wide uppercase">
        Remind me before a session opens
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {SESSIONS.map((name) => (
          <label key={name} className="flex cursor-pointer items-center gap-1.5 py-0.5">
            <input
              type="checkbox"
              checked={settings.sessions.includes(name)}
              onChange={(e) =>
                save({
                  ...settings,
                  sessions: e.target.checked
                    ? [...settings.sessions, name]
                    : settings.sessions.filter((x) => x !== name),
                })
              }
              className="accent-brand size-3.5"
            />
            {name}
          </label>
        ))}
        <select
          value={settings.minutes}
          onChange={(e) => save({ ...settings, minutes: Number(e.target.value) })}
          aria-label="How long before the session opens"
          className="border-border bg-surface ml-auto h-7 rounded-md border px-1.5 text-[11.5px]"
        >
          {REMINDER_MINUTES.map((m) => (
            <option key={m} value={m}>
              {m} min before
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-border mt-3 mb-2.5 flex items-center gap-2 border-t pt-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{label}</p>
        {hint && <p className="text-muted text-[10.5px] leading-snug">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Switch({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors",
        on ? "bg-brand" : "bg-foreground/20",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform",
          on ? "translate-x-4" : "translate-x-0",
        )}
      />
    </button>
  );
}
