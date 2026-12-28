// PDF 合併（aws-v6.16.0）：主執行緒這邊的流程。全部在使用者的裝置上處理，不上傳。
//
// 1. 加入清單時，每個檔案先送到 Worker 檢查（inspectPdfFile）：讀得懂嗎、要不要密碼、允不允許組合頁面、有幾頁
// 2. 按「合併」時，照清單順序把所有檔案送到 Worker 合併（mergePdfFiles）
//
// 不在主執行緒 import @cantoo/pdf-lib（見 lib/pdfMergeCore.ts 開頭），按下才載入 Worker 檔案。
// 上限（Robert 2026/12/27 決定）：一次最多 20 個檔、合計 200MB，照顧 iPhone 的記憶體
// （143MB 的 PDF 在電腦上合併就用了約 350MB 記憶體）。
import type { PdfInspectResult, PdfInspectStatus } from "./pdfMergeCore";
import { WorkerTimeoutError, runWorkerTask } from "./workerTask";

export const MAX_MERGE_FILES = 20;
export const MAX_MERGE_TOTAL_BYTES = 200 * 1024 * 1024;

// 檢查一個檔案最多等 30 秒、合併最多等 2 分鐘（電腦上 143MB 不到 1 秒；手機慢很多，留足時間）。
// 超過時間多半是壞檔讓程式一直算，關掉 Worker，不讓畫面一直轉
const INSPECT_TIMEOUT_MS = 30 * 1000;
const MERGE_TIMEOUT_MS = 120 * 1000;

export type PdfFileStatus = PdfInspectStatus | "not_pdf" | "timeout";

export type PdfMergeErrorCode = "TIMEOUT" | "FILE_FAILED" | "FAILED";

export class PdfMergeError extends Error {
  code: PdfMergeErrorCode;
  // 哪一個檔案出問題（從 0 開始）；不知道時是 null
  fileIndex: number | null;

  constructor(code: PdfMergeErrorCode, fileIndex: number | null) {
    super(code);
    this.name = "PdfMergeError";
    this.code = code;
    this.fileIndex = fileIndex;
  }
}

function createMergeWorker() {
  return new Worker(new URL("../workers/pdfMerge.worker.ts", import.meta.url), { type: "module" });
}

// PDF 檔頭是「%PDF-」，規格允許前面有一點其他資料，所以看前 1024 bytes 有沒有出現。
// 不看副檔名：.pdf 的圖片、Word 檔改名都會在這裡擋下。
// aws-v6.18.0 起 PDF 轉 JPG（lib/pdfToJpg.ts）也用這個檢查，所以 export
export async function looksLikePdf(file: File) {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const marker = [0x25, 0x50, 0x44, 0x46, 0x2d];
  for (let i = 0; i + marker.length <= head.length; i += 1) {
    let matched = true;
    for (let j = 0; j < marker.length; j += 1) {
      if (head[i + j] !== marker[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return true;
    }
  }
  return false;
}

export async function inspectPdfFile(file: File): Promise<{ status: PdfFileStatus; pageCount: number }> {
  if (!(await looksLikePdf(file))) {
    return { status: "not_pdf", pageCount: 0 };
  }
  const buffer = await file.arrayBuffer();
  try {
    const result = await runWorkerTask<PdfInspectResult>(createMergeWorker, { kind: "inspect", file: buffer }, [buffer], INSPECT_TIMEOUT_MS);
    return { status: result.status, pageCount: result.pageCount };
  } catch (err) {
    if (err instanceof WorkerTimeoutError) {
      return { status: "timeout", pageCount: 0 };
    }
    return { status: "damaged", pageCount: 0 };
  }
}

// 讀出 Worker 回報的「第幾個檔案失敗」（MERGE_FILE_FAILED:2）
function readFailedFileIndex(message: string): number | null {
  const match = /MERGE_FILE_FAILED:(\d+)/.exec(message);
  if (!match) {
    return null;
  }
  return Number(match[1]);
}

export async function mergePdfFiles(files: File[]): Promise<Blob> {
  const buffers = await Promise.all(files.map((file) => file.arrayBuffer()));
  try {
    const merged = await runWorkerTask<ArrayBuffer>(createMergeWorker, { kind: "merge", files: buffers }, buffers, MERGE_TIMEOUT_MS);
    return new Blob([merged], { type: "application/pdf" });
  } catch (err) {
    if (err instanceof WorkerTimeoutError) {
      throw new PdfMergeError("TIMEOUT", null);
    }
    const fileIndex = readFailedFileIndex(String(err));
    if (fileIndex !== null) {
      throw new PdfMergeError("FILE_FAILED", fileIndex);
    }
    throw new PdfMergeError("FAILED", null);
  }
}
