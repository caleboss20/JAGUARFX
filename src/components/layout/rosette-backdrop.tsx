"use client";
/**
 * The marketing site's backdrop: a jaguar's coat in the dark.
 *
 * Jaguar rosettes (broken rings with a spot in the middle, the pattern that
 * tells a jaguar from a leopard) drift behind the page in two layers. As you
 * scroll, the near layer moves faster than the far one, and the spots surface
 * from the dark as they rise up the screen, like a big cat stepping out of the
 * shadows.
 *
 * Flat amber shapes only (no glows), drawn on one fixed canvas behind the
 * content. With "reduce motion" on, it is drawn once and only moves when you
 * scroll.
 */
import { useEffect, useRef } from "react";

type Rosette = {
  x: number;
  y: number;
  r: number;
  rot: number;
  /** Broken-ring pieces: [start angle, length]. */
  arcs: [number, number][];
  spot: boolean;
  /** How it breathes in and out over time. */
  phase: number;
};

const TILE = 1400; // the pattern repeats every TILE px vertically

function makeLayer(seedStart: number, count: number, rMin: number, rMax: number): Rosette[] {
  let seed = seedStart;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: count }, () => {
    const pieces = 3 + Math.floor(rand() * 3);
    const arcs: [number, number][] = [];
    let a = 0;
    for (let i = 0; i < pieces; i++) {
      const len = ((Math.PI * 2) / pieces) * (0.45 + rand() * 0.3);
      arcs.push([a, len]);
      a += (Math.PI * 2) / pieces + (rand() - 0.5) * 0.3;
    }
    return {
      x: rand(),
      y: rand() * TILE,
      r: rMin + rand() * (rMax - rMin),
      rot: rand() * Math.PI * 2,
      arcs,
      spot: rand() < 0.7,
      phase: rand() * Math.PI * 2,
    };
  });
}

const LAYERS = [
  { list: makeLayer(11, 34, 7, 12), speed: 0.12, alpha: 0.09 }, // far
  { list: makeLayer(29, 18, 16, 26), speed: 0.32, alpha: 0.16 }, // near
];

export function RosetteBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let scroll = window.scrollY;
    let shown = scroll; // eased scroll, so the pattern glides

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };

    let ink = "#ffa31a";
    let light = false;
    const readTheme = () => {
      light = document.documentElement.classList.contains("light");
      ink = light ? "#b35c00" : "#ffa31a";
    };

    const draw = (t: number) => {
      shown += (scroll - shown) * (still ? 1 : 0.09);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.lineCap = "round";
      for (const layer of LAYERS) {
        const shift = (shown * layer.speed) % TILE;
        for (const ro of layer.list) {
          // Repeat the tile down the screen.
          for (let base = -TILE; base < h + TILE; base += TILE) {
            const y = ro.y - shift + base;
            if (y < -60 || y > h + 60) continue;
            const x = ro.x * w;
            // Surfacing from the dark: hidden near the bottom, clear by the middle.
            const fromBottom = (h - y) / h; // 0 at the bottom, 1 at the top
            const surface = Math.min(1, Math.max(0, (fromBottom - 0.05) / 0.4));
            const breathe = still ? 1 : 0.85 + 0.15 * Math.sin(t / 2200 + ro.phase);
            const a = layer.alpha * (light ? 0.8 : 1) * surface * breathe;
            if (a < 0.005) continue;
            ctx.globalAlpha = a;
            ctx.lineWidth = ro.r * 0.42;
            for (const [start, len] of ro.arcs) {
              ctx.beginPath();
              ctx.ellipse(x, y, ro.r, ro.r * 0.82, ro.rot, start, start + len);
              ctx.stroke();
            }
            if (ro.spot) {
              ctx.beginPath();
              ctx.ellipse(x, y, ro.r * 0.24, ro.r * 0.2, ro.rot, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      ctx.globalAlpha = 1;
      if (!still) raf = requestAnimationFrame(draw);
    };

    const onScroll = () => {
      scroll = window.scrollY;
      if (still) draw(0);
    };
    const onResize = () => {
      resize();
      if (still) draw(0);
    };
    const themeWatch = new MutationObserver(() => {
      readTheme();
      if (still) draw(0);
    });
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    resize();
    readTheme();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    if (still) draw(0);
    else raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      themeWatch.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 h-screen w-screen"
    />
  );
}
