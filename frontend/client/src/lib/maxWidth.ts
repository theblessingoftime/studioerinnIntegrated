// 「最大寬度」輸入框的檢查，圖片頁和影片頁共用。
// 後端 parseOptionalPositiveInteger 只檢查是不是正整數；這裡多一個上限，擋掉多打幾個 0 的情況
import type { LocalizedText } from "@/lib/i18n";
import { isBlank, parsePlainNumber } from "@/lib/numberInput";

const MAX_WIDTH_LIMIT = 10000;

export const MAX_WIDTH_ERROR: LocalizedText = {
  zh: "寬度請輸入 1 到 10000 的整數，例如 1920",
  en: "Enter a whole number from 1 to 10000, such as 1920",
};

// 沒填回傳 0（代表不限制），填了但不在範圍內回傳 null
export function parseMaxWidth(value: string): number | null {
  if (isBlank(value)) {
    return 0;
  }
  const width = parsePlainNumber(value);
  if (width === null || !Number.isInteger(width) || width < 1 || width > MAX_WIDTH_LIMIT) {
    return null;
  }
  return width;
}
