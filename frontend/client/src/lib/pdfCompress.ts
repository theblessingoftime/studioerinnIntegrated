// PDF 壓縮（aws-v6.21.0）：主執行緒這邊的流程。全部在使用者的裝置上處理，不上傳。
//
// 1. 選檔後先送到 Worker 檢查（inspectPdfForCompressFile）：讀得懂嗎、要不要密碼、允不允許修改、
//    有幾頁、有幾張可以壓的圖片、有沒有數位簽章
// 2. 按「壓縮」時送到 Worker 壓縮（compressPdfFile），每處理完一張圖片回報一次進度
//
// 不在主執行緒 import @cantoo/pdf-lib（見 lib/pdfCompressCore.ts 開頭），按下才載入 Worker 檔案。
// Robert 2026/12/29 決定（SE-LOG-166）：只重新壓縮圖片；高畫質／標準／最小三個選項；
// 有數位簽章時提醒後讓使用者決定；一次 1 個檔、最大 200MB（跟 PDF 轉 JPG 一樣）。
import type { PdfCompressInspectResult, PdfCompressInspectStatus, PdfCompressLevel, PdfCompressProgress } from "./pdfCompressCore";
import { looksLikePdf } from "./pdfMerge";
import { WorkerTimeoutError, runWorkerTask } from "./workerTask";

export type { PdfCompressLevel, PdfCompressProgress } from "./pdfCompressCore";

export const MAX_COMPRESS_BYTES = 200 * 1024 * 1024;
export const PDF_COMPRESS_LEVELS: readonly PdfCompressLevel[] = ["high", "standard", "small"];


// 檢查最多等 30 秒（跟 PDF 合併一樣）。壓縮是「多久沒有進度就放棄」：一張圖片最多等 2 分鐘
// （電腦上一張 1,200 萬像素照片不到 1 秒；手機慢很多，存檔那一步也算在最後一張之後）
const INSPECT_TIMEOUT_MS = 30 * 1000;
const COMPRESS_IDLE_TIMEOUT_MS = 120 * 1000;

export type PdfCompressFileStatus = PdfCompressInspectStatus | "not_pdf" | "timeout";

export interface PdfCompressInspection {
  status: PdfCompressFileStatus;
  pageCount: number;
  imageCount: number;
  hasSignature: boolean;
  // 壓不到的部分（文字、字型、跳過的圖片）約幾 bytes
  fixedBytes: number;
}

export type PdfCompressErrorCode = "TIMEOUT" | "UNSUPPORTED" | "FAILED";

export class PdfCompressError extends Error {
  code: PdfCompressErrorCode;

  constructor(code: PdfCompressErrorCode) {
    super(code);
    this.name = "PdfCompressError";
    this.code = code;
  }
}

export interface PdfCompressOutput {
  blob: Blob;
  imageCount: number;
  changedCount: number;
  // 有填目標大小時：有沒有壓到目標以內
  reachable: boolean;
}

function createCompressWorker() {
  return new Worker(new URL("../workers/pdfCompress.worker.ts", import.meta.url), { type: "module" });
}

export async function inspectPdfForCompressFile(file: File): Promise<PdfCompressInspection> {
  const empty = { pageCount: 0, imageCount: 0, hasSignature: false, fixedBytes: file.size };
  if (!(await looksLikePdf(file))) {
    return { status: "not_pdf", ...empty };
  }
  const buffer = await file.arrayBuffer();
  try {
    return await runWorkerTask<PdfCompressInspectResult>(createCompressWorker, { kind: "inspect", file: buffer }, [buffer], INSPECT_TIMEOUT_MS);
  } catch (err) {
    if (err instanceof WorkerTimeoutError) {
      return { status: "timeout", ...empty };
    }
    return { status: "damaged", ...empty };
  }
}

// targetBytes：壓到指定大小（aws-v6.24.0），level 是畫質上限；0 = 不指定
export async function compressPdfFile(
  file: File,
  level: PdfCompressLevel,
  targetBytes: number,
  onProgress: (progress: PdfCompressProgress) => void
): Promise<PdfCompressOutput> {
  const buffer = await file.arrayBuffer();
  try {
    const result = await runWorkerTask<{ buffer: ArrayBuffer; imageCount: number; changedCount: number; reachable: boolean }>(
      createCompressWorker,
      { kind: "compress", file: buffer, level, targetBytes },
      [buffer],
      COMPRESS_IDLE_TIMEOUT_MS,
      (progress) => onProgress(progress as PdfCompressProgress)
    );
    return {
      blob: new Blob([result.buffer], { type: "application/pdf" }),
      imageCount: result.imageCount,
      changedCount: result.changedCount,
      reachable: result.reachable,
    };
  } catch (err) {
    if (err instanceof WorkerTimeoutError) {
      throw new PdfCompressError("TIMEOUT");
    }
    if (String(err).indexOf("NO_OFFSCREEN_CANVAS") >= 0) {
      throw new PdfCompressError("UNSUPPORTED");
    }
    throw new PdfCompressError("FAILED");
  }
}
