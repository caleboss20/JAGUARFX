/** A version's entry, stop and target as lines on the chart. No screen here. */
import type { ChartLine } from "@/features/trade/components/trade-chart";
import type { Levels } from "./fix";

/**
 * With `whose` ("Your") the lines are dashed and faded, to lie beside somebody else's. With
 * `onMove` they can be dragged.
 */
export function levelLines(
  { side, entry, stop, target }: Levels,
  whose?: string,
  onMove?: (level: "entry" | "stop" | "target", price: number) => void,
): ChartLine[] {
  const line = (
    kind: ChartLine["kind"],
    level: "entry" | "stop" | "target",
    price: number | null,
    name: string,
  ): ChartLine[] =>
    price === null
      ? []
      : [
          {
            id: `${whose ?? ""}${kind}`,
            kind,
            price,
            title: whose ? `${whose} ${name.toLowerCase()}` : name,
            style: whose ? "ticket" : "position",
            onMove: onMove && ((to) => onMove(level, to)),
          },
        ];
  return [
    ...line("entry", "entry", entry, side === "buy" ? "Buy" : "Sell"),
    ...line("sl", "stop", stop, "Stop"),
    ...line("tp", "target", target, "Target"),
  ];
}
