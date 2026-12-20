// 「目標檔案大小」的換算與檢查。範圍跟後端 imageService 的 TARGET_SIZE_MIN_KB／MAX_KB 一致；
// 前端先提示是為了讓使用者早點知道，真正的檢查仍在後端。
//
// 1 MB 用 1000 KB 算：有的網站用 1,000,000 bytes 當 1MB，有的用 1,048,576，
// 用比較小的算，兩種網站都不會超過。
import type { LocalizedText } from "@/lib/i18n";
import { isBlank, parsePlainNumber } from "@/lib/numberInput";

export type TargetSizeUnit = "KB" | "MB";

const MIN_KB = 20;
const MAX_KB = 20000;

export const TARGET_SIZE_ERROR: LocalizedText = {
  zh: "請輸入 20 KB 到 20 MB 之間的數字",
  en: "Enter a size between 20 KB and 20 MB",
};

// 沒填回傳 0（代表不使用），填了但不在範圍內回傳 null
export function parseTargetSizeKB(value: string, unit: TargetSizeUnit): number | null {
  if (isBlank(value)) {
    return 0;
  }
  const size = parsePlainNumber(value);
  if (size === null) {
    return null;
  }
  let sizeKB = size;
  if (unit === "MB") {
    sizeKB = sizeKB * 1000;
  }
  // 無條件捨去：寧可小一點，也不要超過使用者指定的大小
  sizeKB = Math.floor(sizeKB);
  if (sizeKB < MIN_KB || sizeKB > MAX_KB) {
    return null;
  }
  return sizeKB;
}

// 5000 → "5 MB"、600 → "600 KB"
export function formatTargetSize(sizeKB: number): string {
  if (sizeKB >= 1000) {
    return `${sizeKB / 1000} MB`;
  }
  return `${sizeKB} KB`;
}

// 情境卡片套用時，把 KB 拆回輸入框的「數字＋單位」
export function splitTargetSize(sizeKB: number): { value: string; unit: TargetSizeUnit } {
  if (sizeKB === 0) {
    return { value: "", unit: "MB" };
  }
  if (sizeKB >= 1000) {
    return { value: String(sizeKB / 1000), unit: "MB" };
  }
  return { value: String(sizeKB), unit: "KB" };
}
