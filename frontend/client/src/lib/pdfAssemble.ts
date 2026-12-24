// JPG 轉 PDF：把已經轉好的 JPEG 一頁一頁放進 PDF（aws-v6.11.0）。
//
// 平常在 Web Worker 裡跑（workers/pdf.worker.ts），畫面不會卡住；
// 瀏覽器開不了 Worker 時，lib/imagesToPdf.ts 會改在主執行緒呼叫同一個函式。
//
// 用 pdf-lib（MIT）。只「寫」PDF、不讀使用者給的 PDF：
// 圖片都是我們自己用 canvas 重新輸出的 JPEG，所以不會碰到 pdf-lib 解析陌生 PDF 的那部分程式。
// embedJpg 直接把 JPEG 原封不動放進 PDF，不會再壓縮一次，檔案大小約等於所有 JPEG 加總。
import { PDFDocument } from "pdf-lib";
import { layoutPage, type PdfLayoutOptions } from "./pdfLayout";

export interface PdfPageInput {
  jpeg: ArrayBuffer;
  width: number;
  height: number;
}

export async function assemblePdf(pages: PdfPageInput[], options: PdfLayoutOptions): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  // pdf-lib 預設會寫入自己的名字與網址；改成網站名稱
  doc.setProducer("StudioErinn");
  doc.setCreator("StudioErinn (https://studioerinn.com)");

  for (const page of pages) {
    const image = await doc.embedJpg(page.jpeg);
    const layout = layoutPage(page.width, page.height, options);
    const pdfPage = doc.addPage([layout.pageWidth, layout.pageHeight]);
    pdfPage.drawImage(image, { x: layout.x, y: layout.y, width: layout.width, height: layout.height });
  }

  const bytes = await doc.save();
  // 只取這個 Uint8Array 實際用到的範圍，才能完整轉移（transfer）給主執行緒
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
