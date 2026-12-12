/**
 * How Jaguar talks to its chart: the calls the Trade page, the drawing layer,
 * the indicators and the journal make. vela-engine.ts answers them, so the rest
 * of the app never depends on the charting library itself.
 *
 * Times here are in seconds; positions are pixels from the chart's top left.
 */
export type Candle = { time: number; open: number; high: number; low: number; close: number };
export type LogicalRange = { from: number; to: number };

export type TimeScale = {
  /** In candle numbers: 0 is the oldest candle. */
  getVisibleLogicalRange: () => LogicalRange | null;
  setVisibleLogicalRange: (r: LogicalRange) => void;
  /** In seconds. */
  setVisibleRange: (r: LogicalRange) => void;
  fitContent: () => void;
  coordinateToLogical: (x: number) => number | null;
  logicalToCoordinate: (candle: number) => number | null;
  /** The candle under a spot, or null past the newest one. */
  coordinateToTime: (x: number) => number | null;
  /** Pixels from one candle to the next. */
  spacing: () => number;
  width: () => number;
  height: () => number;
  subscribeVisibleLogicalRangeChange: (f: () => void) => void;
  unsubscribeVisibleLogicalRangeChange: (f: () => void) => void;
};

export type LineLook = {
  price: number;
  title?: string;
  color?: string;
  lineWidth?: number;
  dashed?: boolean;
  /** Its tag on the price axis (on by default). */
  tag?: boolean;
};
export type PriceLine = {
  options: () => { price: number; title: string };
  applyOptions: (o: { price?: number; title?: string }) => void;
};

/** Drawn behind the candles, in device pixels. */
export type BackdropDraw = (g: CanvasRenderingContext2D, ratio: number) => void;

export type CandleSeries = {
  /** The candles on the chart (up to the replay's candle while one runs). */
  data: () => Candle[];
  setColors: (c: CandleLook) => void;
  priceToCoordinate: (price: number) => number | null;
  coordinateToPrice: (y: number) => number | null;
  createPriceLine: (o: LineLook) => PriceLine;
  removePriceLine: (l: PriceLine) => void;
  subscribeDataChanged: (f: () => void) => void;
  unsubscribeDataChanged: (f: () => void) => void;
  /** Returns a function that draws it again. */
  drawBehind: (draw: BackdropDraw) => () => void;
};
export type VolumeSeries = {
  data: () => { time: number; value: number }[];
  show: (on: boolean) => void;
};

export type CandleLook = {
  upColor: string;
  downColor: string;
  borderVisible: boolean;
  borderUpColor?: string;
  borderDownColor?: string;
  wickUpColor: string;
  wickDownColor: string;
};

/** The shapes prices can be drawn in. */
export type PriceLook =
  | { style: "candles" }
  | ({ style: "heikinashi" } & CandleLook)
  | { style: "bars"; upColor: string; downColor: string }
  | { style: "line"; color: string }
  | { style: "area"; lineColor: string; topColor: string; bottomColor: string };

export type StudyPoint = { time: number; value?: number; color?: string };
export type StudyLook = {
  kind: "line" | "step" | "circles" | "columns";
  color: string;
  width: number;
  dash: "solid" | "dashed" | "dotted";
  title: string;
  /** Guide lines (70 and 30 on the RSI). */
  levels: { price: number; title: string; color: string }[];
};
/** One line of an indicator on the chart. */
export type StudySeries = {
  setData: (points: StudyPoint[]) => void;
  remove: () => void;
};

export type Marker = {
  /** Seconds, the open time of its candle. */
  time: number;
  position: "aboveBar" | "belowBar";
  shape: "arrowUp" | "arrowDown" | "circle" | "square";
  color: string;
  text?: string;
  /**
   * An exact price (an exit, a fill): the mark sits right on it, at its candle,
   * instead of above or below the candle. `position` then only says which
   * side its label goes.
   */
  price?: number;
};

export type ChartApi = {
  timeScale: () => TimeScale;
  /** Width of the price axis. */
  axisWidth: () => number;
  /** Fit the prices on screen to the chart's height again. */
  autoScale: () => void;
  /** The lines that follow the mouse. */
  showCrosshair: (on: boolean) => void;
  setPriceLook: (look: PriceLook) => void;
  /** The current price's label and line on the price scale (off on the whiteboard). */
  showLastPrice: (on: boolean) => void;
  /** Logarithmic, percent or inverted price scale (Alt+L, Alt+P, Alt+I). */
  setPriceScale: (scale: { log: boolean; percent: boolean; invert: boolean }) => void;
  /** `pane` 0 is the price; 1, 2... are underneath. */
  addStudy: (look: StudyLook, pane: number) => StudySeries;
  subscribeCrosshairMove: (f: () => void) => void;
  unsubscribeCrosshairMove: (f: () => void) => void;
  subscribeClick: (f: () => void) => void;
  unsubscribeClick: (f: () => void) => void;
};
