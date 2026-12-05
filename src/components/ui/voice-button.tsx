"use client";
/**
 * Talk instead of typing: the browser's own speech recognition (Edge and
 * Chrome have it, free) turns what you say into text. Each finished
 * sentence is handed to `onText`. Hidden where the browser can't do it.
 */
import { Mic, MicOff } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
type RecognitionCtor = new () => Recognition;

const ctor = (): RecognitionCtor | undefined => {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export function VoiceButton({
  onText,
  className,
}: {
  onText: (text: string) => void;
  className?: string;
}) {
  const supported = useSyncExternalStore(
    () => () => {},
    () => !!ctor(),
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const rec = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  });
  useEffect(() => () => rec.current?.stop(), []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const R = ctor();
    if (!R) return;
    const r = new R();
    r.lang = navigator.language || "en-US";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          const t = res[0].transcript.trim();
          if (t)
            onTextRef.current(
              t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : "."),
            );
        }
      }
    };
    r.onerror = (e) =>
      setError(
        e.error === "not-allowed"
          ? "Allow the microphone in your browser to talk."
          : "Couldn't hear that. Try again.",
      );
    r.onend = () => setListening(false);
    rec.current = r;
    setError("");
    r.start();
    setListening(true);
  }

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={listening}
        title={listening ? "Stop listening" : "Talk instead of typing"}
        className={cn(
          "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium",
          listening
            ? "border-brand bg-brand/10 text-brand-ink"
            : "border-border text-muted hover:text-foreground",
        )}
      >
        {listening ? (
          <MicOff className="size-3.5" aria-hidden />
        ) : (
          <Mic className="size-3.5" aria-hidden />
        )}
        {listening ? "Listening… tap to stop" : "Talk"}
      </button>
      {error && <span className="text-loss text-[11.5px]">{error}</span>}
    </span>
  );
}
