import { MAX_COVER_LENGTH } from "@/types/recipe";

// A File stays local. Keep its temporary URL only while the browser decodes it.
export async function loadPhoto(source: File | string) {
  const image = new Image();
  const url = typeof source === "string" ? source : URL.createObjectURL(source);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = reject;
      image.src = url;
    });
    return image;
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(url);
  }
}

export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
  zoom: number;
}

export function position(image: HTMLImageElement, crop: Crop, x: number, y: number): Crop {
  return {
    ...crop,
    x: Math.max(0, Math.min(image.naturalWidth - crop.width, x)),
    y: Math.max(0, Math.min(image.naturalHeight - crop.height, y)),
  };
}

// Keep the point in the middle of the frame stationary while zooming.
export function frame(image: HTMLImageElement, zoom = 1, previous?: Crop): Crop {
  const width = Math.min(image.naturalWidth, image.naturalHeight * 16 / 9) / zoom;
  const height = width * 9 / 16;
  const centerX = previous ? previous.x + previous.width / 2 : image.naturalWidth / 2;
  const centerY = previous ? previous.y + previous.height / 2 : image.naturalHeight / 2;
  return position(image, { x: 0, y: 0, width, height, zoom }, centerX - width / 2, centerY - height / 2);
}

export function drawCrop(canvas: HTMLCanvasElement, image: HTMLImageElement, crop: Crop) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image processing is unavailable in this browser.");
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
}

// Encode just the visible area. Browsers without WebP encoding return PNG instead.
export function encodeCrop(canvas: HTMLCanvasElement) {
  const output = document.createElement("canvas");
  const context = output.getContext("2d");
  if (!context) throw new Error("Image processing is unavailable in this browser.");
  let format = "image/webp";
  for (const width of [800, 640, 480, 320, 224]) {
    output.width = width;
    output.height = width * 9 / 16;
    context.imageSmoothingQuality = "high";
    context.drawImage(canvas, 0, 0, width, output.height);
    let data = output.toDataURL(format, width === 800 ? 0.86 : 0.78);
    if (format === "image/webp" && data.startsWith("data:image/png")) {
      const pixels = context.getImageData(0, 0, width, output.height).data;
      format = pixels.some((channel, index) => index % 4 === 3 && channel !== 255) ? "image/png" : "image/jpeg";
      if (format === "image/jpeg") data = output.toDataURL(format, 0.86);
    }
    if (data.startsWith("data:image/") && data.length <= MAX_COVER_LENGTH) return data;
  }
  throw new Error("This photo couldn’t be resized. Choose a different image.");
}
