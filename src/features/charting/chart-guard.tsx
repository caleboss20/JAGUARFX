"use client";
/**
 * Keeps a broken chart from taking the page with it. Trades, stops, the order
 * panel and the journal don't need the chart, so they carry on around it.
 */
import { Component, type ReactNode } from "react";

export class ChartGuard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[chart] stopped:", error);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div
        role="alert"
        className="bg-surface text-muted flex h-full min-h-40 flex-col items-center justify-center gap-3 p-4 text-center text-[12px]"
      >
        <p className="max-w-sm">
          The chart stopped working. Your trades, stops and journal are safe and still running.
        </p>
        <button
          type="button"
          onClick={() => this.setState({ broken: false })}
          className="bg-brand text-brand-foreground h-8 rounded-md px-4 font-semibold"
        >
          Open the chart again
        </button>
      </div>
    );
  }
}
