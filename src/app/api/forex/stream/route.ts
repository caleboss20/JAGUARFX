/**
 * GET /api/forex/stream  (Server-Sent Events)
 *
 * Live forex prices for the browser. Our server keeps ONE connection to
 * OANDA's price stream (src/features/market/oanda.ts, secret token) and
 * forwards each price as a small event:
 *
 *   event: open   data: {"EUR_USD":1.1598,...}           today's opening prices (for % change)
 *   (default)     data: {"s":"EUR_USD","b":1.16012,"a":1.16025,"t":1764720000123}
 *
 * The browser listens with EventSource (src/features/market/live-store.ts),
 * which reconnects by itself if the connection drops, e.g. when the hosting
 * platform ends a long request (maxDuration below). If OANDA isn't set up yet
 * we send one "error" event with the reason and stop.
 */
import {
  FOREX_UNAVAILABLE,
  getDailyOpens,
  NOT_CONNECTED,
  oandaConfig,
  openPriceStream,
  parsePriceLine,
} from "@/features/market/oanda";
import { FOREX_SYMBOLS } from "@/features/market/symbols";

/** Keep each stream open up to 5 minutes; EventSource then reconnects. */
export const maxDuration = 300;

const INSTRUMENTS = FOREX_SYMBOLS.map((s) => s.symbol);

export async function GET(request: Request) {
  const encoder = new TextEncoder();
  const send = (data: unknown, event?: string) =>
    encoder.encode(`${event ? `event: ${event}\n` : ""}data: ${JSON.stringify(data)}\n\n`);

  if (!oandaConfig()) {
    console.error(`[forex] ${NOT_CONNECTED}`);
    // `retry` slows EventSource's reconnects right down: nothing to retry for.
    return new Response(
      `retry: 600000\nevent: problem\ndata: ${JSON.stringify(FOREX_UNAVAILABLE)}\n\n`,
      {
        headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" },
      },
    );
  }

  const upstream = new AbortController();
  request.signal.addEventListener("abort", () => upstream.abort());

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode("retry: 3000\n\n"));
        controller.enqueue(send(await getDailyOpens(INSTRUMENTS), "open"));

        const body = await openPriceStream(INSTRUMENTS, upstream.signal);
        const reader = body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? ""; // keep a half-received line for the next chunk
          for (const line of lines) {
            const price = parsePriceLine(line);
            if (price) controller.enqueue(send(price));
          }
        }
      } catch (error) {
        if (!upstream.signal.aborted) console.error("[forex] price stream:", error);
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed by the browser leaving */
        }
      }
    },
    cancel() {
      upstream.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
    },
  });
}
