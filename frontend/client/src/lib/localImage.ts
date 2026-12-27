// 在瀏覽器裡處理圖片：壓縮、縮小、轉檔、壓到指定大小。圖片不會離開使用者的裝置。
//
// 做法：用 <img> 解碼 → 畫到 <canvas> → canvas.toBlob() 輸出成 JPEG／WebP／PNG。
// - HEIC：Safari 的 <img> 打得開；其他瀏覽器改用 libheif-js 解碼（lib/heicDecoder.ts，v6.9.0 起）
// - PNG 減色：canvas 只能輸出無損 PNG，要減色時改用 upng-js（lib/pngQuantize.ts，v6.9.0 起）
// 規則跟後端 imageService.js 一致（品質範圍、縮小方式、透明補白），同一張圖走哪一邊結果都差不多。
//
// 瀏覽器處理不了時丟出 LocalImageError，由頁面問使用者要不要改成上傳處理。
// ⚠️ 不能在這裡偷偷改用伺服器：使用者以為照片沒有離開裝置，這是承諾。

import { HeicDecodeError, decodeHeic } from "@/lib/heicDecoder";
import { encodeQuantizedPng } from "@/lib/pngQuantize";

export type LocalImageFormat = "jpeg" | "webp" | "png";

export type LocalImageErrorCode =
  | "HEIC_UNSUPPORTED" // 是 HEIC，<img> 打不開、libheif-js 也解碼失敗（舊瀏覽器、記憶體不夠）
  | "HEIC_PIXEL_LIMIT" // HEIC 超過 3,000 萬像素，瀏覽器和後端都不處理
  | "DECODE_FAILED" // 檔案壞掉，或不是圖片；上傳也沒有用
  | "PIXEL_LIMIT" // 超過 5,000 萬像素，後端也不收
  | "TOO_LARGE" // 超過這台裝置的畫布上限
  | "FORMAT_UNSUPPORTED" // 瀏覽器不能輸出這個格式（例如 Safari 不能輸出 WebP）
  | "TARGET_UNREACHABLE" // 縮到最小還是超過目標大小（上傳處理也一樣，不用問）
  | "TIMEOUT"; // 解碼或輸出等太久沒有結果（多半是記憶體不夠，aws-v6.16.1）

export class LocalImageError extends Error {
  code: LocalImageErrorCode;

  constructor(code: LocalImageErrorCode) {
    super(code);
    this.name = "LocalImageError";
    this.code = code;
  }
}

export interface LocalImageOptions {
  format: LocalImageFormat;
  quality: number;
  // 0 代表不限制
  maxWidth: number;
  // 0 代表不指定；有值時輸出固定是 JPEG，quality 由程式決定
  targetSizeKB: number;
  // 只有 PNG 用：減到幾種顏色，0 代表無損（見 lib/qualityLevels.ts 的 getPngColors）
  pngColors: number;
  // 長邊最多幾個像素（直的、橫的都算），0 或不填代表不限制（aws-v6.16.1，JPG 轉 PDF 用）
  maxEdge?: number;
}

export interface LocalImageResult {
  blob: Blob;
  format: LocalImageFormat;
  width: number;
  height: number;
  // 程式自己決定品質時才有值（指定目標大小，或避免檔案變大時）
  qualityUsed: number | null;
  // 指定目標大小時，畫質是不是被「目標大小」限制住（品質低於最高值，或為了塞進目標而縮小）。
  // 給 lib/imagesToPdf.ts 的第二輪判斷：多給空間能不能讓這張變好（v6.11.2）
  limitedByTarget: boolean;
}

// 跟後端 imageService.js 相同的數字，改其中一邊時要一起改
const MAX_INPUT_PIXELS = 50_000_000;
const BYTES_PER_KB = 1000;
const TARGET_MAX_EDGE = 5000;
const TARGET_QUALITY_MIN = 50;
const TARGET_QUALITY_MAX = 90;
const TARGET_MAX_SHRINKS = 6;
const TARGET_MIN_EDGE = 200;

// 解碼、輸出最多等多久（aws-v6.16.1）。
// 2026/12/27 Robert 用 iPhone 16e 實測 JPG 轉 PDF：同一個分頁先做完 42 張、166MB 的 PDF，
// 再做 19 張時停在「處理中 1／19」超過 15 分鐘，關掉分頁重開就正常。
// iPhone 的 Safari 畫布記憶體很少、用過的畫布還會留一陣子，記憶體不夠時 toBlob 可能一直不回覆；
// 沒有時間限制的話畫面就一直轉、也不顯示錯誤。60 秒對一張照片已經很寬裕（電腦上不到 1 秒）
const STEP_TIMEOUT_MS = 60 * 1000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new LocalImageError("TIMEOUT")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

// 長邊不超過 maxEdge（等比例縮小，不放大）；0 代表不限制
function capEdge(size: Size, maxEdge: number | undefined): Size {
  if (!maxEdge || maxEdge <= 0) {
    return size;
  }
  return fitInside(size, maxEdge, maxEdge);
}

interface Size {
  width: number;
  height: number;
}

// 解碼後的圖片：<img>（瀏覽器自己解碼）或 <canvas>（libheif-js 解碼的 HEIC）
interface DecodedImage extends Size {
  source: CanvasImageSource;
  release: () => void;
}

// HEIC 檔案開頭的特徵碼，跟後端 imageService.js 的 HEIC_BRANDS 相同。
// 看內容而不看副檔名：有些 App 會把 HEIC 存成 .jpg
const HEIC_BRANDS = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"];

async function isHeic(file: Blob) {
  const header = await file.slice(4, 12).text();
  return header.startsWith("ftyp") && HEIC_BRANDS.includes(header.slice(4));
}

// <img> 打不開的 HEIC，改用 libheif-js 解碼成像素，再放到畫布上
async function decodeHeicToCanvas(file: Blob): Promise<DecodedImage> {
  let pixels: ImageData;
  try {
    pixels = await decodeHeic(file);
  } catch (err) {
    if (err instanceof HeicDecodeError && err.code === "TOO_MANY_PIXELS") {
      throw new LocalImageError("HEIC_PIXEL_LIMIT");
    }
    throw new LocalImageError("HEIC_UNSUPPORTED");
  }
  const { canvas, context } = createCanvas({ width: pixels.width, height: pixels.height });
  context.putImageData(pixels, 0, 0);
  return { source: canvas, width: canvas.width, height: canvas.height, release: () => releaseCanvas(canvas) };
}

// 瀏覽器會自動依 EXIF 轉正，naturalWidth／naturalHeight 也是轉正後的尺寸
async function decodeImage(file: Blob): Promise<DecodedImage> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  let decoded = true;
  try {
    await withTimeout(image.decode(), STEP_TIMEOUT_MS);
  } catch (err) {
    // 等太久不是「打不開」，不要再試 HEIC 解碼，直接回報
    if (err instanceof LocalImageError && err.code === "TIMEOUT") {
      throw err;
    }
    decoded = false;
  } finally {
    URL.revokeObjectURL(url);
  }
  if (!decoded) {
    if (await isHeic(file)) {
      return decodeHeicToCanvas(file);
    }
    throw new LocalImageError("DECODE_FAILED");
  }
  if (image.naturalWidth === 0 || image.naturalHeight === 0) {
    throw new LocalImageError("DECODE_FAILED");
  }
  return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => {} };
}

// 手機的 canvas 有面積上限。超過時不會報錯，只會畫出一張空白圖，
// 所以先在右下角畫一個點再讀回來，確認這塊畫布真的能用
//
// 為什麼是「大於 128」而不是「等於 255」：
// Safari 的私密瀏覽（進階指紋保護）讀回畫布時會加一點雜訊，255 可能變成 254，
// 用「等於」會把正常的圖誤判成太大（2026/12/21 實測）。畫布真的不能用時讀回來是 0，
// 雜訊只差幾個數字，所以用中間值 128 區分就夠了
const USABLE_ALPHA_THRESHOLD = 128;

function createCanvas({ width, height }: Size) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new LocalImageError("TOO_LARGE");
  }
  let usable = false;
  try {
    context.fillStyle = "#000000";
    context.fillRect(width - 1, height - 1, 1, 1);
    usable = context.getImageData(width - 1, height - 1, 1, 1).data[3] > USABLE_ALPHA_THRESHOLD;
    context.clearRect(width - 1, height - 1, 1, 1);
  } catch {
    usable = false;
  }
  if (!usable) {
    releaseCanvas(canvas);
    throw new LocalImageError("TOO_LARGE");
  }
  return { canvas, context };
}

// 手機記憶體有限，用完立刻縮成 0，不等瀏覽器自己回收
function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

// 把圖畫成指定大小。縮很多時每次最多縮一半：
// 一次縮太多，瀏覽器只會取樣少數像素，細節會出現鋸齒
function drawResized(source: CanvasImageSource, from: Size, to: Size, background: string | null): HTMLCanvasElement {
  let current = source;
  let currentSize = from;
  let previousCanvas: HTMLCanvasElement | null = null;

  while (currentSize.width > to.width * 2 && currentSize.height > to.height * 2) {
    const half = { width: Math.round(currentSize.width / 2), height: Math.round(currentSize.height / 2) };
    const step = createCanvas(half);
    step.context.imageSmoothingQuality = "high";
    step.context.drawImage(current, 0, 0, half.width, half.height);
    if (previousCanvas) {
      releaseCanvas(previousCanvas);
    }
    current = step.canvas;
    currentSize = half;
    previousCanvas = step.canvas;
  }

  const { canvas, context } = createCanvas(to);
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, to.width, to.height);
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(current, 0, 0, to.width, to.height);
  if (previousCanvas) {
    releaseCanvas(previousCanvas);
  }
  return canvas;
}

function encodeCanvas(canvas: HTMLCanvasElement, format: LocalImageFormat, quality: number): Promise<Blob> {
  const mimeType = `image/${format}`;
  const encoding = new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new LocalImageError("TOO_LARGE"));
          return;
        }
        // 不支援的格式，瀏覽器不會報錯，而是默默改成輸出 PNG
        if (blob.type !== mimeType) {
          reject(new LocalImageError("FORMAT_UNSUPPORTED"));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality / 100
    );
  });
  return withTimeout(encoding, STEP_TIMEOUT_MS);
}

// 只縮小、不放大
function fitInside(size: Size, maxWidth: number, maxHeight: number): Size {
  let ratio = 1;
  if (maxWidth > 0) {
    ratio = Math.min(ratio, maxWidth / size.width);
  }
  if (maxHeight > 0) {
    ratio = Math.min(ratio, maxHeight / size.height);
  }
  return {
    width: Math.max(1, Math.round(size.width * ratio)),
    height: Math.max(1, Math.round(size.height * ratio)),
  };
}

// 二分搜尋「不超過 limitBytes 的最高品質」，跟後端 findBestQuality 相同
async function findBestQuality(canvas: HTMLCanvasElement, limitBytes: number) {
  let low = TARGET_QUALITY_MIN;
  let high = TARGET_QUALITY_MAX;
  let best: { blob: Blob; quality: number } | null = null;
  let smallest = 0;
  while (low <= high) {
    const quality = Math.floor((low + high) / 2);
    const blob = await encodeCanvas(canvas, "jpeg", quality);
    if (blob.size <= limitBytes) {
      best = { blob, quality };
      low = quality + 1;
    } else {
      smallest = blob.size;
      high = quality - 1;
    }
  }
  return { best, smallest };
}

async function compressToTarget(image: DecodedImage, file: File, options: LocalImageOptions): Promise<LocalImageResult> {
  const targetBytes = options.targetSizeKB * BYTES_PER_KB;
  const original = { width: image.width, height: image.height };
  let widthLimit = TARGET_MAX_EDGE;
  if (options.maxWidth > 0 && options.maxWidth < TARGET_MAX_EDGE) {
    widthLimit = options.maxWidth;
  }
  let canvas = drawResized(image.source, original, capEdge(fitInside(original, widthLimit, TARGET_MAX_EDGE), options.maxEdge), "#ffffff");

  try {
    let best: { blob: Blob; quality: number } | null = null;
    // 原圖已經是 JPEG 而且比目標小：先試著不要超過原本的大小，免得越「壓」越大
    // （這時限制畫質的是原檔大小，不是目標，多給空間也不會變好）
    let limitedByOriginal = false;
    if (file.type === "image/jpeg" && file.size < targetBytes) {
      best = (await findBestQuality(canvas, file.size)).best;
      if (best) {
        limitedByOriginal = true;
      }
    }

    let shrinks = 0;
    while (!best) {
      const search = await findBestQuality(canvas, targetBytes);
      if (search.best) {
        best = search.best;
        break;
      }
      // 檔案大小大約跟面積成正比，所以邊長乘上「大小比例的平方根」，再乘 0.95 留一點餘裕
      const ratio = Math.sqrt(targetBytes / search.smallest) * 0.95;
      const from = { width: canvas.width, height: canvas.height };
      const to = { width: Math.round(from.width * ratio), height: Math.round(from.height * ratio) };
      if (shrinks >= TARGET_MAX_SHRINKS || Math.max(to.width, to.height) < TARGET_MIN_EDGE) {
        throw new LocalImageError("TARGET_UNREACHABLE");
      }
      const smaller = drawResized(canvas, from, to, "#ffffff");
      releaseCanvas(canvas);
      canvas = smaller;
      shrinks += 1;
    }

    const limitedByTarget = !limitedByOriginal && (shrinks > 0 || best.quality < TARGET_QUALITY_MAX);
    return { blob: best.blob, format: "jpeg", width: canvas.width, height: canvas.height, qualityUsed: best.quality, limitedByTarget };
  } finally {
    releaseCanvas(canvas);
  }
}

// Safari（包括 iPhone 上的所有瀏覽器）目前不能輸出 WebP
export function canEncodeWebp(): boolean {
  // SSG（aws-v6.14.0）：build 時在 Node 畫頁面，沒有 document。先當作支援；
  // 這個值只在使用者選了 WebP 時影響提示文字，瀏覽器載入後會重新檢查
  if (typeof document === "undefined") {
    return true;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  return canvas.toDataURL("image/webp").startsWith("data:image/webp");
}

// PNG：先用瀏覽器輸出無損版；要減色時再做一份減色版，取比較小的
// （顏色本來就很少的圖，無損版可能已經比減色版小）
async function encodePng(canvas: HTMLCanvasElement, colors: number): Promise<Blob> {
  const lossless = await encodeCanvas(canvas, "png", 100);
  if (colors <= 0) {
    return lossless;
  }
  const quantized = await encodeQuantizedPng(canvas, colors);
  if (quantized.size < lossless.size) {
    return quantized;
  }
  return lossless;
}

export async function processImageLocally(file: File, options: LocalImageOptions): Promise<LocalImageResult> {
  const image = await decodeImage(file);
  try {
    return await processDecoded(image, file, options);
  } finally {
    image.release();
  }
}

async function processDecoded(image: DecodedImage, file: File, options: LocalImageOptions): Promise<LocalImageResult> {
  const original = { width: image.width, height: image.height };
  if (original.width * original.height > MAX_INPUT_PIXELS) {
    throw new LocalImageError("PIXEL_LIMIT");
  }
  if (options.targetSizeKB > 0) {
    return compressToTarget(image, file, options);
  }

  // JPEG 沒有透明：透明的地方補白色，不補的話會變成黑色
  let background: string | null = null;
  if (options.format === "jpeg") {
    background = "#ffffff";
  }
  const canvas = drawResized(image.source, original, capEdge(fitInside(original, options.maxWidth, 0), options.maxEdge), background);
  try {
    if (options.format === "png") {
      const pngBlob = await encodePng(canvas, options.pngColors);
      return { blob: pngBlob, format: "png", width: canvas.width, height: canvas.height, qualityUsed: null, limitedByTarget: false };
    }
    const blob = await encodeCanvas(canvas, options.format, options.quality);
    // JPEG 重新壓縮有時反而變大（iPhone 實測 5.06 MB 變成 5.30 MB）。
    // 畫質不可能比原圖好，變大沒有意義，所以改找「不超過原檔大小」的品質
    if (options.format === "jpeg" && file.type === "image/jpeg" && blob.size > file.size) {
      const { best } = await findBestQuality(canvas, file.size);
      if (best) {
        return { blob: best.blob, format: "jpeg", width: canvas.width, height: canvas.height, qualityUsed: best.quality, limitedByTarget: false };
      }
    }
    return { blob, format: options.format, width: canvas.width, height: canvas.height, qualityUsed: null, limitedByTarget: false };
  } finally {
    releaseCanvas(canvas);
  }
}
