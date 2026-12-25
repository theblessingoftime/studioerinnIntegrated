/*
 * mediaApi.ts — 呼叫後端轉檔 API 的共用函式。
 *
 * 一律使用相對路徑（例如 fetch("/images/process")）：
 * - 正式環境：前端與 API 由同一個 Express 提供，同一個網域，不需要 CORS
 * - 開發環境（npm run dev:frontend）：vite.config.ts 的 proxy 會把 API 請求轉給 3001，
 *   對瀏覽器來說還是同一個網域，所以後端不需要開 CORS
 */

export interface ConvertResult {
  filename: string;
  originalSize: number;
  outputSize: number;
  savedPercent: number;
  format: string;
  previewUrl: string;
  downloadUrl: string;
  // audio-only extras
  appleMusicCompatible?: boolean;
  qualityNote?: string;
  sampleRateApplied?: number | null;
  // 只有圖片指定「目標檔案大小」時才有：程式實際選用的品質與輸出尺寸
  qualityUsed?: number;
  outputWidth?: number;
  outputHeight?: number;
  // 只有影片指定「目標檔案大小」時才有：原片的尺寸，用來告訴使用者有沒有被縮小
  sourceWidth?: number;
  sourceHeight?: number;
  // 只有影片轉音訊（/audio/from-video）才有：true 代表直接取出原本的音軌，沒有重新編碼
  audioCopied?: boolean;
}

export class MediaApiError extends Error {
  // HTTP 狀態碼；連不到伺服器時是 0
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

/**
 * 把 convertMedia / requestZipDownload 丟出的錯誤，轉成要顯示給使用者的訊息。
 * 三個轉檔頁面和「全部下載」共用，判斷規則只寫在這裡一份：
 * - 連不到伺服器：固定提示
 * - 後端回傳的 message（例如「轉成 WebM 的影片長度請在 60 秒以內，較長的影片建議轉成 MP4」）：
 *   直接顯示，使用者才知道下一步該怎麼做
 * - 其他（回應格式不對、回應沒有 message、非預期的錯誤）：顯示呼叫端給的 fallback
 *
 * 後端訊息依專案規範只有中文，所以英文介面遇到後端錯誤時也會顯示中文原因
 */
export function getMediaErrorMessage(
  err: unknown,
  t: (zh: string, en: string) => string,
  fallback: string
): string {
  if (!(err instanceof MediaApiError)) {
    return fallback;
  }
  if (err.message === "SERVER_UNREACHABLE") {
    return t("目前連不上伺服器，請檢查網路或稍後再試", "Can't reach the server. Check your connection or try again later.");
  }
  // INVALID_RESPONSE 與「HTTP 500」這類是前端自己產生的代碼，不是給使用者看的句子
  if (err.message === "INVALID_RESPONSE" || err.message.startsWith("HTTP ")) {
    return fallback;
  }
  return err.message;
}

/**
 * 後端成功回應格式：{ status: "success", data: {...} }，data 內欄位是 snake_case。
 * 預覽網址的欄位名稱依資源不同：image_url / audio_url / video_url。
 */
interface ApiConvertData {
  filename: string;
  original_size: number;
  output_size: number;
  saved_percent: number;
  format: string;
  image_url?: string;
  audio_url?: string;
  video_url?: string;
  download_url: string;
  apple_music_compatible?: boolean;
  quality_note?: string;
  sample_rate_applied?: number | null;
  quality_used?: number;
  output_width?: number;
  output_height?: number;
  source_width?: number;
  source_height?: number;
  audio_copied?: boolean;
}

/**
 * 把後端的 snake_case 轉成前端頁面使用的 camelCase。
 * 為什麼在這裡轉：三個頁面都透過 convertMedia 拿結果，只改這一個地方，頁面完全不用動，
 * 以後後端欄位再調整，也只需要改這個函式（Adapter 模式）
 */
function toConvertResult(data: ApiConvertData, fieldName: "image" | "audio" | "video"): ConvertResult {
  const previewUrl = data[`${fieldName}_url`] || data.download_url;
  return {
    filename: data.filename,
    originalSize: data.original_size,
    outputSize: data.output_size,
    savedPercent: data.saved_percent,
    format: data.format,
    previewUrl,
    downloadUrl: data.download_url,
    appleMusicCompatible: data.apple_music_compatible,
    qualityNote: data.quality_note,
    sampleRateApplied: data.sample_rate_applied,
    qualityUsed: data.quality_used,
    outputWidth: data.output_width,
    outputHeight: data.output_height,
    sourceWidth: data.source_width,
    sourceHeight: data.source_height,
    audioCopied: data.audio_copied,
  };
}

/**
 * 上傳檔案與參數到轉檔 API，例如 endpoint = "/images/process"。
 * `fieldName` 是後端預期的 multipart 欄位名稱（"image" | "audio" | "video"）。
 */
export async function convertMedia(
  endpoint: string,
  fieldName: "image" | "audio" | "video",
  file: File,
  params: Record<string, string | number | undefined>
): Promise<ConvertResult> {
  const formData = new FormData();
  formData.append(fieldName, file);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      formData.append(key, String(value));
    }
  });

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      body: formData,
    });
  } catch {
    // Network-level failure — almost always means the backend isn't running.
    throw new MediaApiError("SERVER_UNREACHABLE");
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new MediaApiError("INVALID_RESPONSE");
  }

  // 後端錯誤格式：{ status: "failed", message: "..." }
  if (!res.ok) {
    const message =
      typeof data === "object" && data && "message" in data
        ? String((data as { message: unknown }).message)
        : `HTTP ${res.status}`;
    throw new MediaApiError(message, res.status);
  }

  const body = data as { status?: string; data?: ApiConvertData };
  if (body.status !== "success" || !body.data) {
    throw new MediaApiError("INVALID_RESPONSE");
  }
  return toConvertResult(body.data, fieldName);
}

/** Quick reachability check against a backend's GET /<resource>/health endpoint. */
export interface ResourceInfo {
  healthy: boolean;
  maxFileSizeMB?: number;
  /** 只有 /videos 會回傳：轉成 WebM 時允許的最長秒數 */
  webmMaxDurationSec?: number;
  /** 只有 /videos 會回傳：壓到指定大小時，影片每秒最少需要的位元率 */
  targetMinKbps?: number;
  /** 只有 /videos 會回傳：轉成 GIF 時最多幾秒 */
  gifMaxDurationSec?: number;
}

/**
 * 查詢後端某個資源（images/audio/videos）的健康狀態，
 * 並順便帶回目前設定的檔案大小上限（maxFileSizeMB），
 * 這樣前端顯示的上限數字永遠跟後端 .env 的實際設定同步，不用兩邊各寫一份。
 */
export async function fetchResourceInfo(resourcePath: string): Promise<ResourceInfo> {
  try {
    const res = await fetch(`${resourcePath}/health`, { method: "GET" });
    if (!res.ok) return { healthy: false };
    // 後端格式：{ status: "success", data: { service, max_file_size_mb, webm_max_duration_sec? } }
    const body = await res.json();
    const maxMB = body && body.data ? body.data.max_file_size_mb : undefined;
    const info: ResourceInfo = {
      healthy: true,
      maxFileSizeMB: typeof maxMB === "number" ? maxMB : undefined,
    };
    if (body && body.data && typeof body.data.webm_max_duration_sec === "number") {
      info.webmMaxDurationSec = body.data.webm_max_duration_sec;
    }
    if (body && body.data && typeof body.data.target_min_kbps === "number") {
      info.targetMinKbps = body.data.target_min_kbps;
    }
    if (body && body.data && typeof body.data.gif_max_duration_sec === "number") {
      info.gifMaxDurationSec = body.data.gif_max_duration_sec;
    }
    return info;
  } catch {
    return { healthy: false };
  }
}

/**
 * 在瀏覽器讀取影片長度（秒），不用上傳。
 * preload="metadata" 只讀檔頭的資訊，不會把整支影片載入記憶體，幾百 MB 的檔案也很快。
 *
 * 讀不到時回傳 null，呼叫端應該「放行」交給後端判斷：
 * - 瀏覽器不支援的格式（AVI、WMV、部分 MKV）會觸發 error
 * - 部分錄影產生的 WebM 檔頭沒有長度，duration 會是 Infinity
 * - 超過 timeoutMs 沒有結果（避免畫面一直卡在處理中）
 */
export function readVideoDuration(file: File, timeoutMs = 5000): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    // 不管成功、失敗或逾時，都只 resolve 一次，並釋放 blob 網址（不釋放會一直佔著記憶體）
    const finish = (durationSec: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(durationSec);
    };

    timer = setTimeout(() => finish(null), timeoutMs);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration)) {
        finish(video.duration);
      } else {
        finish(null);
      }
    };
    video.onerror = () => finish(null);
    video.src = url;
  });
}

/**
 * 把 bytes 轉成好讀的大小，例如 34919 → "34.1 KB"。
 * 原本三個頁面各寫了一份一模一樣的 formatSize，統一放在這裡
 */
/** 壓縮後大小的變化：變小顯示「-60%」，變大（例如 HEIC 轉 JPEG）顯示「+20%」 */
export function formatSizeChange(originalSize: number, outputSize: number): string {
  const percent = Math.round((outputSize / originalSize - 1) * 100);
  if (percent > 0) {
    return `+${percent}%`;
  }
  return `${percent}%`;
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

/**
 * 觸發瀏覽器下載。用 <a download> 而不是 fetch：瀏覽器會直接邊收邊存到硬碟，
 * 不會先把整個檔案（ZIP 可能好幾 GB）讀進記憶體。
 * filename 留空字串時，使用後端 Content-Disposition 給的檔名（ZIP 用這個）
 */
export function triggerDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export interface ZipDownloadItem {
  /** 轉檔 API 回傳的下載網址，例如 /downloads/1719999999999-3f7a….webp */
  downloadUrl: string;
  /** ZIP 裡要顯示的檔名，例如 旅行照片-compressed.webp */
  name: string;
}

/**
 * 全部下載的第一步：把要打包的檔案清單 POST 給後端，拿回 ZIP 的下載網址（5 分鐘內有效）。
 * 為什麼不直接用一個 GET 網址下載：中文檔名放進網址會變得很長，而且下載失敗時拿不到錯誤訊息
 * （詳見 backend/controllers/downloadsController.js 開頭）
 */
export async function requestZipDownload(items: ZipDownloadItem[]): Promise<string> {
  // 後端只需要「檔名」，不需要整個網址：取最後一個 / 後面的部分
  const files = items.map((item) => ({
    filename: item.downloadUrl.substring(item.downloadUrl.lastIndexOf("/") + 1),
    name: item.name,
  }));

  let res: Response;
  try {
    res = await fetch("/downloads/zip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ files }),
    });
  } catch {
    throw new MediaApiError("SERVER_UNREACHABLE");
  }

  let body: { status?: string; message?: string; data?: { download_url?: string } };
  try {
    body = await res.json();
  } catch {
    throw new MediaApiError("INVALID_RESPONSE");
  }

  // 後端錯誤格式：{ status: "failed", message: "..." }，message 已經是給使用者看的中文
  if (!res.ok) {
    if (body && typeof body.message === "string") {
      throw new MediaApiError(body.message);
    }
    throw new MediaApiError(`HTTP ${res.status}`);
  }
  if (body.status !== "success" || !body.data || !body.data.download_url) {
    throw new MediaApiError("INVALID_RESPONSE");
  }
  return body.data.download_url;
}
