// PDF 合併的實際工作（aws-v6.16.0），只在 Worker 裡執行（workers/pdfMerge.worker.ts）。
//
// ⚠️ 這個檔案會 import @cantoo/pdf-lib（約 250KB），主執行緒不要 import 它，
// 否則套件會被打進主程式。主執行緒用 lib/pdfMerge.ts，結果與錯誤代碼都用字串傳回來。
//
// 為什麼用 @cantoo/pdf-lib，不用 JPG 轉 PDF 的 pdf-lib 1.17.1（2026/12/27 評估，Robert 同意）：
// - pdf-lib 1.17.1 是 2021/11 的版本，之後沒有再發版
// - 它打不開任何加密的 PDF，連「不用密碼就能打開、只限制編輯」的也不行；硬開（ignoreEncryption）會輸出壞檔
// - @cantoo/pdf-lib 是有在維護的 fork（MIT），能解開只限制編輯的檔案，要密碼的會回「NEEDS PASSWORD」
//
// 加密檔的規則（Robert 2026/12/27 決定）：
// - 要密碼才能打開的：先不支援，請使用者用原本的軟體移除密碼
// - 只限制編輯的：照檔案的權限，允許「組合頁面」才合併，不允許就不合併並說明原因
import { PDFDocument, PDFName, PDFNumber } from "@cantoo/pdf-lib";

export type PdfInspectStatus = "ok" | "needs_password" | "no_assemble" | "damaged" | "empty";

export interface PdfInspectResult {
  status: PdfInspectStatus;
  pageCount: number;
}

// 權限設定（PDF 規格的 /P）：第 4 位元＝可以修改內容；第 11 位元＝可以組合頁面（插入、刪除、旋轉頁面）。
// 第 11 位元只在 R ≥ 3 的加密方式有意義；R = 2 時只看第 4 位元
export function allowsAssembly(permissions: number, revision: number) {
  const bits = permissions >>> 0;
  const canModify = (bits & (1 << 3)) !== 0;
  if (canModify) {
    return true;
  }
  if (revision >= 3) {
    return (bits & (1 << 10)) !== 0;
  }
  return false;
}

// 讀加密設定裡的 /P、/R。沒有加密回傳 null（aws-v6.21.0 起 PDF 壓縮也用，所以 export）
export function readEncryptPermissions(doc: PDFDocument): { permissions: number; revision: number } | null {
  const encryptRef = doc.context.trailerInfo.Encrypt;
  if (!encryptRef) {
    return null;
  }
  const encrypt = doc.context.lookup(encryptRef);
  if (!encrypt || !("get" in encrypt)) {
    return null;
  }
  const dict = encrypt as unknown as { get(name: PDFName): unknown };
  const p = dict.get(PDFName.of("P"));
  const r = dict.get(PDFName.of("R"));
  let permissions = 0;
  let revision = 2;
  if (p instanceof PDFNumber) {
    permissions = p.asNumber();
  }
  if (r instanceof PDFNumber) {
    revision = r.asNumber();
  }
  return { permissions, revision };
}

export function isPasswordError(err: unknown) {
  return String(err).indexOf("NEEDS PASSWORD") >= 0;
}

// 加入清單時先檢查：讀得懂嗎、要不要密碼、允不允許組合頁面、有幾頁
export async function inspectPdf(bytes: Uint8Array): Promise<PdfInspectResult> {
  let raw: PDFDocument;
  try {
    // 先不解密，只讀加密設定（壞檔、惡意結構會在這裡丟錯）
    raw = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch (err) {
    return { status: "damaged", pageCount: 0 };
  }
  const encryption = readEncryptPermissions(raw);
  let doc = raw;
  if (encryption !== null) {
    try {
      // 空密碼打得開 = 只限制編輯；打不開 = 要密碼
      doc = await PDFDocument.load(bytes, { password: "", updateMetadata: false });
    } catch (err) {
      if (isPasswordError(err)) {
        return { status: "needs_password", pageCount: 0 };
      }
      return { status: "damaged", pageCount: 0 };
    }
    if (!allowsAssembly(encryption.permissions, encryption.revision)) {
      return { status: "no_assemble", pageCount: doc.getPageCount() };
    }
  }
  let pageCount = 0;
  try {
    pageCount = doc.getPageCount();
  } catch (err) {
    return { status: "damaged", pageCount: 0 };
  }
  if (pageCount === 0) {
    return { status: "empty", pageCount: 0 };
  }
  return { status: "ok", pageCount };
}

// 依序把每個 PDF 的所有頁面複製到新的 PDF。只合併已經通過 inspectPdf 的檔案（主執行緒負責）。
// 頁面內容原封不動複製，不重新壓縮；表單欄位不能再填、書籤不會保留（copyPages 的限制，頁面上有寫）
export async function mergePdfs(files: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (let i = 0; i < files.length; i += 1) {
    let source: PDFDocument;
    try {
      source = await PDFDocument.load(files[i], { password: "", updateMetadata: false });
    } catch (err) {
      throw new Error(`MERGE_FILE_FAILED:${i}`);
    }
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }
  return merged.save();
}
