// 從文章連到工具頁時，網址可以帶設定過去（aws-v6.10.0）：
// - /compress?scenario=heic-to-jpeg：套用這張情境卡片的設定
// - /compress?target=500KB：填入「目標檔案大小」
// - /video?scenario=iphone-mov：影片工具一樣可以套用情境卡片（aws-v6.13.0）
// - /video-to-mp3?format=m4a：選好輸出格式（aws-v6.13.0）
//
// 為什麼用網址參數：部落格文章只是資料（lib/blog.ts），沒辦法直接改工具頁的設定；
// 參數也會出現在 GA4 的網頁位置裡，看得出有多少人是從文章點進來的。
// SEO 不受影響：後端用 req.path、canonical 用 meta.path，都不看 ? 後面的參數。
//
// 參數是使用者也能自己改的文字，所以一律檢查：
// - scenario 只接受資料檔裡真的有的 id，找不到就忽略
// - target 跟手動輸入走同一個檢查（parseTargetSizeKB，20 KB～20 MB），不合格就忽略
// - format 只接受這個工具真的有的格式，其他一律忽略
import { parseTargetSizeKB, type TargetSizeUnit } from "@/lib/targetSize";

export type TargetSizeFromLink = {
  value: string;
  unit: TargetSizeUnit;
};

const TARGET_PATTERN = /^(\d+(?:\.\d+)?)(KB|MB)$/i;

// search 是 "?scenario=..." 這樣的字串（window.location.search 或 wouter 的 useSearch）
export function readScenarioId(search: string): string | null {
  const id = new URLSearchParams(search).get("scenario");
  if (!id) {
    return null;
  }
  return id;
}

export function readTargetSize(search: string): TargetSizeFromLink | null {
  const raw = new URLSearchParams(search).get("target");
  if (!raw) {
    return null;
  }
  const match = TARGET_PATTERN.exec(raw.trim());
  if (!match) {
    return null;
  }
  let unit: TargetSizeUnit = "KB";
  if (match[2].toUpperCase() === "MB") {
    unit = "MB";
  }
  const value = match[1];
  const sizeKB = parseTargetSizeKB(value, unit);
  // 0 是「沒填」、null 是超出範圍，兩種都不帶入
  if (!sizeKB) {
    return null;
  }
  return { value, unit };
}

// allowed 是這個工具能輸出的格式（例如 ["mp3", "m4a"]），不分大小寫
export function readOutputFormat<T extends string>(search: string, allowed: readonly T[]): T | null {
  const raw = new URLSearchParams(search).get("format");
  if (!raw) {
    return null;
  }
  const value = raw.trim().toLowerCase();
  const found = allowed.find((item) => item === value);
  if (!found) {
    return null;
  }
  return found;
}
