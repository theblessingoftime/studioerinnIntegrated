// 把瀏覽器裡處理好的圖片存到使用者的裝置。
//
// 一般瀏覽器用 <a download> 就可以。但 App 內建的瀏覽器（在 Threads、Instagram、LINE 裡點連結）不行：
// 2026/12/20 用 iPhone 的 Threads 實測，按下載會直接跳到圖片本身，離開原本的頁面，檔案也沒有存下來；
// 系統的分享選單則可以，選「儲存影像」就會存到照片。

// 分享選單的結果。cancelled 是使用者自己關掉選單，不算失敗
export type ShareResult = "shared" | "cancelled" | "unavailable";

// iPhone 的分享選單打不開太大的檔案：按下載完全沒有反應，
// 程式也分不出是失敗還是使用者自己取消（Safari 兩種都回 AbortError）。
// 2026/12/26 用 iPhone Safari 實測影片轉 MP3：224 KB、47.04 MB（iPhone 顯示 49.3 MB）可以，187.28 MB 不行。
// 超過這個大小就不打開分享選單，改用一般下載（<a download>）。1 MB = 1024 × 1024 bytes，跟網站顯示的大小一致
export const SHARE_SHEET_MAX_BYTES = 50 * 1024 * 1024;

export function fitsShareSheet(size: number): boolean {
  return size <= SHARE_SHEET_MAX_BYTES;
}

// 下載後多久才釋放 Blob 的網址：iOS 的 Safari 在下載開始前就釋放的話，會變成「WebKitBlobResource 錯誤 1」
// （WebKit bug 211234），所以等一分鐘，讓使用者有時間按「下載」
const DOWNLOAD_URL_LIFETIME_MS = 60 * 1000;

// iPhone、iPad 下載大 PDF（aws-v6.16.1）：一定跳出「要下載…嗎？」，不打開 PDF 預覽。
//
// 為什麼：iPhone 的 Safari 遇到 PDF 不管 <a download>，會在同一頁打開 PDF 預覽。
// 2026/12/27 Robert 用 iPhone 16e 實測 JPG 轉 PDF：72.31 MB 的 PDF 打開預覽後可以從分享選單存檔；
// 165.91 MB 的 PDF 預覽打不開，顯示「WebKitBlobResource 錯誤 1」，而且原本的頁面已經離開，PDF 也沒了。
// 把檔案類型標成一般二進位檔（application/octet-stream），Safari 認不出是 PDF，就會直接下載；
// 檔名還是 .pdf，存好後用「檔案」App 打開一樣是 PDF。2026/12/26 影片轉 MP3 的 187.28 MB 也是走下載才成功
export function downloadWithoutPreview(blob: Blob, filename: string) {
  const fileBlob = new Blob([blob], { type: "application/octet-stream" });
  const url = URL.createObjectURL(fileBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}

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

// iPhone、iPad（包含 Safari 與 iPhone 上的 Chrome）。aws-v6.11.0 給 JPG 轉 PDF 用：
// iPhone 的 Safari 用 <a download> 下載 PDF 時，會先打開 PDF 預覽，要再按分享 →「儲存到檔案」才存得下來
// （2026/12/24 Robert 實測），所以改成直接打開分享選單。
// iPad 的 Safari 預設會假裝成 Mac（userAgent 寫 Macintosh），用「有觸控螢幕」分辨
export function isAppleMobile(userAgent: string = navigator.userAgent, maxTouchPoints: number = navigator.maxTouchPoints): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) {
    return true;
  }
  return userAgent.includes("Macintosh") && maxTouchPoints > 1;
}

// 這個瀏覽器能不能用分享選單分享這些檔案。
// 只有 https 的網站才有分享選單：用 http://192.168… 在區域網路測試時一定是 false
export function canShareThese(files: File[]): boolean {
  if (!navigator.canShare) {
    return false;
  }
  return navigator.canShare({ files });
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
