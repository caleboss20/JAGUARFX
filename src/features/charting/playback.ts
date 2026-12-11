/**
 * Smooth playback of live trades.
 *
 * On some connections trades arrive in bursts: nothing for a few seconds, then
 * hundreds at once, so the candle sits still and then jumps. Each trade
 * carries the time it happened, so they are played out at that pace, a moment
 * behind: just as much as the bursts need, at most MAX_DELAY. A smooth
 * connection gets almost no delay.
 *
 * Works even when this device's clock is wrong: the smallest lag seen is taken
 * as clock difference plus normal network delay. Pure; tested in charting.test.ts.
 */
export const MAX_DELAY = 2500;
/** How far back the bursts are measured. */
const WINDOW_S = 20;

export class Playback {
  private queue: { price: number; at: number }[] = [];
  private lags: { sec: number; min: number; max: number }[] = [];
  private delay = 0;

  push(price: number, at: number, now = Date.now()) {
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(at)) return;
    const lag = now - at;
    const sec = Math.floor(now / 1000);
    const last = this.lags.at(-1);
    if (last?.sec === sec) {
      last.min = Math.min(last.min, lag);
      last.max = Math.max(last.max, lag);
    } else this.lags.push({ sec, min: lag, max: lag });
    while (this.lags.length && this.lags[0].sec < sec - WINDOW_S) this.lags.shift();
    const min = Math.min(...this.lags.map((l) => l.min));
    const max = Math.max(...this.lags.map((l) => l.max));
    this.delay = min + Math.min(max - min, MAX_DELAY);
    this.queue.push({ price, at });
  }

  /** The trades whose moment has come, oldest first. */
  due(now = Date.now()): { price: number; at: number }[] {
    const until = now - this.delay;
    let n = 0;
    while (n < this.queue.length && this.queue[n].at <= until) n++;
    return this.queue.splice(0, n);
  }

  get waiting() {
    return this.queue.length;
  }
}
