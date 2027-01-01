// 圖片與影片的「品質」選項：4 個等級，取代原本 1～100 的滑桿
//
// 為什麼改成 4 個等級：
// - 一般人看不懂「品質 73%」跟「品質 80%」差在哪，只想知道「畫質好一點」還是「檔案小一點」
// - 滑桿的數字對影片其實沒有意義：MP4 只會換算成 CRF 18～28，WebM 的換算又不一樣
//
// 後端 API 不變，仍然收 1～100 的 quality。每個等級在這裡換算成對應的 quality 值，
// 實際會變成什麼參數由後端決定（backend/services/videoService.js）。
// ⚠️ 改這裡的數字前，先看 backend/tests/qualityLevels.test.js 鎖住的對應。
//
// 純資料，不 import React（跟 scenarios.ts、seo.ts 一樣）。

import type { LocalizedText } from "@/lib/i18n";

export type QualityLevelKey = "high" | "standard" | "small" | "smallest";

export const DEFAULT_QUALITY_LEVEL: QualityLevelKey = "standard";

export const QUALITY_LEVEL_KEYS: QualityLevelKey[] = ["high", "standard", "small", "smallest"];

export const QUALITY_LEVEL_LABELS: Record<QualityLevelKey, LocalizedText> = {
  high: { zh: "高畫質", en: "High" },
  standard: { zh: "標準", en: "Standard" },
  small: { zh: "較小", en: "Smaller" },
  smallest: { zh: "最小", en: "Smallest" },
};

// ── 圖片 ──────────────────────────────────────────────────
// JPEG／WebP 的品質值直接用。80 是多數工具的預設；40 已經看得出壓縮痕跡，再低就不建議了
const IMAGE_QUALITY: Record<QualityLevelKey, number> = {
  high: 90,
  standard: 80,
  small: 60,
  smallest: 40,
};

export function getImageQuality(level: QualityLevelKey): number {
  return IMAGE_QUALITY[level];
}

// PNG 沒有「品質」，能調的是顏色數量（v6.9.0 起）：
// - 高畫質：無損，顏色完全不變（0 代表不減色）
// - 其他等級：減到 256／128／64 色。截圖、圖示、插畫通常看不出差別，檔案約小 70%
//   照片顏色太多，減色會出現色塊，所以畫面上仍建議照片選 JPEG
const PNG_COLORS: Record<QualityLevelKey, number> = {
  high: 0,
  standard: 256,
  small: 128,
  smallest: 64,
};

export function getPngColors(level: QualityLevelKey): number {
  return PNG_COLORS[level];
}

// PNG 的「高畫質」是無損，畫面上要寫清楚；JPEG、WebP 的高畫質仍有壓縮，不能寫無損
export const PNG_LEVEL_LABELS: Partial<Record<QualityLevelKey, LocalizedText>> = {
  high: { zh: "高畫質（無損）", en: "High (lossless)" },
};

// JPG 轉 PDF 的第一級是「原畫質」（v6.11.1）：JPG、PNG 原檔直接放進 PDF，不重新壓縮。
// 只有不能放原檔的（HEIC、WebP、少數鏡像方向的照片）才用 high 的品質重新轉成 JPEG（lib/imagesToPdf.ts）
export const PDF_LEVEL_LABELS: Partial<Record<QualityLevelKey, LocalizedText>> = {
  high: { zh: "原畫質", en: "Original" },
};

// ── 影片 ──────────────────────────────────────────────────
// 同一個等級，不同格式要送不同的 quality，才會得到差不多的畫質：
// - MP4／MOV（H.264）：後端 CRF = 28 − quality ÷ 10 → 19／23／26／28。23 是 ffmpeg 的預設值
// - WebM（VP9）：後端 CRF = 35 − quality ÷ 5 → 24／31／33／35。
//   Google 的 VP9 建議值是 1080p 用 31、720p 用 32（developers.google.com/media/vp9/settings/vod）
// - AVI／WMV：沒有 CRF，後端用 quality 換算每個像素的位元數（0.03～0.12），所以用跟 MP4 一樣的值
// gif 不用 quality（後端轉 GIF 時不看這個欄位），沿用 H.264 的數字，只是讓型別一致
type VideoFormat = "mp4" | "webm" | "mov" | "avi" | "wmv" | "gif";

const H264_QUALITY: Record<QualityLevelKey, number> = {
  high: 90,
  standard: 50,
  small: 20,
  smallest: 1,
};

const VP9_QUALITY: Record<QualityLevelKey, number> = {
  high: 55,
  standard: 20,
  small: 10,
  smallest: 1,
};

export function getVideoQuality(format: VideoFormat, level: QualityLevelKey): number {
  if (format === "webm") {
    return VP9_QUALITY[level];
  }
  return H264_QUALITY[level];
}

// PDF 壓縮的三個壓縮程度（aws-v6.24.0 從 PdfCompress.tsx 搬過來，頁面和情境卡共用）。
// 放在這裡而不是 lib/pdfCompress.ts：情境卡元件每個工具頁都會載入，不要把 PDF 壓縮的程式一起帶進去
export const PDF_COMPRESS_LEVEL_LABELS: Record<"high" | "standard" | "small", LocalizedText> = {
  high: { zh: "高畫質", en: "High quality" },
  standard: { zh: "標準（建議）", en: "Standard (recommended)" },
  small: { zh: "最小", en: "Smallest" },
};
