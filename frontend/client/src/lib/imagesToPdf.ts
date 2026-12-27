// JPG 轉 PDF 的主流程（aws-v6.11.0；v6.11.1 加上原畫質、旋轉）：多張圖片 → 一個 PDF，全部在使用者的裝置上完成。
//
// 1. 準備每一頁的圖片，有兩條路：
//    a. 「原畫質」（v6.11.1，沒有指定大小時才有）：JPG、PNG 的原始檔案直接放進 PDF，不重新壓縮。
//       直拍手機照片的 EXIF 方向改成「在 PDF 裡轉正」（lib/imageHeader.ts、lib/pdfLayout.ts），
//       所以不用為了轉正而重新壓縮。鏡像方向、HEIC、WebP、讀不懂檔頭的檔案改走 b
//    b. 重新轉成 JPEG：走圖片頁同一套程式（lib/localImage.ts）
//       - 直拍的手機照片會依 EXIF 轉正。PDF 閱讀器不看 EXIF，原始 JPG 直接放進 PDF 會變成躺著的
//       - HEIC、PNG、WebP 都變成 JPEG，透明的地方補白色
//       - 指定整份 PDF 的大小時，把目標平均分給每一頁，沿用「壓到指定大小」的程式
//    使用者按的旋轉鈕兩條路都一樣：只在 PDF 裡轉，不重新壓縮
// 2. 交給 Web Worker 組成 PDF（lib/pdfAssemble.ts）。原檔 pdf-lib 讀不懂時，那一頁改走 b 再組一次
// 3. 有指定大小時，第一輪把目標平均分給每一頁；第二輪（v6.11.2）把簡單頁面用不完的空間，
//    分給「被壓過頭」的頁面再做一次，照片的畫質會比較好（見 refineSqueezedPages）
// 4. 組出來還是超過（估的 PDF 額外空間不準時），每頁的額度再降一點重做，最多 3 次
//
// ⚠️ 這個工具「完全不上傳」：瀏覽器處理不了的圖片就回報失敗，不會像圖片頁一樣改成上傳處理。
import { LocalImageError, processImageLocally, type LocalImageErrorCode } from "@/lib/localImage";
import type { PdfLayoutOptions, PdfRotation } from "@/lib/pdfLayout";
import type { PdfPageInput } from "@/lib/pdfAssemble";
import { readEmbedFailure } from "@/lib/pdfEmbedError";
import { orientationToRotation, readImageHeader } from "@/lib/imageHeader";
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
// 原畫質的 PNG 最多幾個像素：pdf-lib 會把 PNG 整張解開（每個像素 4 bytes）再壓縮，
// 2,500 萬像素就要約 100MB 記憶體。超過的改成重新轉 JPEG，避免手機記憶體不夠讓分頁當掉
const ORIGINAL_PNG_MAX_PIXELS = 25_000_000;
// 重新轉成 JPEG 時，長邊最多幾個像素（aws-v6.16.1，Robert 2026/12/27 同意）：
// A4 長邊 297 mm 用 300 dpi 列印是 3508 像素，再高印出來也看不出差別，只會讓 PDF 變大、手機記憶體不夠。
// 2026/12/27 實測 iPhone 16e（2400 萬像素）19 張選「標準」，PDF 72.31 MB，平均每頁約 3.8 MB，跟原檔差不多大。
// 「原畫質」不套用：放原檔的不縮，HEIC、WebP 這類要轉檔的也維持原本的解析度
export const PDF_MAX_EDGE = 3508;
// PNG 原檔先讓瀏覽器解一次（browserCanDecode）最多等多久；等太久就改走重新轉檔
const DECODE_CHECK_TIMEOUT_MS = 30 * 1000;
// 重做時多留一點餘裕，避免又剛好超過一點點
const RETRY_MARGIN = 0.97;
// 第二輪的新額度要比第一輪的額度多這個比例以上才重做：差太少畫質幾乎一樣，卻要多花一倍時間
const MIN_EXTRA_RATIO = 0.1;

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
  // JPEG 品質 1-100（lib/qualityLevels.ts）；有指定 targetSizeKB 時由程式決定。
  // 原畫質時，只用在不能放原檔、要重新轉檔的那幾張
  quality: number;
  // 整份 PDF 的目標大小；0 代表不指定
  targetSizeKB: number;
  // 原畫質：JPG、PNG 盡量放原檔（見檔案開頭 1a）。有指定 targetSizeKB 時不會用到
  original: boolean;
}

export interface PdfBuildImage {
  file: File;
  // 使用者按旋轉鈕轉的角度（順時針）
  rotation: PdfRotation;
}

export interface PdfBuildResult {
  blob: Blob;
  pageCount: number;
}

// 進度：done 張已經轉好（全部轉好後還要組合 PDF）。
// phase 是 "refine" 時是第二輪，total 是要重做的頁數
export type PdfPhase = "convert" | "refine";
export type PdfProgress = (done: number, total: number, phase: PdfPhase) => void;

// 準備好、等著放進 PDF 的一頁。用 Blob 保存（原檔本身就是 Blob），要組 PDF 時才讀成 ArrayBuffer
interface PreparedPage {
  kind: "jpeg" | "png";
  data: Blob;
  width: number;
  height: number;
  rotation: PdfRotation;
  // true：放的是使用者的原檔（原畫質）
  fromOriginal: boolean;
  // true：畫質被這一頁的額度限制住（品質被壓低或圖片被縮小），第二輪多給空間會變好
  limitedByTarget: boolean;
}

function addRotation(first: number, second: number): PdfRotation {
  return ((first + second) % 360) as PdfRotation;
}

// 平均每頁可以用多少 bytes
function pageBudget(totalBytes: number, pageCount: number) {
  return Math.floor((totalBytes - PDF_BASE_BYTES - PDF_BYTES_PER_PAGE * pageCount) / pageCount);
}

// PNG 原檔放進 PDF 前，先讓瀏覽器解一次，確認檔案沒有壞。
// ⚠️ 原因：pdf-lib 遇到壓縮資料壞掉的 PNG 不會丟錯誤，而是一直算下去（實測卡住不會結束），
// 畫面會停在「組合 PDF 中」。瀏覽器解碼會很快失敗，失敗就改走重新轉檔，由那邊回報「打不開第 n 張」
async function browserCanDecode(file: File) {
  if (typeof createImageBitmap !== "function") {
    return false;
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), DECODE_CHECK_TIMEOUT_MS);
  });
  try {
    const bitmap = await Promise.race([createImageBitmap(file), timeout]);
    if (bitmap === null) {
      return false;
    }
    bitmap.close();
    return true;
  } catch {
    return false;
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}

// 原畫質：讀檔頭，能直接放原檔就回傳那一頁，不行就回傳 null（改成重新轉檔）
async function prepareOriginal(image: PdfBuildImage): Promise<PreparedPage | null> {
  const header = readImageHeader(new Uint8Array(await image.file.arrayBuffer()));
  if (!header) {
    return null;
  }
  if (header.kind === "png") {
    if (header.width * header.height > ORIGINAL_PNG_MAX_PIXELS) {
      return null;
    }
    if (!(await browserCanDecode(image.file))) {
      return null;
    }
  }
  const exifRotation = orientationToRotation(header.orientation);
  if (exifRotation === null) {
    return null;
  }
  return {
    kind: header.kind,
    data: image.file,
    width: header.width,
    height: header.height,
    rotation: addRotation(exifRotation, image.rotation),
    fromOriginal: true,
    limitedByTarget: false,
  };
}

async function reencode(image: PdfBuildImage, index: number, settings: PdfBuildSettings, pageBytes: number): Promise<PreparedPage> {
  try {
    // 原畫質（而且沒填目標大小，跟 prepareImage 的 useOriginal 同一個條件）才不限制解析度
    let maxEdge = PDF_MAX_EDGE;
    if (settings.original && pageBytes <= 0) {
      maxEdge = 0;
    }
    const result = await processImageLocally(image.file, {
      format: "jpeg",
      quality: settings.quality,
      maxWidth: 0,
      targetSizeKB: pageBytes / BYTES_PER_KB,
      pngColors: 0,
      maxEdge,
    });
    // 轉好的 JPEG 已經依 EXIF 轉正，只剩使用者自己轉的角度
    return {
      kind: "jpeg",
      data: result.blob,
      width: result.width,
      height: result.height,
      rotation: image.rotation,
      fromOriginal: false,
      limitedByTarget: result.limitedByTarget,
    };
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

async function prepareImages(images: PdfBuildImage[], settings: PdfBuildSettings, pageBytes: number, onProgress: PdfProgress) {
  const useOriginal = settings.original && pageBytes <= 0;
  const pages: PreparedPage[] = [];
  for (let index = 0; index < images.length; index += 1) {
    onProgress(index, images.length, "convert");
    let page: PreparedPage | null = null;
    if (useOriginal) {
      page = await prepareOriginal(images[index]);
    }
    if (!page) {
      page = await reencode(images[index], index, settings, pageBytes);
    }
    pages.push(page);
  }
  onProgress(images.length, images.length, "convert");
  return pages;
}

async function toPageInputs(pages: PreparedPage[]): Promise<PdfPageInput[]> {
  const inputs: PdfPageInput[] = [];
  for (const page of pages) {
    inputs.push({ kind: page.kind, data: await page.data.arrayBuffer(), width: page.width, height: page.height, rotation: page.rotation });
  }
  return inputs;
}

// 先在 Worker 組合；開不了 Worker 時改在主執行緒做（pdf-lib 也是到這時才下載）。
// 每次都重新讀成 ArrayBuffer：交給 Worker 的那份會被「轉移」走，不能再用。
// 「某一頁放不進去」的錯誤直接往外丟（換到主執行緒也一樣放不進去），由 buildPdf 改成重新轉檔
async function assemble(pages: PreparedPage[], layout: PdfLayoutOptions): Promise<ArrayBuffer> {
  try {
    const inputs = await toPageInputs(pages);
    return await runWorkerTask<ArrayBuffer>(
      () => new Worker(new URL("../workers/pdf.worker.ts", import.meta.url), { type: "module" }),
      { pages: inputs, options: layout },
      inputs.map((input) => input.data)
    );
  } catch (err) {
    if (readEmbedFailure(err) !== null) {
      throw err;
    }
    console.warn("[imagesToPdf] worker failed, using main thread", err);
  }
  try {
    const { assemblePdf } = await import("@/lib/pdfAssemble");
    return await assemblePdf(await toPageInputs(pages), layout);
  } catch (err) {
    if (readEmbedFailure(err) !== null) {
      throw err;
    }
    console.error("[imagesToPdf]", err);
    throw new PdfBuildError("BUILD_FAILED");
  }
}

// 第二輪：把第一輪用不完的空間，平均分給「被壓過頭」的頁面，只重做這些頁面（直接改 pages）。
// 例：2MB、8 頁，每頁先分到約 250KB；文件頁用最高品質只要 50KB，剩下的空間就分給照片頁。
// 只做一次：重做後的照片不一定會用滿新額度，但保證不超過；PDF 額外空間估得不準造成的超過，由 buildPdf 的重試處理
async function refineSqueezedPages(
  images: PdfBuildImage[],
  pages: PreparedPage[],
  settings: PdfBuildSettings,
  budget: number,
  targetBytes: number,
  onProgress: PdfProgress
) {
  let used = PDF_BASE_BYTES + PDF_BYTES_PER_PAGE * pages.length;
  const squeezed: number[] = [];
  pages.forEach((page, index) => {
    used += page.data.size;
    // 文件、截圖這種簡單的頁面，用最高品質也遠低於額度，多給空間不會變好，不重做
    if (page.limitedByTarget) {
      squeezed.push(index);
    }
  });
  if (squeezed.length === 0) {
    return;
  }
  const extra = Math.floor(((targetBytes - used) * RETRY_MARGIN) / squeezed.length);
  // 新額度＝這一頁第一輪用掉的大小＋分到的空間，所有頁加起來一定不超過目標。
  // 新額度沒有比第一輪的額度多出一成以上，結果幾乎一樣（例如每頁都是照片、都被縮小過），就不重做，省時間
  const redo = squeezed.filter((index) => pages[index].data.size + extra > budget * (1 + MIN_EXTRA_RATIO));
  for (let step = 0; step < redo.length; step += 1) {
    onProgress(step, redo.length, "refine");
    const index = redo[step];
    pages[index] = await reencode(images[index], index, settings, pages[index].data.size + extra);
  }
  onProgress(redo.length, redo.length, "refine");
}

// 原畫質時，原檔偶爾是 pdf-lib 讀不懂的編碼（例如少見的 PNG 格式）：那一頁改成重新轉 JPEG，再組一次。
// 已經是重新轉好的 JPEG 還放不進去，就真的是失敗。每一頁最多換一次，迴圈一定會結束
async function assembleWithFallback(images: PdfBuildImage[], pages: PreparedPage[], settings: PdfBuildSettings, layout: PdfLayoutOptions) {
  for (;;) {
    try {
      return await assemble(pages, layout);
    } catch (err) {
      const failed = readEmbedFailure(err);
      if (failed === null) {
        throw err;
      }
      if (failed >= pages.length || !pages[failed].fromOriginal) {
        throw new PdfBuildError("BUILD_FAILED");
      }
      pages[failed] = await reencode(images[failed], failed, settings, 0);
    }
  }
}

export async function buildPdf(images: PdfBuildImage[], settings: PdfBuildSettings, onProgress: PdfProgress): Promise<PdfBuildResult> {
  const layout: PdfLayoutOptions = { pageSize: settings.pageSize, margin: settings.margin };
  const targetBytes = settings.targetSizeKB * BYTES_PER_KB;

  // 沒有指定大小：每張照品質轉一次（或放原檔），組起來就好
  if (targetBytes <= 0) {
    const pages = await prepareImages(images, settings, 0, onProgress);
    const pdf = await assembleWithFallback(images, pages, settings, layout);
    return { blob: new Blob([pdf], { type: "application/pdf" }), pageCount: pages.length };
  }

  let budget = pageBudget(targetBytes, images.length);
  if (budget < MIN_PAGE_BYTES) {
    throw new PdfBuildError("TARGET_TOO_SMALL");
  }
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const pages = await prepareImages(images, settings, budget, onProgress);
    await refineSqueezedPages(images, pages, settings, budget, targetBytes, onProgress);
    const pdf = await assembleWithFallback(images, pages, settings, layout);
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
