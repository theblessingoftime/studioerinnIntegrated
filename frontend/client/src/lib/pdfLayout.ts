// JPG 轉 PDF：決定每一頁的紙張大小與圖片位置（aws-v6.11.0；v6.11.1 加上旋轉）。
//
// 只做計算、不碰瀏覽器 API，Web Worker（workers/pdf.worker.ts）和主執行緒都能用。
// PDF 的長度單位是 pt（點），1 pt = 1/72 英吋。

export type PdfRotation = 0 | 90 | 180 | 270;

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

// 旋轉 90°、270° 時，圖片在頁面上的寬高會對調
export function rotatedSize(width: number, height: number, rotation: PdfRotation) {
  if (rotation === 90 || rotation === 270) {
    return { width: height, height: width };
  }
  return { width, height };
}

export interface ImagePlacement {
  // 交給 pdf-lib drawImage 的參數：x、y 是「旋轉前」圖片左下角要放的位置，
  // width、height 是圖片自己的寬高（還沒轉），rotate 是逆時針的角度（PDF 的正角度是逆時針）
  x: number;
  y: number;
  width: number;
  height: number;
  rotate: number;
}

// 把圖片「順時針」轉 rotation 度，剛好填滿 layout 算出來的方框（方框是轉完之後的樣子）。
//
// pdf-lib 以圖片左下角為中心旋轉，所以轉完圖片會跑到方框外面，要把起點移到別的角：
// - 順時針 90°：圖片往下長 → 起點放在方框「左上角」
// - 180°：圖片往左下長 → 起點放在方框「右上角」
// - 順時針 270°：圖片往左長 → 起點放在方框「右下角」
export function placeImage(layout: PageLayout, rotation: PdfRotation): ImagePlacement {
  if (rotation === 90) {
    return { x: layout.x, y: layout.y + layout.height, width: layout.height, height: layout.width, rotate: -90 };
  }
  if (rotation === 180) {
    return { x: layout.x + layout.width, y: layout.y + layout.height, width: layout.width, height: layout.height, rotate: 180 };
  }
  if (rotation === 270) {
    return { x: layout.x + layout.width, y: layout.y, width: layout.height, height: layout.width, rotate: 90 };
  }
  return { x: layout.x, y: layout.y, width: layout.width, height: layout.height, rotate: 0 };
}
