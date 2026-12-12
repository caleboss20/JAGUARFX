"use client";
/**
 * Trade alerts: sounds and desktop notifications for paper-engine events
 * (entry hit on a limit / stop order, take profit hit, stop loss hit, ...).
 *
 * Sounds are synthesised with the Web Audio API (no audio files): short
 * musical phrases with a soft attack and natural decay, so they sound like
 * real alert tones, not beeps:
 *   take profit  bright rising arpeggio      stop loss    low falling phrase
 *   entry / fill two-note "ding-ding"         placed       soft single note
 *
 * Settings are saved in localStorage and read fresh on every event.
 */
import type { AlertKind, EngineEvent } from "./paper-engine";

export type AlertStyle = "chime" | "bell" | "digital";

export type AlertSettings = {
  sound: boolean;
  /** 0..1 */
  volume: number;
  style: AlertStyle;
  /** Desktop notifications (also when Jaguar is in another tab / minimised). */
  desktop: boolean;
  /** Which events alert you. */
  events: Record<Exclude<AlertKind, "info">, boolean>;
};

export const ALERT_SETTINGS_KEY = "jaguar-alert-settings";

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  sound: true,
  volume: 0.7,
  style: "chime",
  desktop: false,
  events: {
    entry: true,
    tp: true,
    sl: true,
    filled: true,
    placed: false,
    closed: false,
    swap: true,
  },
};

/** Human labels for the settings panel. */
export const ALERT_EVENT_LABELS: Record<keyof AlertSettings["events"], string> = {
  entry: "Limit / stop entry hit",
  tp: "Take profit hit",
  sl: "Stop loss hit",
  filled: "Market order filled",
  placed: "Pending order placed",
  closed: "Position closed by you",
  swap: "Overnight swap charged",
};

export function readAlertSettings(raw?: string | null): AlertSettings {
  try {
    const value = raw ?? localStorage.getItem(ALERT_SETTINGS_KEY);
    if (!value) return DEFAULT_ALERT_SETTINGS;
    const parsed = JSON.parse(value) as Partial<AlertSettings>;
    return {
      ...DEFAULT_ALERT_SETTINGS,
      ...parsed,
      events: { ...DEFAULT_ALERT_SETTINGS.events, ...(parsed.events ?? {}) },
    };
  } catch {
    return DEFAULT_ALERT_SETTINGS;
  }
}

// ---------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume(); // browsers unlock audio after a click
  return ctx;
}

/** One note with a soft attack and exponential decay; partials give it a bell-like body. */
function note(
  c: AudioContext,
  out: AudioNode,
  freq: number,
  at: number,
  length: number,
  style: AlertStyle,
) {
  const partials: [number, number][] =
    style === "bell"
      ? [
          [1, 1],
          [2.76, 0.35],
          [5.4, 0.12],
        ]
      : style === "digital"
        ? [[1, 1]]
        : [
            [1, 1],
            [2, 0.25],
            [3, 0.08],
          ];
  const decay = style === "bell" ? length * 2.2 : style === "digital" ? length * 0.6 : length * 1.4;
  for (const [ratio, level] of partials) {
    const osc = c.createOscillator();
    const env = c.createGain();
    osc.type = style === "digital" ? "square" : "sine";
    osc.frequency.value = freq * ratio;
    const peak = (style === "digital" ? 0.12 : 0.35) * level;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }
}

/** Musical phrase per event (Hz, start offset s, length s). */
const PHRASES: Record<Exclude<AlertKind, "info">, [number, number, number][]> = {
  tp: [
    [784, 0, 0.18], // G5
    [988, 0.12, 0.18], // B5
    [1319, 0.24, 0.45], // E6
  ],
  sl: [
    [523, 0, 0.22], // C5
    [415, 0.16, 0.22], // G#4
    [330, 0.32, 0.5], // E4
  ],
  entry: [
    [880, 0, 0.16], // A5
    [1175, 0.14, 0.35], // D6
  ],
  filled: [
    [880, 0, 0.16],
    [1175, 0.14, 0.35],
  ],
  placed: [[659, 0, 0.3]], // E5
  closed: [
    [698, 0, 0.18],
    [587, 0.14, 0.3],
  ],
  swap: [[392, 0, 0.35]], // G4, low and short
};

export function playAlertSound(kind: Exclude<AlertKind, "info">, settings: AlertSettings) {
  const c = audio();
  if (!c) return;
  const master = c.createGain();
  master.gain.value = Math.max(0, Math.min(1, settings.volume));
  master.connect(c.destination);
  const t0 = c.currentTime + 0.02;
  for (const [f, offset, len] of PHRASES[kind])
    note(c, master, f, t0 + offset, len, settings.style);
}

// ---------------------------------------------------------------------------
// Desktop notifications
// ---------------------------------------------------------------------------

export function desktopSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export async function requestDesktopPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!desktopSupported()) return "unsupported";
  if (Notification.permission === "default") return Notification.requestPermission();
  return Notification.permission;
}

/** Sound + desktop notification for one engine event, according to the settings. */
export function alertFor(e: EngineEvent) {
  if (!e.kind || e.kind === "info") return;
  const s = readAlertSettings();
  if (!s.events[e.kind]) return;
  if (s.sound) playAlertSound(e.kind, s);
  if (s.desktop && desktopSupported() && Notification.permission === "granted") {
    try {
      new Notification(`Jaguar · ${e.title}`, { body: e.detail, icon: "/icon.svg", tag: e.id });
    } catch {
      // Some browsers only allow notifications from a service worker: ignore.
    }
  }
}

// ---------------------------------------------------------------------------
// Price alerts ("tell me when BTC gets to 80,000")
// ---------------------------------------------------------------------------

/** A rising "ding-ding-DING", played twice so it's hard to miss. */
const PRICE_PHRASE: [number, number, number][] = [
  [988, 0, 0.14], // B5
  [1319, 0.12, 0.14], // E6
  [1568, 0.24, 0.3], // G6
  [988, 0.7, 0.14],
  [1319, 0.82, 0.14],
  [1568, 0.94, 0.4],
];

export function playPriceAlertSound(settings: AlertSettings) {
  const c = audio();
  if (!c) return;
  const master = c.createGain();
  master.gain.value = Math.max(0, Math.min(1, settings.volume));
  master.connect(c.destination);
  const t0 = c.currentTime + 0.02;
  for (const [f, offset, len] of PRICE_PHRASE) note(c, master, f, t0 + offset, len, settings.style);
}

// ---------------------------------------------------------------------------
// Alarm: a price alert keeps ringing until you close its card
// ---------------------------------------------------------------------------

/** Rings this many times, ALARM_GAP_MS apart, unless stopped sooner. */
const ALARM_RINGS = 10;
const ALARM_GAP_MS = 3_000;
const alarms = new Map<string, number>();

/** Plays the price alert sound now and again every 3 s (about 30 s in all), until stopAlarm. */
export function startAlarm(tag: string, settings: AlertSettings) {
  stopAlarm(tag);
  let rung = 1;
  playPriceAlertSound(settings);
  const id = window.setInterval(() => {
    if (++rung > ALARM_RINGS) return stopAlarm(tag);
    playPriceAlertSound(settings);
  }, ALARM_GAP_MS);
  alarms.set(tag, id);
}

export function stopAlarm(tag: string) {
  const id = alarms.get(tag);
  if (id !== undefined) window.clearInterval(id);
  alarms.delete(tag);
}

/**
 * Browsers only allow sound after you click or press a key on the page.
 * Called once by the alert watchers: the first click anywhere in Jaguar
 * switches sound on for the whole visit, so alerts can ring later even
 * if you've walked away.
 */
export function unlockSoundOnFirstTouch() {
  if (typeof window === "undefined") return;
  const unlock = () => {
    const c = audio();
    if (c?.state === "running") {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    }
  };
  window.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", unlock, true);
}

/** True when the browser is still blocking sound (no click on the page yet). */
export function soundBlocked() {
  return !ctx || ctx.state !== "running";
}

/**
 * Sound + desktop notification for a price alert, per the alert settings
 * (sound on/off, volume, style, desktop). Clicking the notification brings
 * Jaguar back to the front and opens that market.
 */
export function alertForPrice(title: string, body: string, tag: string, href: string) {
  const s = readAlertSettings();
  if (s.sound) startAlarm(tag, s);
  desktopNotice(title, body, tag, href);
}

/**
 * A desktop notification only (no sound), when your alert settings allow it:
 * a click opens `href` on this site. For calm heads-ups like big news coming.
 */
export function desktopNotice(title: string, body: string, tag: string, href: string) {
  const s = readAlertSettings();
  if (!s.desktop || !desktopSupported() || Notification.permission !== "granted") return;
  try {
    const n = new Notification(`Jaguar · ${title}`, { body, icon: "/icon.svg", tag });
    n.onclick = () => {
      window.focus();
      window.location.assign(href);
    };
  } catch {
    // Some browsers only allow notifications from a service worker: ignore.
  }
}
