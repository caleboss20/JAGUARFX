"use client";
/**
 * Tiny Client Component: puts server-fetched prices into the live store
 * (browser memory). Renders nothing.
 */
import { useEffect } from "react";
import { seedQuotes } from "../live-store";
import type { Quote } from "../types";

export function SeedQuotes({ quotes }: { quotes: Quote[] }) {
  useEffect(() => seedQuotes(quotes), [quotes]);
  return null;
}
