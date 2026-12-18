import { describe, expect, it, vi } from "vitest";
import { analysisLines } from "./analysis-lines";
import type { ChartLine } from "./components/trade-chart";

const line = (id: string, kind: ChartLine["kind"]): ChartLine => ({
  id,
  kind,
  price: 100,
  style: "position",
  title: id,
  onMove: vi.fn(),
});

describe("lines in Analysis mode", () => {
  const out = analysisLines([
    line("t1-sl", "sl"),
    line("t1-tp", "tp"),
    line("ticket-sl", "sl"),
    line("alert-a1", "alert"),
  ]);
  const byId = (id: string) => out.find((l) => l.id === id);

  it("shows a trade's stop and target, locked", () => {
    expect(byId("t1-sl")).toMatchObject({ price: 100, onMove: undefined });
    expect(byId("t1-tp")).toMatchObject({ price: 100, onMove: undefined });
  });
  it("leaves out the order ticket's draft lines", () => {
    expect(byId("ticket-sl")).toBeUndefined();
  });
  it("still lets you move a price alert", () => {
    expect(byId("alert-a1")?.onMove).toBeTypeOf("function");
  });
});
