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
}

export class MediaApiError extends Error {}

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
    throw new MediaApiError(message);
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
    // 後端格式：{ status: "success", data: { service, max_file_size_mb } }
    const body = await res.json();
    const maxMB = body && body.data ? body.data.max_file_size_mb : undefined;
    return {
      healthy: true,
      maxFileSizeMB: typeof maxMB === "number" ? maxMB : undefined,
    };
  } catch {
    return { healthy: false };
  }
}

/**
 * 把 bytes 轉成好讀的大小，例如 34919 → "34.1 KB"。
 * 原本三個頁面各寫了一份一模一樣的 formatSize，統一放在這裡
 */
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
