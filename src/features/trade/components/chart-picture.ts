/**
 * A picture of the chart with Jaguar's own drawings on it.
 *
 * Vela's screenshot (vela-engine `picture()`) has the candles, Vela's own
 * drawings and our overlay, but not our drawing layer: that is an SVG over
 * the chart (drawing-layer.tsx, marked `data-drawing-layer`). This paints a
 * copy of that SVG on top, so "Save chart image", "Add to my strategy" and
 * "Save to a plan step" show your zones, position boxes and measures too.
 *
 * The SVG is our own page's, never outside content. Its colours come from
 * CSS, so each element's computed paint is written onto the copy first. If
 * the browser refuses (any error), the chart picture is returned without it.
 * Browser only.
 */

/** The style properties a drawing needs to look the same outside the page. */
const PAINT = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-opacity",
  "stroke-width",
  "stroke-dasharray",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor",
  "dominant-baseline",
] as const;

function svgPicture(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const { width, height } = svg.getBoundingClientRect();
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  const from = [svg, ...svg.querySelectorAll("*")];
  const to = [copy, ...copy.querySelectorAll("*")];
  from.forEach((el, i) => {
    const style = getComputedStyle(el);
    const target = to[i] as SVGElement;
    for (const prop of PAINT) target.style.setProperty(prop, style.getPropertyValue(prop));
  });
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("drawing layer didn't render"));
    img.src = url;
  });
}

/** The chart picture with the drawing layer painted on top (or as it was, if that fails). */
export async function withDrawings(
  chart: HTMLCanvasElement,
  root: Element | null,
): Promise<HTMLCanvasElement> {
  const svg = root?.querySelector<SVGSVGElement>("svg[data-drawing-layer]");
  if (!svg) return chart;
  try {
    const layer = await svgPicture(svg);
    const out = document.createElement("canvas");
    out.width = chart.width;
    out.height = chart.height;
    const g = out.getContext("2d");
    if (!g) return chart;
    g.drawImage(chart, 0, 0);
    // The layer covers the chart area; the chart picture may be at a higher pixel density.
    g.drawImage(layer, 0, 0, out.width, out.height);
    out.toDataURL(); // throws here, not later, if the browser marked the picture unsafe
    return out;
  } catch (error) {
    console.warn("[chart] picture without your own drawings:", error);
    return chart;
  }
}
