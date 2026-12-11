/**
 * "Closed in parts": a trade's parts and the rest, one row each, adding up to
 * its result (the story itself comes from trade-parts.ts). Shown in the
 * journal's trade page; renders nothing for a trade closed in one go.
 */
import { formatMoney, formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ClosedTrade } from "../paper-engine";
import { partsStory } from "../trade-parts";

const signed = (v: number) => `${v >= 0 ? "+" : "−"}${formatMoney(Math.abs(v))}`;
const tone = (v: number) => (v > 0 ? "text-profit" : v < 0 ? "text-loss" : "text-muted");

export function PartsBreakdown({ trade }: { trade: ClosedTrade }) {
  const story = partsStory(trade);
  if (!story) return null;
  return (
    <section className="border-border bg-surface rounded-xl border p-5">
      <h2 className="text-[13px] font-semibold">Closed in parts</h2>
      <p className="text-muted text-[11px]">
        Each part you banked, then what happened to the rest.
        {story.breakevenAfterFirst && " Your stop moved to entry after the first part."}
      </p>
      <table className="mt-3 w-full text-[12.5px]">
        <thead>
          <tr className="text-muted border-border border-b text-left text-[11px]">
            <th className="py-1.5 font-normal">Piece</th>
            <th className="py-1.5 font-normal">How it closed</th>
            <th className="py-1.5 text-right font-normal">Price</th>
            <th className="py-1.5 text-right font-normal">Size</th>
            <th className="py-1.5 text-right font-normal">Result</th>
          </tr>
        </thead>
        <tbody>
          {story.rows.map((r) => (
            <tr key={r.label} className="border-border/60 border-b">
              <td className="py-2 font-medium">{r.label}</td>
              <td className="text-muted py-2">{r.how}</td>
              <td className="tabular py-2 text-right">{formatQuote(r.price)}</td>
              <td className="tabular py-2 text-right">
                {Number(r.size.toPrecision(4))}{" "}
                <span className="text-muted text-[11px]">({Math.round(r.share * 100)}%)</span>
              </td>
              <td className={cn("tabular py-2 text-right font-semibold", tone(r.pnl))}>
                {signed(r.pnl)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="pt-2 font-semibold" colSpan={4}>
              Whole trade
            </td>
            <td className={cn("tabular pt-2 text-right font-semibold", tone(story.total))}>
              {signed(story.total)}
            </td>
          </tr>
        </tfoot>
      </table>
      <p className="text-muted mt-2 text-[11px]">
        Each result is after its fees. The entry fee and any overnight swap are counted with the
        rest.
      </p>
    </section>
  );
}
