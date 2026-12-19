"use client";
/**
 * Tells once when something really comes on screen. A post's picture is fetched then, not with
 * the whole list, and "seen" means it was in front of the student.
 */
import { useEffect, useRef, type RefObject } from "react";

export function useOnScreen(box: RefObject<HTMLElement | null>, onSeen: (() => void) | null) {
  const latest = useRef(onSeen);
  useEffect(() => {
    latest.current = onSeen;
  });
  const isWaiting = onSeen !== null;
  useEffect(() => {
    if (!box.current || !isWaiting) return;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        watcher.disconnect();
        latest.current?.();
      },
      // Half of a tall post may never fit on screen, so a fifth is enough.
      { threshold: 0.2 },
    );
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [box, isWaiting]);
}
