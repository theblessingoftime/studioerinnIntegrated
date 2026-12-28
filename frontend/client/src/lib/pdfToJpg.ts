// PDF 轉 JPG（aws-v6.18.0）：把 PDF 每一頁畫成一張 JPG，全部在使用者的裝置上處理，不上傳。
//
// 用 pdfjs-dist（Mozilla 的 PDF.js，Apache-2.0）的 legacy build：
// - 一般版直接呼叫 Map.getOrInsertComputed、Math.sumPrecise 這類很新的 JavaScript 功能，
//   舊版 iPhone 沒有這些功能就會直接壞掉；legacy 版自己補上，只多約 20KB（2026/12/28 評估）
// - 進到 PDF 轉 JPG 頁、選了檔案才載入（約 550KB），其他頁面不受影響
// - 讀 PDF 的工作在 PDF.js 自己的 Worker 裡做；畫到畫布、存成 JPG 在主執行緒
//
// 流程：
// 1. openPdf：看檔頭 → 交給 PDF.js 打開。要密碼時丟 NEEDS_PASSWORD，頁面顯示密碼框，
//    使用者輸入後再呼叫一次 openPdf（密碼只交給 PDF.js，不會離開這台裝置）
// 2. convertPdfPages：一頁一頁畫到畫布 → toBlob 存成 JPG
//
// Robert 2026/12/28 決定：解析度 150／300 dpi；一次最多 200 頁；PDF 最大 200MB（跟 PDF 合併一樣）；有開啟密碼的 PDF 給密碼框。
// aws-v6.19.0：可以指定頁碼（lib/pageRange.ts），超過 200 頁的 PDF 也轉得到後面的頁；一次還是最多 200 頁。
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import { looksLikePdf } from "./pdfMerge";

export const MAX_PDF_TO_JPG_BYTES = 200 * 1024 * 1024;
export const MAX_PDF_TO_JPG_PAGES = 200;

export type PdfToJpgDpi = 150 | 300;
export const PDF_TO_JPG_DPIS: readonly PdfToJpgDpi[] = [150, 300];

// 一張圖片最多幾個像素：iPhone 的 Safari 在 iOS 18 以前，畫布超過 4096 × 4096（16,777,216 像素）就畫不出來。
// A4 用 300 dpi 是 2480 × 3507（約 870 萬像素）不受影響；A3 以上的大頁面會自動降低解析度，讓整頁放得進來
export const MAX_PAGE_PIXELS = 4096 * 4096;

// 轉出來的 JPG 全部加起來最多多大。每一張都要先放在記憶體裡才能打包或分享，
// 300 dpi 的照片 PDF 每頁約 5MB（2026/12/28 實測 12 頁 60MB），200 頁就會超過手機的記憶體
export const MAX_OUTPUT_BYTES = 500 * 1024 * 1024;

const JPEG_QUALITY = 0.9;

// 打開 PDF 最多等 30 秒、每一頁最多等 60 秒（電腦上 143MB 的照片 PDF 一頁約 0.4 秒；手機慢很多，留足時間）。
// 超過時間多半是壞檔讓程式一直算，或 iPhone 畫布記憶體不夠讓 toBlob 不回覆（見 lib/localImage.ts）
const OPEN_TIMEOUT_MS = 30 * 1000;
const PAGE_TIMEOUT_MS = 60 * 1000;

export type PdfToJpgErrorCode =
  | "NOT_PDF"
  | "NEEDS_PASSWORD"
  | "WRONG_PASSWORD"
  | "DAMAGED"
  | "EMPTY"
  | "LOAD_FAILED"
  | "TIMEOUT"
  | "PAGE_FAILED"
  | "OUTPUT_TOO_LARGE"
  | "CANCELLED";

export class PdfToJpgError extends Error {
  code: PdfToJpgErrorCode;
  // 哪一頁出問題（從 1 開始）；不是某一頁的問題時是 null
  pageNumber: number | null;

  constructor(code: PdfToJpgErrorCode, pageNumber: number | null) {
    super(code);
    this.name = "PdfToJpgError";
    this.code = code;
    this.pageNumber = pageNumber;
  }
}

type PdfjsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let pdfjsPromise: Promise<PdfjsModule> | null = null;

// 第一次用到才下載 PDF.js；下載失敗（例如網路斷掉）時清掉，下次可以重試
function loadPdfjs(): Promise<PdfjsModule> {
  if (pdfjsPromise) {
    return pdfjsPromise;
  }
  pdfjsPromise = Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  pdfjsPromise.catch(() => {
    pdfjsPromise = null;
  });
  return pdfjsPromise;
}

// 字型、cmaps、WebAssembly 解碼器放在 /assets/pdfjs-<版本>/（vite.config.ts 的 pdfjsAssets 在 build 時複製）。
// - cmaps：沒有內嵌字型的中文 PDF 要靠它才排得出字（2026/12/28 實測：沒有它中文整段消失）
// - standard_fonts：沒有內嵌的 Helvetica 這類基本字型
// - wasm、iccs：JPEG 2000、JBIG2 圖片解碼與 CMYK 色彩轉換；沒有 WebAssembly 時 PDF.js 會改用同資料夾裡的備援 JS
// 網址帶版本號，放在 /assets/ 底下可以快取一年（backend/utils/cacheControl.js），升級 PDF.js 時網址會跟著變
function assetUrl(pdfjs: PdfjsModule, folder: string) {
  return `/assets/pdfjs-${pdfjs.version}/${folder}/`;
}

function withTimeout<T>(promise: Promise<T>, ms: number, onTimeout: () => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      onTimeout();
      reject(new PdfToJpgError("TIMEOUT", null));
    }, ms);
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

// PDF.js 的錯誤用 name 分辨（PasswordException、InvalidPDFException…），
// 密碼錯誤的種類在 code：1 = 需要密碼、2 = 密碼錯誤（PasswordResponses）
function toOpenError(pdfjs: PdfjsModule, err: unknown): PdfToJpgError {
  if (err instanceof PdfToJpgError) {
    return err;
  }
  if (err instanceof pdfjs.PasswordException) {
    if (err.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD) {
      return new PdfToJpgError("WRONG_PASSWORD", null);
    }
    return new PdfToJpgError("NEEDS_PASSWORD", null);
  }
  return new PdfToJpgError("DAMAGED", null);
}

export interface OpenedPdf {
  pageCount: number;
  doc: PDFDocumentProxy;
  task: PDFDocumentLoadingTask;
}

// password：使用者在密碼框輸入的字；還沒問過時傳空字串
export async function openPdf(file: File, password: string): Promise<OpenedPdf> {
  if (!(await looksLikePdf(file))) {
    throw new PdfToJpgError("NOT_PDF", null);
  }
  let pdfjs: PdfjsModule;
  try {
    pdfjs = await loadPdfjs();
  } catch (err) {
    console.error("[pdfToJpg] load", err);
    throw new PdfToJpgError("LOAD_FAILED", null);
  }
  // 每次都重新讀檔：PDF.js 會把資料交給它的 Worker，交過去之後這邊的資料就不能再用
  const data = new Uint8Array(await file.arrayBuffer());
  const options: Parameters<PdfjsModule["getDocument"]>[0] = {
    data,
    cMapUrl: assetUrl(pdfjs, "cmaps"),
    cMapPacked: true,
    standardFontDataUrl: assetUrl(pdfjs, "standard_fonts"),
    wasmUrl: assetUrl(pdfjs, "wasm"),
    iccUrl: assetUrl(pdfjs, "iccs"),
    // XFA 表單是另一種格式，要建立網頁元素才能顯示，我們只畫圖，不需要
    enableXfa: false,
  };
  if (password !== "") {
    options.password = password;
  }
  const task = pdfjs.getDocument(options);
  let doc: PDFDocumentProxy;
  try {
    doc = await withTimeout(task.promise, OPEN_TIMEOUT_MS, () => {
      task.destroy();
    });
  } catch (err) {
    task.destroy();
    throw toOpenError(pdfjs, err);
  }
  if (doc.numPages === 0) {
    task.destroy();
    throw new PdfToJpgError("EMPTY", null);
  }
  return { pageCount: doc.numPages, doc, task };
}

// 關掉 PDF，釋放 PDF.js Worker 占用的記憶體（換檔案、離開頁面時呼叫）
export function closePdf(opened: OpenedPdf) {
  opened.task.destroy().catch((err: unknown) => {
    console.error("[pdfToJpg] close", err);
  });
}

// 依解析度算出縮放比例：PDF 的單位是 1/72 英吋，150 dpi 就是放大 150/72 倍。
// 超過 MAX_PAGE_PIXELS 時等比例縮小（長寬一起縮，整頁內容都保留）
export function getRenderScale(widthPt: number, heightPt: number, dpi: PdfToJpgDpi): number {
  const scale = dpi / 72;
  const pixels = widthPt * scale * heightPt * scale;
  if (pixels <= MAX_PAGE_PIXELS) {
    return scale;
  }
  return scale * Math.sqrt(MAX_PAGE_PIXELS / pixels);
}

function encodeJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("toBlob returned null"));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      JPEG_QUALITY
    );
  });
}

// iPhone 的 Safari 用過的畫布不會馬上釋放記憶體，設成 0 × 0 才會（lib/localImage.ts 的 releaseCanvas 同樣做法）
function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

export interface JpgPage {
  pageNumber: number;
  blob: Blob;
  width: number;
  height: number;
}

// 沒有指定頁碼時要轉的頁：第 1 頁到第 min(總頁數, 200) 頁
export function getDefaultPages(pageCount: number): number[] {
  const pages: number[] = [];
  const last = Math.min(pageCount, MAX_PDF_TO_JPG_PAGES);
  for (let page = 1; page <= last; page += 1) {
    pages.push(page);
  }
  return pages;
}

export interface ConvertOptions {
  dpi: PdfToJpgDpi;
  // 要轉的頁碼（從 1 開始、由小到大，最多 MAX_PDF_TO_JPG_PAGES 頁；頁面先檢查過）
  pages: number[];
  // 每做完一頁呼叫一次（done 從 1 開始）
  onProgress: (done: number, total: number) => void;
  // 使用者按「停止」時回傳 true，做完目前這一頁就停
  isCancelled: () => boolean;
}

export async function convertPdfPages(opened: OpenedPdf, options: ConvertOptions): Promise<JpgPage[]> {
  // 畫面已經擋過，這裡再確認一次：頁數不能超過上限、每一頁都要在這份 PDF 裡
  const wanted = options.pages.slice(0, MAX_PDF_TO_JPG_PAGES).filter((page) => page >= 1 && page <= opened.pageCount);
  const total = wanted.length;
  const pages: JpgPage[] = [];
  let outputBytes = 0;
  const canvas = document.createElement("canvas");
  try {
    for (let index = 0; index < total; index += 1) {
      if (options.isCancelled()) {
        throw new PdfToJpgError("CANCELLED", null);
      }
      const pageNumber = wanted[index];
      const page = await renderPage(opened, pageNumber, options.dpi, canvas);
      outputBytes += page.blob.size;
      if (outputBytes > MAX_OUTPUT_BYTES) {
        throw new PdfToJpgError("OUTPUT_TOO_LARGE", pageNumber);
      }
      pages.push(page);
      options.onProgress(index + 1, total);
    }
  } finally {
    releaseCanvas(canvas);
  }
  return pages;
}

async function renderPage(opened: OpenedPdf, pageNumber: number, dpi: PdfToJpgDpi, canvas: HTMLCanvasElement): Promise<JpgPage> {
  try {
    const page = await withTimeout(opened.doc.getPage(pageNumber), PAGE_TIMEOUT_MS, () => {});
    // getViewport 已經套用頁面的旋轉設定（/Rotate），橫向、轉過的頁面方向都對
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: getRenderScale(size.width, size.height, dpi) });
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    // 背景預設是白色：PDF 透明的地方存成 JPG 也是白底
    const renderTask = page.render({ canvas, viewport });
    await withTimeout(renderTask.promise, PAGE_TIMEOUT_MS, () => {
      renderTask.cancel();
    });
    const blob = await withTimeout(encodeJpeg(canvas), PAGE_TIMEOUT_MS, () => {});
    page.cleanup();
    return { pageNumber, blob, width: canvas.width, height: canvas.height };
  } catch (err) {
    console.error(`[pdfToJpg] page ${pageNumber}`, err);
    if (err instanceof PdfToJpgError && err.code === "TIMEOUT") {
      throw new PdfToJpgError("TIMEOUT", pageNumber);
    }
    throw new PdfToJpgError("PAGE_FAILED", pageNumber);
  }
}

// 下載的檔名：原檔名-p001.jpg。頁碼補零到跟總頁數一樣的位數（最少 3 位），
// 檔案總管照名稱排序時才會照頁碼（1,000 頁以上的 PDF 是 p0201、p1000）
export function getBaseName(fileName: string) {
  const dot = fileName.lastIndexOf(".");
  if (dot > 0) {
    return fileName.substring(0, dot);
  }
  return fileName;
}

export function getPageFileName(fileName: string, pageNumber: number, pageCount: number) {
  const digits = Math.max(3, String(pageCount).length);
  return `${getBaseName(fileName)}-p${String(pageNumber).padStart(digits, "0")}.jpg`;
}

export function getZipFileName(fileName: string) {
  return `${getBaseName(fileName)}-jpg.zip`;
}
