/**
 * A mentor's screenshot or picture, made ready for a post. It is drawn again on a canvas, which
 * leaves behind everything hidden in the file (such as where a photo was taken), and shrunk
 * until it fits. The whole picture stays: a chart screenshot must not lose its edges.
 */
import { PICTURE_TYPES } from "@/features/auth/profile";

/** The database's limit, in bytes. */
const MOST_BYTES = 300_000;
const MOST_INPUT = 15 * 1024 * 1024;
/** Tried in order: longest side in pixels, and quality. Sharp first, for small price numbers. */
const SIZES = [
  [1800, 0.86],
  [1600, 0.78],
  [1400, 0.7],
  [1200, 0.62],
  [1000, 0.5],
  [800, 0.4],
] as const;

const encoded = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Gives back base64, or throws an Error whose message is for the person at the screen. */
export async function postPicture(file: File): Promise<string> {
  if (!PICTURE_TYPES.includes(file.type))
    throw new Error("Pick a picture (JPG, PNG, WebP or GIF).");
  if (file.size > MOST_INPUT) throw new Error("That picture is over 15 MB. Pick a smaller one.");
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("Couldn't open that picture. Try another one.");
  });
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  for (const [side, quality] of SIZES) {
    const scale = Math.min(1, side / Math.max(picture.width, picture.height));
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    // See-through parts would turn black in a JPEG.
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
    let made = await encoded(canvas, "image/webp", quality);
    // Some browsers can't write WebP and quietly give a PNG.
    if (made?.type !== "image/webp") made = await encoded(canvas, "image/jpeg", quality);
    if (made && made.size <= MOST_BYTES) {
      picture.close();
      return base64Of(made);
    }
  }
  picture.close();
  throw new Error("That picture can't be made small enough. Crop it and try again.");
}

async function base64Of(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text);
}
