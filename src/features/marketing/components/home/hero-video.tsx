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
 *   - the 7.7 MB file only loads on screens 768px or wider, for people who
 *     haven't asked for reduced motion; everyone else sees the plain background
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

export function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);

  // The video starts with no source (nothing downloads); a wide screen without
  // reduced motion gets the clip. Set on the element itself: no re-render needed.
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const wide = window.matchMedia(VIDEO_FROM).matches;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!wide || still) return;
    video.src = VIDEO_SRC;
    video.play().catch(() => {}); // muted, so browsers allow it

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
