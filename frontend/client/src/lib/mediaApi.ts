/*
 * mediaApi.ts — thin client for the media-converter backend (Express +
 * formidable/sharp/fluent-ffmpeg). The backend now serves this frontend's
 * built static files AND the /images, /audio, /videos API from the same
 * Express server — same origin, one process, no CORS needed.
 *
 * Base defaults to "" (relative paths, e.g. fetch("/images/process")),
 * which resolves against whatever origin the page is served from. Only
 * set VITE_MEDIA_API_URL if the API is deployed on a different origin
 * than the frontend (e.g. during `vite dev` against a separately-running
 * backend).
 */

export const API_BASE = {
  image: import.meta.env.VITE_MEDIA_API_URL || "",
  music: import.meta.env.VITE_MEDIA_API_URL || "",
  video: import.meta.env.VITE_MEDIA_API_URL || "",
} as const;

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
 * POST a file + params to one of the conversion backends.
 * `base` + `endpoint` e.g. API_BASE.image + "/images/process".
 * `fieldName` is the multipart field the backend expects ("image" | "audio" | "video").
 */
export async function convertMedia(
  base: string,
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
    res = await fetch(`${base}${endpoint}`, {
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

  if (!res.ok) {
    const message =
      typeof data === "object" && data && "error" in data
        ? String((data as { error: unknown }).error)
        : `HTTP ${res.status}`;
    throw new MediaApiError(message);
  }

  return data as ConvertResult;
}

/** Resolve a backend-relative path (e.g. previewUrl) into an absolute URL. */
export function resolveMediaUrl(base: string, path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${base}${path}`;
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
export async function fetchResourceInfo(base: string, resourcePath: string): Promise<ResourceInfo> {
  try {
    const res = await fetch(`${base}${resourcePath}/health`, { method: "GET" });
    if (!res.ok) return { healthy: false };
    const data = await res.json();
    return {
      healthy: true,
      maxFileSizeMB: typeof data.maxFileSizeMB === "number" ? data.maxFileSizeMB : undefined,
    };
  } catch {
    return { healthy: false };
  }
}

/** @deprecated 用 fetchResourceInfo 取代，保留是因為還有舊的呼叫點在用純布林值判斷。 */
export async function checkHealth(base: string, resourcePath: string): Promise<boolean> {
  try {
    const res = await fetch(`${base}${resourcePath}/health`, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

/** Format a byte count as a human-readable string (B / KB / MB). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
