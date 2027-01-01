// 在背景執行緒檢查、壓縮 PDF（aws-v6.21.0），實際的工作在 lib/pdfCompressCore.ts。
// 這裡負責「把一張圖片縮小、存成 JPG」：用瀏覽器的 OffscreenCanvas（iPhone 是 iOS 16.4 起才有），
// 沒有的話回報 NO_OFFSCREEN_CANVAS，頁面請使用者更新瀏覽器。
import { compressPdf, inspectPdfForCompress, stripExif, type EncodeImage, type PdfCompressLevel } from "@/lib/pdfCompressCore";
import type { WorkerScope } from "@/lib/workerTask";

// targetBytes：壓到指定大小（aws-v6.24.0）；0 = 不指定
type PdfCompressRequest =
  | { kind: "inspect"; file: ArrayBuffer }
  | { kind: "compress"; file: ArrayBuffer; level: PdfCompressLevel; targetBytes: number };

const scope = self as unknown as WorkerScope<PdfCompressRequest>;

// 沒壓縮的像素（灰階 1 byte、RGB 3 bytes）轉成畫布要的 RGBA
function toRgba(pixels: Uint8Array, width: number, height: number, channels: 1 | 3): Uint8ClampedArray<ArrayBuffer> {
  const count = width * height;
  const rgba = new Uint8ClampedArray(new ArrayBuffer(count * 4));
  for (let i = 0; i < count; i += 1) {
    if (channels === 1) {
      const gray = pixels[i];
      rgba[i * 4] = gray;
      rgba[i * 4 + 1] = gray;
      rgba[i * 4 + 2] = gray;
    } else {
      rgba[i * 4] = pixels[i * 3];
      rgba[i * 4 + 1] = pixels[i * 3 + 1];
      rgba[i * 4 + 2] = pixels[i * 3 + 2];
    }
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

// 一次縮小太多倍，圖片會有鋸齒；每次最多縮一半，縮到目標大小
function drawScaled(source: CanvasImageSource, width: number, height: number, targetWidth: number, targetHeight: number): OffscreenCanvas {
  let current: CanvasImageSource = source;
  let currentWidth = width;
  let currentHeight = height;
  let canvas: OffscreenCanvas | null = null;
  do {
    let nextWidth = Math.max(targetWidth, Math.round(currentWidth / 2));
    let nextHeight = Math.max(targetHeight, Math.round(currentHeight / 2));
    if (nextWidth <= targetWidth * 1.01 || nextHeight <= targetHeight * 1.01) {
      nextWidth = targetWidth;
      nextHeight = targetHeight;
    }
    canvas = new OffscreenCanvas(nextWidth, nextHeight);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("NO_CANVAS_CONTEXT");
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(current, 0, 0, nextWidth, nextHeight);
    current = canvas;
    currentWidth = nextWidth;
    currentHeight = nextHeight;
  } while (currentWidth !== targetWidth || currentHeight !== targetHeight);
  if (canvas === null) {
    throw new Error("NO_CANVAS_CONTEXT");
  }
  return canvas;
}

const encodeImage: EncodeImage = async (input, setting) => {
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") {
    throw new Error("NO_OFFSCREEN_CANVAS");
  }
  let bitmap: ImageBitmap;
  if (input.kind === "jpeg") {
    // pdf-lib 給的資料都放在一般的 ArrayBuffer 裡（不是 SharedArrayBuffer），型別上要明講才能放進 Blob
    const jpeg = stripExif(input.bytes) as Uint8Array<ArrayBuffer>;
    bitmap = await createImageBitmap(new Blob([jpeg], { type: "image/jpeg" }));
  } else {
    const data = new ImageData(toRgba(input.pixels, input.width, input.height, input.channels), input.width, input.height);
    bitmap = await createImageBitmap(data);
  }
  try {
    const scale = Math.min(1, setting.maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = drawScaled(bitmap, bitmap.width, bitmap.height, width, height);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: setting.quality });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
  } finally {
    bitmap.close();
  }
};

scope.onmessage = async (event) => {
  const request = event.data;
  try {
    if (request.kind === "inspect") {
      const result = await inspectPdfForCompress(new Uint8Array(request.file));
      scope.postMessage({ result }, []);
      return;
    }
    const compressed = await compressPdf(
      new Uint8Array(request.file),
      request.level,
      encodeImage,
      (progress) => {
        scope.postMessage({ progress }, []);
      },
      request.targetBytes
    );
    // 跟 PDF 合併一樣：能直接轉交就不複製（手機記憶體）
    let buffer = compressed.bytes.buffer as ArrayBuffer;
    if (compressed.bytes.byteOffset !== 0 || compressed.bytes.byteLength !== compressed.bytes.buffer.byteLength) {
      buffer = compressed.bytes.slice().buffer as ArrayBuffer;
    }
    scope.postMessage(
      { result: { buffer, imageCount: compressed.imageCount, changedCount: compressed.changedCount, reachable: compressed.reachable } },
      [buffer]
    );
  } catch (err) {
    scope.postMessage({ error: String(err) }, []);
  }
};
