"use client";
/**
 * The hero headline, word by word: each word rises out of its line (the
 * line clips it, like type coming up from behind a shelf) and comes into
 * focus. The style Linear, Vercel and Apple use for their headlines: quick,
 * calm, then still. Reduced motion: shown as is.
 */
import { Fragment } from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE = [0.22, 1, 0.36, 1] as const;

function Words({ text, start, className }: { text: string; start: number; className?: string }) {
  const still = useReducedMotion();
  const words = text.split(" ");
  return words.map((word, i) => (
    <Fragment key={i}>
      {/* pb/-mb: room for descenders (y, p) inside the clipping line */}
      <span className="-mb-[0.12em] inline-block overflow-hidden pb-[0.12em] align-bottom">
        <motion.span
          className={`inline-block ${className ?? ""}`}
          // Same first frame on the server and in the browser (no hydration
          // mismatch); with reduced motion the words just appear at once.
          initial={{ y: "105%", filter: "blur(10px)", opacity: 0 }}
          animate={{ y: "0%", filter: "blur(0px)", opacity: 1 }}
          transition={
            still ? { duration: 0 } : { duration: 0.9, ease: EASE, delay: start + i * 0.08 }
          }
        >
          {word}
        </motion.span>
      </span>
      {i < words.length - 1 && " "}
    </Fragment>
  ));
}

export function HeroTitle() {
  return (
    <h1 className="mx-auto mt-10 max-w-5xl text-[clamp(2.6rem,7.4vw,5.9rem)] leading-[1] font-semibold tracking-[-0.035em] text-balance md:mt-16">
      <span className="sr-only">Chart it. Analyse it. Trade it, with your risk managed.</span>
      <span aria-hidden>
        <Words text="Chart it. Analyse it. Trade it," start={0.1} />
        <br />
        <Words text="with your risk managed." start={0.5} className="dim" />
      </span>
    </h1>
  );
}
