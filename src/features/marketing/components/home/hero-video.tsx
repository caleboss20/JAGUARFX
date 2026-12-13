"use client";
/**
 * The jaguar behind the homepage headline: a slow, muted, looping clip
 * ("Majestic Jaguar Resting in Lush Jungle Habitat" by Pexels: awake and
 * looking at you; filmed upright, so it is cropped to the face (object-position), free under the Pexels licence, no credit
 * required; kept in public/home/video so we don't depend on their servers).
 * It fits "Wait like a jaguar": calm, patient.
 *
 * Calm and light by design:
 *   - an overlay in the page's colour keeps the headline readable (stronger
 *     in light mode), a slight blur keeps the jaguar a mood, not a picture,
 *     and the clip fades into the page at the bottom
 *   - the loop fades out and back in instead of jumping (LOOP_FADE_S)
 *   - the plain text hero is the default; the 7.7 MB clip is only tried on
 *     screens 768px or wider, without reduced motion, data saver or a 2G/3G
 *     link (videoWelcome), only shows once it really plays, and is stopped if
 *     it hasn't started within START_TIMEOUT_MS
 *   - muted, no controls, hidden from screen readers (it's decoration)
 */
import { useEffect, useRef } from "react";

const VIDEO_SRC = "/home/video/jaguar-hero.mp4";
/** Phones skip the video: it would cost their data for a background. */
const VIDEO_FROM = "(min-width: 768px)";
/**
 * The clip fades out over its last stretch and back in from the start, so
 * the loop never jumps from the last frame to the first. Seconds; matches
 * the opacity transition on the <video> (duration-1000).
 */
const LOOP_FADE_S = 1;
/** Not playing after this long (a slow network): give up and keep the plain hero. */
const START_TIMEOUT_MS = 6000;

/**
 * Whether this device should try the video at all. The plain text hero is
 * the default; the clip is an extra for wide screens on a decent connection.
 */
function videoWelcome(): boolean {
  if (!window.matchMedia(VIDEO_FROM).matches) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  // Network Information API (Chrome, Edge, Android): data saver or a slow link.
  const net = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (net?.saveData) return false;
  if (net?.effectiveType && /(^|-)(2g|3g)$/.test(net.effectiveType)) return false;
  return true;
}

export function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);

  // The video starts with no source (nothing downloads); a wide screen without
  // reduced motion gets the clip. Set on the element itself: no re-render needed.
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (!videoWelcome()) return;
    video.src = VIDEO_SRC;
    video.play().catch(() => {}); // muted, so browsers allow it

    // It stays invisible until it really plays (onPlaying), so a failed or slow
    // video never shows: the plain hero stays. A slow one is stopped, to save data.
    let started = false;
    const markStarted = () => (started = true);
    const giveUp = window.setTimeout(() => {
      if (started) return;
      video.removeAttribute("src");
      video.load(); // cancels the download
    }, START_TIMEOUT_MS);
    video.addEventListener("playing", markStarted);

    // Smooth loop: fade out near the end, restart, fade in.
    const nearEnd = () => {
      if (video.duration && video.currentTime > video.duration - LOOP_FADE_S) {
        video.style.opacity = "0";
      }
    };
    const restart = () => {
      video.currentTime = 0;
      video.play().catch(() => {});
      video.style.opacity = "";
    };
    video.addEventListener("timeupdate", nearEnd);
    video.addEventListener("ended", restart);
    return () => {
      window.clearTimeout(giveUp);
      video.removeEventListener("playing", markStarted);
      video.removeEventListener("timeupdate", nearEnd);
      video.removeEventListener("ended", restart);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[100svh]">
      <video
        ref={ref}
        muted
        playsInline
        preload="none"
        // Fades in once it really plays (the class only switches the opacity).
        onPlaying={(e) => e.currentTarget.classList.add("hero-video-in")}
        className="h-full w-full object-cover object-[50%_38%] opacity-0 blur-[2px] transition-opacity duration-1000 ease-in-out [&.hero-video-in]:opacity-100"
      />
      {/* Keeps the headline readable over the clip, and fades it into the page. */}
      {/* Light mode needs a stronger veil: dark text on fur is harder to read than light text. */}
      <div className="bg-background/85 dark:bg-background/75 absolute inset-0" />
      <div className="to-background absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-b from-transparent" />
    </div>
  );
}
