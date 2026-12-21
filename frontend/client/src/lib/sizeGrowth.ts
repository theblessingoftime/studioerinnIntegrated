// 轉完的檔案比原檔大時，告訴使用者為什麼、可以怎麼做
//
// 為什麼需要：「壓縮」工具輸出變大，使用者會以為網站壞了。
// 常見原因只有兩種：
// 1. 選了壓縮效率比較差的格式（照片轉 PNG、影片轉 AVI／WMV）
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
  imagePng: {
    zh: "比原檔大：PNG 是無損格式，照片轉成 PNG 通常會變大。只是想縮小檔案，請改選 JPEG 或 WebP。",
    en: "Larger than the original: PNG is lossless, so photos usually get bigger. To shrink the file, choose JPEG or WebP.",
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
  return HINTS.videoAlreadySmall;
}
