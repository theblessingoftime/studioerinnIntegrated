// JPG 轉 PDF 的主流程（aws-v6.11.0）：多張圖片 → 一個 PDF，全部在使用者的裝置上完成。
//
// 1. 每張圖片走圖片頁同一套程式（lib/localImage.ts）轉成 JPEG：
//    - 直拍的手機照片會依 EXIF 轉正。PDF 閱讀器不看 EXIF，原始 JPG 直接放進 PDF 會變成躺著的
//    - HEIC、PNG、WebP 都變成 JPEG，透明的地方補白色
//    - 指定整份 PDF 的大小時，把目標平均分給每一頁，沿用「壓到指定大小」的程式
// 2. 把 JPEG 交給 Web Worker 組成 PDF（lib/pdfAssemble.ts）
// 3. 有指定大小但組出來還是超過（估的 PDF 額外空間不準時），每頁的額度再降一點重做，最多 3 次
//
// ⚠️ 這個工具「完全不上傳」：瀏覽器處理不了的圖片就回報失敗，不會像圖片頁一樣改成上傳處理。
import { LocalImageError, processImageLocally, type LocalImageErrorCode } from "@/lib/localImage";
import type { PdfLayoutOptions } from "@/lib/pdfLayout";
import type { PdfPageInput } from "@/lib/pdfAssemble";
import { runWorkerTask } from "@/lib/workerTask";

// 一次最多幾張：每張轉好的 JPEG 都要留在記憶體裡等著組成 PDF，手機記憶體有限
export const MAX_PDF_IMAGES = 50;

const BYTES_PER_KB = 1000;
// PDF 除了圖片以外的空間（檔頭、目錄、每一頁的描述）。先用估計值分配，組完再用實際大小修正
const PDF_BASE_BYTES = 2000;
const PDF_BYTES_PER_PAGE = 600;
// 每頁至少要有這麼多空間，再小的話文件上的字幾乎看不清楚，直接請使用者調高目標
const MIN_PAGE_BYTES = 15_000;
const MAX_ATTEMPTS = 3;
// 重做時多留一點餘裕，避免又剛好超過一點點
const RETRY_MARGIN = 0.97;

export type PdfBuildErrorCode =
  | "IMAGE_FAILED" // 某一張圖片在這台裝置處理不了（imageCode 是原因）
  | "TARGET_TOO_SMALL" // 目標大小平均到每一頁太小，還沒開始就知道做不到
  | "TARGET_UNREACHABLE" // 試過還是壓不到目標大小
  | "BUILD_FAILED"; // 組合 PDF 時出錯

export class PdfBuildError extends Error {
  code: PdfBuildErrorCode;
  // 出問題的是第幾張（從 0 開始）；跟某一張圖片無關時是 null
  imageIndex: number | null;
  imageCode: LocalImageErrorCode | null;

  constructor(code: PdfBuildErrorCode, imageIndex: number | null = null, imageCode: LocalImageErrorCode | null = null) {
    super(code);
    this.name = "PdfBuildError";
    this.code = code;
    this.imageIndex = imageIndex;
    this.imageCode = imageCode;
  }
}

export interface PdfBuildSettings extends PdfLayoutOptions {
  // JPEG 品質 1-100（lib/qualityLevels.ts）；有指定 targetSizeKB 時由程式決定
  quality: number;
  // 整份 PDF 的目標大小；0 代表不指定
  targetSizeKB: number;
}

export interface PdfBuildResult {
  blob: Blob;
  pageCount: number;
}

// 進度：done 張已經轉好（全部轉好後還要組合 PDF）
export type PdfProgress = (done: number, total: number) => void;

interface ConvertedPage {
  jpeg: Blob;
  width: number;
  height: number;
}

// 平均每頁可以用多少 bytes
function pageBudget(totalBytes: number, pageCount: number) {
  return Math.floor((totalBytes - PDF_BASE_BYTES - PDF_BYTES_PER_PAGE * pageCount) / pageCount);
}

async function convertImages(files: File[], settings: PdfBuildSettings, pageBytes: number, onProgress: PdfProgress) {
  const pages: ConvertedPage[] = [];
  for (let index = 0; index < files.length; index += 1) {
    onProgress(index, files.length);
    try {
      const result = await processImageLocally(files[index], {
        format: "jpeg",
        quality: settings.quality,
        maxWidth: 0,
        targetSizeKB: pageBytes / BYTES_PER_KB,
        pngColors: 0,
      });
      pages.push({ jpeg: result.blob, width: result.width, height: result.height });
    } catch (err) {
      let imageCode: LocalImageErrorCode | null = null;
      if (err instanceof LocalImageError) {
        imageCode = err.code;
      }
      if (imageCode === "TARGET_UNREACHABLE") {
        throw new PdfBuildError("TARGET_UNREACHABLE", index, imageCode);
      }
      throw new PdfBuildError("IMAGE_FAILED", index, imageCode);
    }
  }
  onProgress(files.length, files.length);
  return pages;
}

async function toPageInputs(pages: ConvertedPage[]): Promise<PdfPageInput[]> {
  const inputs: PdfPageInput[] = [];
  for (const page of pages) {
    inputs.push({ jpeg: await page.jpeg.arrayBuffer(), width: page.width, height: page.height });
  }
  return inputs;
}

// 先在 Worker 組合；開不了 Worker 時改在主執行緒做（pdf-lib 也是到這時才下載）。
// JPEG 用 Blob 保存，每次都重新讀成 ArrayBuffer：交給 Worker 的那份會被「轉移」走，不能再用
async function assemble(pages: ConvertedPage[], layout: PdfLayoutOptions): Promise<ArrayBuffer> {
  try {
    const inputs = await toPageInputs(pages);
    return await runWorkerTask<ArrayBuffer>(
      () => new Worker(new URL("../workers/pdf.worker.ts", import.meta.url), { type: "module" }),
      { pages: inputs, options: layout },
      inputs.map((input) => input.jpeg)
    );
  } catch (err) {
    console.warn("[imagesToPdf] worker failed, using main thread", err);
  }
  try {
    const { assemblePdf } = await import("@/lib/pdfAssemble");
    return await assemblePdf(await toPageInputs(pages), layout);
  } catch (err) {
    console.error("[imagesToPdf]", err);
    throw new PdfBuildError("BUILD_FAILED");
  }
}

export async function buildPdf(files: File[], settings: PdfBuildSettings, onProgress: PdfProgress): Promise<PdfBuildResult> {
  const layout: PdfLayoutOptions = { pageSize: settings.pageSize, margin: settings.margin };
  const targetBytes = settings.targetSizeKB * BYTES_PER_KB;

  // 沒有指定大小：每張照品質轉一次，組起來就好
  if (targetBytes <= 0) {
    const pages = await convertImages(files, settings, 0, onProgress);
    const pdf = await assemble(pages, layout);
    return { blob: new Blob([pdf], { type: "application/pdf" }), pageCount: pages.length };
  }

  let budget = pageBudget(targetBytes, files.length);
  if (budget < MIN_PAGE_BYTES) {
    throw new PdfBuildError("TARGET_TOO_SMALL");
  }
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const pages = await convertImages(files, settings, budget, onProgress);
    const pdf = await assemble(pages, layout);
    if (pdf.byteLength <= targetBytes) {
      return { blob: new Blob([pdf], { type: "application/pdf" }), pageCount: pages.length };
    }
    // 依超過的比例把每頁的額度降下來再做一次
    budget = Math.floor(budget * (targetBytes / pdf.byteLength) * RETRY_MARGIN);
    if (budget < MIN_PAGE_BYTES) {
      break;
    }
  }
  throw new PdfBuildError("TARGET_UNREACHABLE");
}
