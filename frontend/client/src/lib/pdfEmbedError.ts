// 「某一頁的圖片放不進 PDF」的錯誤（aws-v6.11.1）。
//
// 獨立成一個檔案、不 import pdf-lib：lib/imagesToPdf.ts 在主程式裡就要用 readEmbedFailure，
// 如果從 lib/pdfAssemble.ts 匯入，pdf-lib（約 400KB）會整包被打進主程式，每個頁面都要下載。
//
// 訊息裡帶頁碼，從 Worker 傳回來只剩字串時，也讀得出是第幾頁
const EMBED_FAILED = "PDF_EMBED_FAILED";

export class PdfEmbedError extends Error {
  pageIndex: number;

  constructor(pageIndex: number) {
    super(`${EMBED_FAILED}:${pageIndex}`);
    this.name = "PdfEmbedError";
    this.pageIndex = pageIndex;
  }
}

// 是「某一頁放不進去」的錯誤就回傳頁碼（從 0 開始），其他錯誤回傳 null
export function readEmbedFailure(err: unknown): number | null {
  if (err instanceof PdfEmbedError) {
    return err.pageIndex;
  }
  const match = new RegExp(`${EMBED_FAILED}:(\\d+)`).exec(String(err));
  if (!match) {
    return null;
  }
  return Number(match[1]);
}
