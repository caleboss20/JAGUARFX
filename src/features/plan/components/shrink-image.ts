/**
 * Shared by the plan's pictures (examples and step pictures, from a file or
 * straight from the chart). Browser only.
 */

/** Widest a saved plan picture gets, and its JPEG quality (~100 KB a picture). */
const MAX_WIDTH = 900;
const QUALITY = 0.72;

/** A canvas (a chart picture) as a small JPEG data URL. */
export function shrinkCanvas(source: HTMLCanvasElement | HTMLImageElement): string {
  const { width, height } = source;
  const scale = Math.min(1, MAX_WIDTH / width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", QUALITY);
}

/** Resize a picture file to at most 900px wide and re-encode as JPEG (~100 KB). */
export function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(shrinkCanvas(img));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}
