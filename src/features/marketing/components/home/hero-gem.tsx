"use client";
/**
 * The hero's live centrepiece: a golden brilliant-cut diamond, drawn in 3D on
 * a <canvas> and turning slowly. Its facets catch a moving light, its corners
 * sparkle, and gold dust drifts around it.
 *
 * Plain canvas 2D (no 3D library): a few dozen triangles, projected and
 * painted back to front each frame. Cheap enough for any laptop.
 * - Pauses while off screen or in a background tab.
 * - People who ask for reduced motion get one still frame.
 */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

type V3 = [number, number, number];

/** A brilliant cut: 8-sided table, 16-point girdle, pointed pavilion. */
function buildGem() {
  const verts: V3[] = [];
  const TABLE = 8;
  const GIRDLE = 16;
  for (let i = 0; i < TABLE; i++) {
    const a = (i / TABLE) * Math.PI * 2;
    verts.push([Math.cos(a) * 0.56, 0.38, Math.sin(a) * 0.56]);
  }
  for (let i = 0; i < GIRDLE; i++) {
    const a = ((i - 0.5) / GIRDLE) * Math.PI * 2;
    verts.push([Math.cos(a), 0, Math.sin(a)]);
  }
  const apex = verts.push([0, -1.05, 0]) - 1;
  const t = (i: number) => (i + TABLE) % TABLE;
  const g = (i: number) => TABLE + ((i + GIRDLE) % GIRDLE);
  const faces: number[][] = [];
  faces.push(Array.from({ length: TABLE }, (_, i) => i)); // the table (top)
  for (let i = 0; i < TABLE; i++) {
    faces.push([t(i), g(2 * i + 1), t(i + 1)]); // star facets
    faces.push([t(i), g(2 * i), g(2 * i + 1)]); // upper girdle facets
    faces.push([t(i + 1), g(2 * i + 1), g(2 * i + 2)]);
  }
  for (let i = 0; i < GIRDLE; i++) faces.push([g(i), g(i + 1), apex]); // pavilion
  return { verts, faces };
}

const GEM = buildGem();

export function HeroGem({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Gold dust: points on slow orbits around the gem.
    const dust = Array.from({ length: 70 }, (_, i) => ({
      r: 1.25 + ((i * 37) % 100) / 100,
      a: (i * 2.399) % (Math.PI * 2),
      y: (((i * 53) % 100) / 100 - 0.5) * 1.6,
      speed: 0.04 + ((i * 17) % 10) / 160,
      size: 0.6 + ((i * 29) % 10) / 9,
    }));

    let frame = 0;
    let visible = true;
    const draw = (time: number) => {
      const s = time / 1000;
      // On the light site the pale gold lines would vanish: use deeper amber.
      const light = document.documentElement.classList.contains("light");
      const line = light ? "200,120,10" : "255,200,110";
      ctx.clearRect(0, 0, w, h);
      const size = Math.min(w, h) * 0.34;
      const cx = w / 2;
      const cy = h * 0.47;
      const yaw = s * 0.25;
      const tilt = 0.42 + Math.sin(s * 0.3) * 0.06;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosX = Math.cos(tilt);
      const sinX = Math.sin(tilt);
      const rotate = ([x, y, z]: V3): V3 => {
        const x1 = x * cosY + z * sinY;
        const z1 = -x * sinY + z * cosY;
        return [x1, y * cosX - z1 * sinX, y * sinX + z1 * cosX];
      };
      const project = ([x, y, z]: V3) => {
        const p = 3.2 / (3.2 + z);
        return [cx + x * size * p, cy - y * size * p] as const;
      };

      // Soft light under the gem
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 1.6);
      glow.addColorStop(0, "rgba(255,170,40,0.10)");
      glow.addColorStop(1, "rgba(255,170,40,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Dust behind the gem (z > 0 is away from the viewer)
      const drawDust = (front: boolean) => {
        for (const d of dust) {
          const a = d.a + s * d.speed;
          const p = rotate([Math.cos(a) * d.r, d.y, Math.sin(a) * d.r]);
          if (front !== p[2] < 0) continue;
          const [px, py] = project(p);
          const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(s * 1.3 + d.a * 3));
          ctx.fillStyle = light
            ? `rgba(215,${130 + Math.round(30 * twinkle)},20,${0.3 + 0.5 * twinkle})`
            : `rgba(255,${190 + Math.round(40 * twinkle)},120,${0.25 + 0.45 * twinkle})`;
          ctx.beginPath();
          ctx.arc(px, py, d.size, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      drawDust(false);

      // Facets, back to front, shaded by a light that circles slowly
      const rv = GEM.verts.map(rotate);
      const lamp: V3 = [Math.cos(s * 0.5) * 0.6, 0.7, -0.6];
      const faces = GEM.faces
        .map((f) => {
          const [a, b, c] = [rv[f[0]], rv[f[1]], rv[f[2]]];
          const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          let n: V3 = [
            u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0],
          ];
          const len = Math.hypot(...n) || 1;
          n = [n[0] / len, n[1] / len, n[2] / len];
          const depth = f.reduce((sum, i) => sum + rv[i][2], 0) / f.length;
          return { f, n, depth };
        })
        .sort((p, q) => q.depth - p.depth);
      for (const { f, n } of faces) {
        const facing = -n[2]; // > 0: towards the viewer
        const lit = Math.max(0, n[0] * lamp[0] + n[1] * lamp[1] + n[2] * lamp[2]);
        const pts = f.map((i) => project(rv[i]));
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        const alpha = (facing > 0 ? 0.05 + lit * 0.34 : 0.02) * (light ? 0.4 : 1);
        ctx.fillStyle = `rgba(255,${150 + Math.round(lit * 80)},${30 + Math.round(lit * 90)},${alpha})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${line},${facing > 0 ? (light ? 0.75 : 0.55) : 0.14})`;
        ctx.lineWidth = facing > 0 ? 1.1 : 0.7;
        ctx.stroke();
      }

      // Sparkles on the front corners
      rv.forEach((p, i) => {
        if (p[2] > -0.2) return;
        const tw = Math.max(0, Math.sin(s * 1.7 + i * 1.9)) ** 8;
        if (tw < 0.05) return;
        const [x, y] = project(p);
        const r = 2 + tw * 9;
        ctx.strokeStyle = light ? `rgba(200,120,10,${tw})` : `rgba(255,240,200,${tw})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - r, y);
        ctx.lineTo(x + r, y);
        ctx.moveTo(x, y - r);
        ctx.lineTo(x, y + r);
        ctx.stroke();
        ctx.fillStyle = light ? `rgba(220,140,20,${tw})` : `rgba(255,250,230,${tw})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      });

      drawDust(true);
    };

    const loop = (time: number) => {
      draw(time);
      if (visible && !still) frame = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry.isIntersecting && !document.hidden;
      if (visible && !was && !still) frame = requestAnimationFrame(loop);
    });
    io.observe(canvas);
    const onVisibility = () => {
      const was = visible;
      visible = !document.hidden;
      if (visible && !was && !still) frame = requestAnimationFrame(loop);
    };
    document.addEventListener("visibilitychange", onVisibility);
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={cn("block", className)} />;
}
