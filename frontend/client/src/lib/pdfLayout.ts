// JPG 轉 PDF：決定每一頁的紙張大小與圖片位置（aws-v6.11.0）。
//
// 只做計算、不碰瀏覽器 API，Web Worker（workers/pdf.worker.ts）和主執行緒都能用。
// PDF 的長度單位是 pt（點），1 pt = 1/72 英吋。

export type PdfPageSize = "a4" | "fit";
export type PdfMargin = "none" | "narrow";

export interface PdfLayoutOptions {
  pageSize: PdfPageSize;
  margin: PdfMargin;
}

export interface PageLayout {
  pageWidth: number;
  pageHeight: number;
  // 圖片的左下角位置與大小（PDF 的原點在左下角，不是左上角）
  x: number;
  y: number;
  width: number;
  height: number;
}

// A4 = 210 × 297 mm
const MM_TO_PT = 72 / 25.4;
const A4_SHORT = 210 * MM_TO_PT;
const A4_LONG = 297 * MM_TO_PT;
// 「窄」邊界 10 mm：一般印表機印得到，文件邊緣的字不會被切掉
const NARROW_MARGIN = 10 * MM_TO_PT;
// 「跟圖片一樣大」時，1 像素當成 0.75 pt（螢幕常用的 96 dpi），截圖在 PDF 閱讀器裡看起來跟原本差不多大
const PX_TO_PT = 0.75;
// PDF 規格的頁面上限是 200 英吋（14,400 pt），超過時有些閱讀器會打不開
const MAX_PAGE_PT = 14400;

function getMargin(margin: PdfMargin) {
  if (margin === "narrow") {
    return NARROW_MARGIN;
  }
  return 0;
}

// 把圖片等比例放進方框裡（可以放大，也可以縮小），並置中
function fitAndCenter(imageWidth: number, imageHeight: number, boxX: number, boxY: number, boxWidth: number, boxHeight: number) {
  const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    x: boxX + (boxWidth - width) / 2,
    y: boxY + (boxHeight - height) / 2,
    width,
    height,
  };
}

export function layoutPage(imageWidth: number, imageHeight: number, options: PdfLayoutOptions): PageLayout {
  const margin = getMargin(options.margin);

  if (options.pageSize === "fit") {
    let width = imageWidth * PX_TO_PT;
    let height = imageHeight * PX_TO_PT;
    const longest = Math.max(width, height) + margin * 2;
    if (longest > MAX_PAGE_PT) {
      const shrink = MAX_PAGE_PT / longest;
      width *= shrink;
      height *= shrink;
    }
    return {
      pageWidth: width + margin * 2,
      pageHeight: height + margin * 2,
      x: margin,
      y: margin,
      width,
      height,
    };
  }

  // A4：橫的圖用橫式，其他（直的、正方形）用直式，每一頁各自決定
  let pageWidth = A4_SHORT;
  let pageHeight = A4_LONG;
  if (imageWidth > imageHeight) {
    pageWidth = A4_LONG;
    pageHeight = A4_SHORT;
  }
  const placed = fitAndCenter(imageWidth, imageHeight, margin, margin, pageWidth - margin * 2, pageHeight - margin * 2);
  return { pageWidth, pageHeight, ...placed };
}
