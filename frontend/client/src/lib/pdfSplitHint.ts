// JPG 轉 PDF：填了「目標檔案大小」時，每頁平均分到的空間太少就提醒使用者拆成幾份（aws-v6.22.0）
//
// 為什麼是 170 KB：2027/1/1 用 50 張模擬手機拍的租約照片（12pt 正文、9pt 附註）實測壓到 5MB：
// 每頁約 215 KB（23 頁）跟原照片一樣清楚；約 165 KB（30 頁）小字開始變糊；約 123 KB（40 頁）要用力看；
// 約 98 KB（50 頁）筆畫多的字糊掉（決策紀錄 SE-LOG-171）。用「每頁大小」判斷而不是頁數，
// 這樣不管目標填 2MB 還是 5MB 都適用。只是提醒，不擋使用者產生 PDF。
//
// 純計算，不 import React，方便單獨測試。

export const READABLE_PAGE_BYTES = 170_000;

export type PdfSplitHint = {
  // 目前每頁平均分到的大小（KB，1 KB = 1000 bytes，無條件捨去）
  perPageKB: number;
  // 建議拆成幾份；0 代表目標本身小於 170 KB，拆開也沒用，只能調高目標
  parts: number;
  // 拆開後每份最多幾張
  perPart: number;
};

// targetSizeKB：lib/targetSize.ts 的 parseTargetSizeKB 算出來的值（0 = 沒填）
// 不需要提醒時回傳 null
export function getPdfSplitHint(targetSizeKB: number, pageCount: number): PdfSplitHint | null {
  if (targetSizeKB <= 0 || pageCount <= 0) {
    return null;
  }
  const targetBytes = targetSizeKB * 1000;
  const perPageBytes = targetBytes / pageCount;
  if (perPageBytes >= READABLE_PAGE_BYTES) {
    return null;
  }
  const perPageKB = Math.floor(perPageBytes / 1000);
  // 一份最多放幾張，每頁才不會低於 170 KB
  const maxPerPart = Math.floor(targetBytes / READABLE_PAGE_BYTES);
  if (maxPerPart < 1) {
    return { perPageKB, parts: 0, perPart: 0 };
  }
  const parts = Math.ceil(pageCount / maxPerPart);
  // 平均分配：35 張分 2 份是 18＋17，不是 29＋6
  const perPart = Math.ceil(pageCount / parts);
  return { perPageKB, parts, perPart };
}
