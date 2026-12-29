// Google Analytics 4（GA4）：統計有多少人使用網站、看了哪些頁面。
//
// 為什麼不直接貼 Google 給的 <script> 程式碼到 index.html：
// Google 的範例是 inline script，但後端的 CSP（backend/app.js）只允許「自己網站的 JS 檔」，
// script-src 沒有開 'unsafe-inline'（這是防 XSS 的關鍵），inline script 會被瀏覽器擋掉。
// 所以把同樣的步驟寫在這支檔案裡，跟網站的 JS 一起打包，就符合 CSP。
//
// SPA 換頁不用自己送 page_view：GA4 後台的「加強型評估 → 根據瀏覽器記錄事件判斷網頁變更」已開啟，
// wouter 換頁時會改瀏覽器記錄（history.pushState），GA4 會自動記一次網頁瀏覽。

import { MediaApiError } from "@/lib/mediaApi";

// 評估 ID 不是機密：它本來就會出現在每個使用者看得到的網頁程式裡
const MEASUREMENT_ID = "G-GV51KTY1Z2";

// 只有正式網址才送資料，本機開發（localhost）的瀏覽不會混進正式數據
const PRODUCTION_HOSTNAME = "studioerinn.com";

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

export function initAnalytics() {
  if (window.location.hostname !== PRODUCTION_HOSTNAME) {
    return;
  }
  // 已經初始化過就不要再載一次
  if (typeof window.gtag === "function") {
    return;
  }

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag.js 規定要放入「arguments 物件」本身，改成陣列的話 GA4 讀不到指令
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", MEASUREMENT_ID);

  // async：不擋住畫面顯示，gtag.js 下載完才開始送資料（在那之前的指令先排在 dataLayer 裡）
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.appendChild(script);
}

// 自訂事件：記錄「使用者做了什麼」，例如套用了哪個情境、轉成哪種格式。
//
// 目前用到的事件（名稱固定，改名會讓 GA4 的舊數據接不起來）：
// - scenario_apply：套用情境卡片的設定，參數 tool、scenario_id、source
//   source：card = 按卡片的「套用」；link = 從文章連結點進來（網址帶 ?scenario=，aws-v6.10.0 起）
// - download_click：按下下載按鈕，參數 tool、method（aws-v6.10.0 起）
//   method：single = 單檔「下載」；all = 「全部下載」；share = App 內建瀏覽器改用分享選單儲存圖片
//   記的是「按下按鈕」，不代表檔案真的存好了（瀏覽器下載成功與否網頁收不到）
// - convert_start：開始處理一個檔案，參數 tool、output_format
// - convert_success：一個檔案轉檔成功，參數 tool、output_format
// - convert_fail：一個檔案處理失敗，參數 tool、output_format、fail_reason
// - upload_needed：圖片在瀏覽器處理不了、詢問要不要上傳，參數 tool、fail_reason
//   開始 → 成功／失敗，兩者相比就知道有多少人完成。fail_reason 是程式的代碼（例如 http_413），不是錯誤訊息
// - JPG 轉 PDF（aws-v6.11.0 起，tool = pdf）：一份 PDF 算一次轉檔（不是每張圖片各一次），
//   output_format 固定是 pdf，另外多一個參數 page_count（頁數）
// - PDF 合併（aws-v6.16.0 起，tool = pdf_merge）：一次合併算一次轉檔，output_format 固定是 pdf，
//   另外有 page_count（合併後的頁數）、file_count（幾個檔案）
// - PDF 轉 JPG（aws-v6.18.0 起，tool = pdf_to_jpg）：一份 PDF 算一次轉檔（不是每頁各一次），
//   output_format 固定是 jpg，另外有 page_count（要轉的頁數）、dpi（150／300）；按「停止」不算失敗、不送 convert_fail。
//   PDF 的密碼只在瀏覽器裡用，不會放進任何事件
// - PDF 壓縮（aws-v6.21.0 起，tool = pdf_compress）：一份 PDF 算一次轉檔，output_format 固定是 pdf，
//   另外有 page_count（頁數）、level（high／standard／small）；convert_success 多一個 reduced（1 = 有變小、0 = 沒有變小）
//
// ⚠️ 參數只能放「選項」這類匿名資料，絕對不能放檔名、檔案內容或任何使用者輸入的文字：
// 隱私權政策承諾檔案不會傳給 Google。
// 本機開發時 initAnalytics 不會建立 gtag，這裡直接略過，不會報錯。
export function trackEvent(eventName: string, params: Record<string, string | number>) {
  if (window.location.hostname !== PRODUCTION_HOSTNAME) {
    return;
  }
  if (typeof window.gtag !== "function") {
    return;
  }
  window.gtag("event", eventName, params);
}

// 把轉檔 API 的錯誤變成固定的代碼：http_429（次數太多）、http_503（忙碌）、network（連不上）…
// 不直接送錯誤訊息：訊息會改字，統計就對不起來
export function getFailReason(err: unknown): string {
  if (!(err instanceof MediaApiError)) {
    return "unknown";
  }
  if (err.status === 0) {
    return "network";
  }
  return `http_${err.status}`;
}

export type DownloadMethod = "single" | "all" | "share";

export function trackDownloadClick(tool: "image" | "music" | "video" | "pdf" | "mp3" | "pdf_merge" | "pdf_to_jpg" | "pdf_compress", method: DownloadMethod) {
  trackEvent("download_click", { tool, method });
}
