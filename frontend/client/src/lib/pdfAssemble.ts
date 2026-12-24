// JPG 轉 PDF：把圖片一頁一頁放進 PDF（aws-v6.11.0；v6.11.1 加上原畫質 PNG 與旋轉）。
//
// 平常在 Web Worker 裡跑（workers/pdf.worker.ts），畫面不會卡住；
// 瀏覽器開不了 Worker 時，lib/imagesToPdf.ts 會改在主執行緒呼叫同一個函式。
//
// 用 pdf-lib（MIT）。只「寫」PDF、不讀使用者給的 PDF。
// - JPEG：embedJpg 把檔案原封不動放進 PDF，不會再壓縮一次
// - PNG（v6.11.1「原畫質」）：embedPng 解開後用無損壓縮（Flate）放進 PDF，顏色、透明度都不變
// - 旋轉不重新壓縮圖片，只是告訴 PDF 閱讀器「畫的時候轉幾度」（lib/pdfLayout.ts 的 placeImage）
import { PDFDocument, degrees } from "pdf-lib";
import { layoutPage, placeImage, rotatedSize, type PdfLayoutOptions, type PdfRotation } from "./pdfLayout";
import { PdfEmbedError } from "./pdfEmbedError";

export interface PdfPageInput {
  kind: "jpeg" | "png";
  data: ArrayBuffer;
  // 檔案裡實際存的像素寬高（還沒旋轉）
  width: number;
  height: number;
  // 放進 PDF 時要順時針轉幾度
  rotation: PdfRotation;
}

export async function assemblePdf(pages: PdfPageInput[], options: PdfLayoutOptions): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  // pdf-lib 預設會寫入自己的名字與網址；改成網站名稱
  doc.setProducer("StudioErinn");
  doc.setCreator("StudioErinn (https://studioerinn.com)");

  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index];
    let image;
    try {
      if (page.kind === "png") {
        image = await doc.embedPng(page.data);
      } else {
        image = await doc.embedJpg(page.data);
      }
    } catch (err) {
      // 例如少見的 PNG、JPEG 編碼。lib/imagesToPdf.ts 收到後，會把這一頁改成重新轉 JPEG
      console.warn("[pdfAssemble] embed failed", index, err);
      throw new PdfEmbedError(index);
    }
    const shown = rotatedSize(page.width, page.height, page.rotation);
    const layout = layoutPage(shown.width, shown.height, options);
    const placement = placeImage(layout, page.rotation);
    const pdfPage = doc.addPage([layout.pageWidth, layout.pageHeight]);
    pdfPage.drawImage(image, {
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
      rotate: degrees(placement.rotate),
    });
  }

  const bytes = await doc.save();
  // 只取這個 Uint8Array 實際用到的範圍，才能完整轉移（transfer）給主執行緒
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
