// 轉完的檔案比原檔大時，告訴使用者為什麼、可以怎麼做
//
// 為什麼需要：「壓縮」工具輸出變大，使用者會以為網站壞了。
// 常見原因只有兩種：
// 1. 選了壓縮效率比較差的格式（照片轉 PNG、影片轉 AVI／WMV／GIF）
// 2. 原檔本來就壓得很小（例如手機或 App 已經壓過一次）
//
// 純資料與判斷，不 import React。

import type { LocalizedText } from "@/lib/i18n";

type GrowthInput = {
  tool: "image" | "video";
  format: string;
  originalSize: number;
  outputSize: number;
  // 有填目標檔案大小
  usedTargetSize: boolean;
};

const HINTS = {
  // v6.9.0 起 PNG 有減色等級：截圖、圖示改選「標準」就會變小；照片顏色太多，減色後通常還是比 JPEG 大
  imagePng: {
    zh: "比原檔大：PNG 的檔案通常比較大。截圖、圖示可以把品質改成「標準」或更低；照片請改選 JPEG 或 WebP。",
    en: "Larger than the original: PNG files are usually larger. For screenshots and icons, choose Standard or lower; for photos, choose JPEG or WebP.",
  },
  videoOldFormat: {
    zh: "比原檔大：AVI、WMV 的壓縮效率比 MP4 差，檔案通常會變大。只是想縮小檔案，請改選 MP4。",
    en: "Larger than the original: AVI and WMV compress less efficiently than MP4, so files usually get bigger. To shrink the file, choose MP4.",
  },
  targetSize: {
    zh: "比原檔大：原檔已經比目標大小還小，不用壓縮，直接使用原檔就可以。",
    en: "Larger than the original: the original is already under the target size, so you can use it as is.",
  },
  imageAlreadySmall: {
    zh: "比原檔大：原圖已經壓得很小了。可以把品質改成「較小」，或直接使用原檔。",
    en: "Larger than the original: the original is already well compressed. Try the Smaller quality, or use the original.",
  },
  // GIF 每一張都是完整的圖片，幾秒鐘就可能比整支 MP4 還大，這是格式本身的特性
  videoGif: {
    zh: "比原檔大：GIF 每一張都是完整的圖片，壓縮效率比影片差很多。想要小一點，可以縮短長度；需要聲音或比較長的片段，請改用 MP4。",
    en: "Larger than the original: every GIF frame is a full image, so GIFs compress far worse than video. Shorten the clip to make it smaller, or use MP4 for sound or longer clips.",
  },
  videoAlreadySmall: {
    zh: "比原檔大：原影片已經壓得很小了。可以把品質改成「較小」、降低解析度，或直接使用原檔。",
    en: "Larger than the original: the original is already well compressed. Try the Smaller quality or a lower resolution, or use the original.",
  },
};

// 沒有變大時回傳 null
export function getSizeGrowthHint(input: GrowthInput): LocalizedText | null {
  if (input.outputSize <= input.originalSize) {
    return null;
  }
  const format = input.format.toLowerCase();
  if (input.usedTargetSize) {
    return HINTS.targetSize;
  }
  if (input.tool === "image") {
    if (format === "png") {
      return HINTS.imagePng;
    }
    return HINTS.imageAlreadySmall;
  }
  if (format === "avi" || format === "wmv") {
    return HINTS.videoOldFormat;
  }
  if (format === "gif") {
    return HINTS.videoGif;
  }
  return HINTS.videoAlreadySmall;
}
