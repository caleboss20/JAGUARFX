/**
 * The mentor side's picture: a jaguar's big paw prints lead, and a cub's small
 * ones follow beside them. Mentor and student, in Jaguar's own words. It is
 * one image (the gold paw) placed along a path, so it suits both themes.
 */
import Image from "next/image";
import { cn } from "@/lib/utils";

const PAW = { src: "/home/3d/levelCub.webp", width: 520, height: 560 };

/** The drawing area the numbers below are measured in. */
const BOX = { width: 500, height: 300 };
/** The jaguar walks from here to there; the cub keeps beside and behind. */
const FROM = { x: 62, y: 178 };
const TO = { x: 438, y: 62 };
/** How far each foot falls from the middle of the path, and the cub's path from the jaguar's. */
const JAGUAR = { steps: [0, 0.33, 0.66, 1], size: 92, sway: 27, beside: 0 };
const CUB = { steps: [0, 0.16, 0.32, 0.48, 0.64], size: 38, sway: 13, beside: 96 };

const length = Math.hypot(TO.x - FROM.x, TO.y - FROM.y);
const along = { x: (TO.x - FROM.x) / length, y: (TO.y - FROM.y) / length };
/** Toes point the way they walk (the image's toes point up). */
const turn = (Math.atan2(along.y, along.x) * 180) / Math.PI + 90;

function prints({ steps, size, sway, beside }: typeof JAGUAR) {
  return steps.map((step, i) => {
    const off = beside + (i % 2 ? -sway : sway); // left foot, right foot
    const x = FROM.x + along.x * step * length - along.y * off;
    const y = FROM.y + along.y * step * length + along.x * off;
    return {
      left: `${((x - size / 2) / BOX.width) * 100}%`,
      top: `${((y - size / 2) / BOX.height) * 100}%`,
      width: `${(size / BOX.width) * 100}%`,
      transform: `rotate(${turn.toFixed(1)}deg)`,
    };
  });
}
const PRINTS = [...prints(JAGUAR), ...prints(CUB)];

export function PawTrail({ className }: { className?: string }) {
  return (
    <div
      role="img"
      aria-label="A jaguar's big paw prints, with a cub's small ones following beside them"
      className={cn("relative aspect-[5/3] w-full", className)}
    >
      {PRINTS.map((style, i) => (
        <Image key={i} {...PAW} alt="" sizes="100px" className="absolute h-auto" style={style} />
      ))}
    </div>
  );
}
