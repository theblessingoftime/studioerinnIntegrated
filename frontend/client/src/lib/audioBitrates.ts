// 音質（kbps）選單，音樂轉檔頁與影片轉 MP3 頁共用。純資料，不 import React。
//
// 只放 MP3 的標準位元率：MP3 沒有 272 kbps 這種規格，
// 以前用滑桿選到中間的數字時，實際輸出會變成最接近的標準值，跟畫面顯示的不一樣。
// quality 是後端 API 的參數（1～100），後端 audioService 的 qualityToBitrate 會換算成左邊的 kbps；
// 在瀏覽器轉檔時（影片轉 MP3）直接用 kbps
import type { LocalizedText } from "@/lib/i18n";

export type BitrateOption = { kbps: number; quality: number; label: LocalizedText };

export const BITRATE_OPTIONS: BitrateOption[] = [
  { kbps: 320, quality: 100, label: { zh: "最高音質，適合車用音響、喇叭", en: "Highest quality, for car stereos and speakers" } },
  { kbps: 256, quality: 75, label: { zh: "高音質，適合平常聽音樂", en: "High quality, for everyday listening" } },
  { kbps: 192, quality: 50, label: { zh: "適合傳給朋友、有配樂的節目", en: "For sharing, or shows with music" } },
  { kbps: 128, quality: 25, label: { zh: "適合 Podcast、有聲書", en: "For podcasts and audiobooks" } },
  { kbps: 96, quality: 13, label: { zh: "檔案最小，適合純人聲", en: "Smallest file, for voice only" } },
];

// 選單的 value 是 quality；找不到時用 256 kbps
export function findBitrateOption(quality: number): BitrateOption {
  const found = BITRATE_OPTIONS.find((option) => option.quality === quality);
  if (found) {
    return found;
  }
  return BITRATE_OPTIONS[1];
}
