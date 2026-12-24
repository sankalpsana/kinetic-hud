import { GIFEncoder, applyPalette, quantize } from 'gifenc';

export const TARGET_GIF_WIDTH = 960;
export const TARGET_GIF_HEIGHT = 540;
export const FRAME_1_DELAY_MS = 900;
export const FRAME_2_DELAY_MS = 1000;

export interface ClientStitchedGifResult {
  gifFile: File;
  topBgMse: number;
  sizeKb: number;
}

async function loadImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  }

  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = 'async';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`Failed to decode image: ${file.name}`));
    img.src = url;
  });
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    cleanup: () => URL.revokeObjectURL(url),
  };
}

function drawResizedFrame(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number
): ImageData {
  canvas.width = width;
  canvas.height = height;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

/**
 * Computes mean squared error across the top 12% RGB pixels, matching
 * backend/services/visual_generator.py border alignment verification.
 */
function computeTopBackgroundMse(
  frame1: ImageData,
  frame2: ImageData,
  width: number,
  height: number
): number {
  const topRows = Math.max(1, Math.floor(height * 0.12));
  const pixelCount = topRows * width;
  const d1 = frame1.data;
  const d2 = frame2.data;
  let sumSq = 0;

  for (let i = 0; i < pixelCount * 4; i += 4) {
    const dr = d1[i] - d2[i];
    const dg = d1[i + 1] - d2[i + 1];
    const db = d1[i + 2] - d2[i + 2];
    sumSq += dr * dr + dg * dg + db * db;
  }

  return Math.round((sumSq / Math.max(1, pixelCount * 3)) * 100) / 100;
}

/**
 * Resizes two still frames to 960x540 in the browser, computes top-border MSE,
 * and encodes a looping GIF (900ms / 1000ms) with gifenc so uploads stay well
 * below Vercel's 4.5 MB request body limit.
 */
export async function stitchFramesToGifClient(
  frame1File: File,
  frame2File: File,
  width = TARGET_GIF_WIDTH,
  height = TARGET_GIF_HEIGHT
): Promise<ClientStitchedGifResult> {
  const [img1, img2] = await Promise.all([
    loadImageSource(frame1File),
    loadImageSource(frame2File),
  ]);

  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context.');
    }

    const frame1Data = drawResizedFrame(canvas, ctx, img1.source, width, height);
    const frame2Data = drawResizedFrame(canvas, ctx, img2.source, width, height);
    const topBgMse = computeTopBackgroundMse(frame1Data, frame2Data, width, height);

    const palette1 = quantize(frame1Data.data, 256);
    const indexed1 = applyPalette(frame1Data.data, palette1);

    const palette2 = quantize(frame2Data.data, 256);
    const indexed2 = applyPalette(frame2Data.data, palette2);

    const gif = GIFEncoder();
    gif.writeFrame(indexed1, width, height, {
      palette: palette1,
      delay: FRAME_1_DELAY_MS,
      repeat: 0,
    });
    gif.writeFrame(indexed2, width, height, {
      palette: palette2,
      delay: FRAME_2_DELAY_MS,
      repeat: 0,
    });
    gif.finish();

    const rawBytes = gif.bytes();
    const bufferCopy = new Uint8Array(rawBytes.byteLength);
    bufferCopy.set(rawBytes);

    const gifFile = new File([bufferCopy], 'demo.gif', { type: 'image/gif' });
    return {
      gifFile,
      topBgMse,
      sizeKb: Math.round((gifFile.size / 1024) * 10) / 10,
    };
  } finally {
    img1.cleanup();
    img2.cleanup();
  }
}
