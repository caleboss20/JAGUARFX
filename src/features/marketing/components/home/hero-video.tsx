"use client";
/**
 * The jaguar behind the homepage headline: a slow, muted, looping clip
 * ("Majestic Jaguar Resting in Lush Jungle Habitat" by Pexels: awake and
 * looking at you; filmed upright, so it is cropped to the face (object-position), free under the Pexels licence, no credit
 * required; kept in public/home/video so we don't depend on their servers).
 * It fits "Wait like a jaguar": calm, patient.
 *
 * Calm and light by design:
 *   - a dark overlay keeps the headline readable, and the clip fades into
 *     the page at the bottom
 *   - the 7.7 MB file only loads on screens 768px or wider, for people who
 *     haven't asked for reduced motion; everyone else sees the plain background
 *   - muted, no controls, hidden from screen readers (it's decoration)
 */
import { useEffect, useRef } from "react";

const VIDEO_SRC = "/home/video/jaguar-hero.mp4";
/** Phones skip the video: it would cost their data for a background. */
const VIDEO_FROM = "(min-width: 768px)";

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
  }, []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[100svh]">
      <video
        ref={ref}
        muted
        loop
        playsInline
        preload="none"
        onPlaying={(e) => e.currentTarget.classList.add("hero-video-in")}
        className="h-full w-full object-cover object-[50%_38%] opacity-0 [&.hero-video-in]:opacity-100"
      />
      {/* Keeps the headline readable over the clip, and fades it into the page. */}
      <div className="bg-background/75 absolute inset-0" />
      <div className="to-background absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-b from-transparent" />
    </div>
  );
}
