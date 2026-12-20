// 把瀏覽器裡處理好的圖片存到使用者的裝置。
//
// 一般瀏覽器用 <a download> 就可以。但 App 內建的瀏覽器（在 Threads、Instagram、LINE 裡點連結）不行：
// 2026/12/20 用 iPhone 的 Threads 實測，按下載會直接跳到圖片本身，離開原本的頁面，檔案也沒有存下來；
// 系統的分享選單則可以，選「儲存影像」就會存到照片。

// 分享選單的結果。cancelled 是使用者自己關掉選單，不算失敗
export type ShareResult = "shared" | "cancelled" | "unavailable";

const IN_APP_NAMES = /Barcelona|Instagram|FBAN|FBAV|FB_IAB|\bLine\/|MicroMessenger|Twitter|TikTok|musical_ly|BytedanceWebview/i;

export function isInAppBrowser(userAgent: string = navigator.userAgent): boolean {
  if (IN_APP_NAMES.test(userAgent)) {
    return true;
  }
  // iPhone、iPad：正常的瀏覽器都會寫 Safari/，App 內建的通常沒有
  if (/iPhone|iPad|iPod/.test(userAgent)) {
    return !userAgent.includes("Safari/");
  }
  // Android：App 內建的 WebView 會標示「; wv)」
  return userAgent.includes("; wv)");
}

// 這個瀏覽器有沒有「分享檔案」的選單（Android 的 App 內建瀏覽器通常沒有）
export function canShareFiles(): boolean {
  if (!navigator.canShare) {
    return false;
  }
  return navigator.canShare({ files: [new File(["x"], "test.jpg", { type: "image/jpeg" })] });
}

// ⚠️ 要在使用者按下按鈕後馬上呼叫，中間等太久（例如先下載檔案），瀏覽器會拒絕打開分享選單
export async function shareImages(files: File[]): Promise<ShareResult> {
  if (!navigator.canShare || !navigator.canShare({ files })) {
    return "unavailable";
  }
  try {
    await navigator.share({ files });
    return "shared";
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return "cancelled";
    }
    console.error("[saveImage]", err);
    return "unavailable";
  }
}
