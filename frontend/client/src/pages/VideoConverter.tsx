import { useState, useRef, useCallback, useEffect } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Video, Upload, Download, X, Settings2, AlertCircle, ChevronRight, Trash2 } from "lucide-react";
import { Link, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  convertMedia,
  fetchResourceInfo,
  formatFileSize,
  formatSizeChange,
  getMediaErrorMessage,
  readVideoDuration,
  triggerDownload,
  type ZipDownloadItem,
} from "@/lib/mediaApi";
import { useDownloadAll } from "@/hooks/useDownloadAll";
import { useProcessAll } from "@/hooks/useProcessAll";
import { ScenarioJumpLink, ScenarioPresets, describeVideoPreset, getWorkspaceId } from "@/components/ScenarioPresets";
import { UploadDropzone } from "@/components/UploadDropzone";
import { FileRetentionNote } from "@/components/FileRetentionNote";
import { ToolFaq } from "@/components/ToolFaq";
import { QualityLevelPicker } from "@/components/QualityLevelPicker";
import { SizeGrowthNote } from "@/components/SizeGrowthNote";
import { videoScenarios } from "@/lib/scenarios";
import { readScenarioId } from "@/lib/toolLinks";
import { getFailReason, trackDownloadClick, trackEvent } from "@/lib/analytics";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { MAX_WIDTH_ERROR, parseMaxWidth } from "@/lib/maxWidth";
import { isBlank, parsePlainNumber } from "@/lib/numberInput";
import { splitTargetSize } from "@/lib/targetSize";
import { DEFAULT_QUALITY_LEVEL, getVideoQuality, type QualityLevelKey } from "@/lib/qualityLevels";

type OutputFormat = "mp4" | "webm" | "mov" | "avi" | "wmv" | "gif";

// GIF 的長度上限與預設值，跟後端 videoService.js 的 GIF_MAX_DURATION_SEC／GIF_DEFAULT_DURATION_SEC 一致。
// 上限也會從 /videos/health 讀回來，拿不到時用這個數字
const GIF_MAX_DURATION_SEC = 10;
const GIF_DEFAULT_DURATION_SEC = "5";

// 目標大小的範圍（MB），跟後端 videoTargetPlan.js 的 TARGET_SIZE_MIN_KB／MAX_KB 一致
const TARGET_MIN_MB = 0.5;
const TARGET_MAX_MB = 200;

const TEXT = {
  // aws-v6.14.1：超過上限時選檔就擋下來，寫出上限與這個檔案多大（原本會先上傳，再收到「檔案太大」）
  tooLarge: {
    zh: "影片最大 {max} MB，這個檔案 {size}。請先把影片剪短或壓小再上傳。",
    en: "Videos can be up to {max} MB; this file is {size}. Trim or compress it first, then upload it again.",
  },
  targetSize: { zh: "目標檔案大小 (選填)", en: "Target File Size (optional)" },
  targetPlaceholder: { zh: "例如: 20", en: "e.g., 20" },
  targetHint: {
    zh: "網站或 App 有大小限制時使用。填 20，影片就會自動壓到 20 MB 以內。",
    en: "Use this when a site or app has a size limit. Enter 20 and the video is compressed to under 20 MB.",
  },
  targetNoticeTitle: { zh: "壓到指定大小時，請留意", en: "When using a target size" },
  targetNotice: [
    { zh: "輸出固定是 MP4，畫質由網站自動決定。", en: "The output is always MP4, and the quality is chosen for you." },
    {
      zh: "目標比較小時，會自動縮小解析度，避免畫面太糊。完成後會顯示實際的解析度。",
      en: "For smaller targets, the resolution is lowered so the picture doesn't get blocky. The final resolution is shown when it's done.",
    },
    {
      zh: "影片越長，需要的檔案越大。壓不到時，會告訴你至少要填多少。",
      en: "Longer videos need larger files. If the target isn't possible, you'll see the smallest size that is.",
    },
  ],
  targetError: { zh: "請輸入 0.5 到 200 之間的數字，例如 20", en: "Enter a number between 0.5 and 200, such as 20" },
  autoQuality: { zh: "自動", en: "Auto" },
  qualityLabel: { zh: "壓縮品質", en: "Quality" },
  qualityHint: {
    zh: "不確定就選「標準」。畫質越好，檔案越大；其他細節會依影片內容自動調整。",
    en: "If you're not sure, choose Standard. Better quality means a larger file; everything else adjusts to the video.",
  },
  gifStart: { zh: "從第幾秒開始", en: "Start at (seconds)" },
  gifStartPlaceholder: { zh: "例如: 12.5（沒填就從頭開始）", en: "e.g., 12.5 (blank = from the start)" },
  gifStartError: { zh: "開始時間請輸入 0 以上的秒數，例如 12.5", en: "Enter a start time of 0 seconds or more, such as 12.5" },
  gifDuration: { zh: "長度（秒）", en: "Length (seconds)" },
  gifHint: {
    zh: "每秒 12 張、寬度最多 480px、沒有聲音。超過影片結尾的部分會自動截掉。",
    en: "12 frames per second, up to 480px wide, no sound. Anything past the end of the video is cut off.",
  },
};

// GIF 開始時間：沒填是 0，填錯回傳 null
function parseGifStart(value: string): number | null {
  if (isBlank(value)) {
    return 0;
  }
  const sec = parsePlainNumber(value);
  if (sec === null || sec < 0) {
    return null;
  }
  return sec;
}

// GIF 長度：1 到 maxSec 秒，填錯回傳 null
function parseGifDuration(value: string, maxSec: number): number | null {
  const sec = parsePlainNumber(value);
  if (sec === null || sec < 1 || sec > maxSec) {
    return null;
  }
  return sec;
}

// 沒填回傳 0（代表不使用），填了但不在範圍內回傳 null
function parseTargetKB(value: string): number | null {
  if (isBlank(value)) {
    return 0;
  }
  const sizeMB = parsePlainNumber(value);
  if (sizeMB === null || sizeMB < TARGET_MIN_MB || sizeMB > TARGET_MAX_MB) {
    return null;
  }
  // 1 MB 用 1000 KB 算，理由見 lib/targetSize.ts
  return Math.floor(sizeMB * 1000);
}

// 壓到指定大小的結果：解析度有沒有被縮小
function getResolutionNote(file: VideoFile): LocalizedText | null {
  if (!file.outputWidth || !file.outputHeight) {
    return null;
  }
  const output = `${file.outputWidth} × ${file.outputHeight}`;
  if (file.sourceWidth && file.sourceHeight && file.outputWidth < file.sourceWidth - 1) {
    const source = `${file.sourceWidth} × ${file.sourceHeight}`;
    return {
      zh: `為了壓到指定大小，解析度從 ${source} 縮小成 ${output}`,
      en: `Resolution lowered from ${source} to ${output} to meet the target size`,
    };
  }
  return { zh: `解析度維持 ${output}`, en: `Resolution kept at ${output}` };
}

const FORMAT_HINTS: Record<OutputFormat, LocalizedText> = {
  mp4: { zh: "最多裝置能播放。不確定要選哪個，就選這個。", en: "Plays on the most devices. If you're not sure, choose this one." },
  webm: {
    zh: "適合放在網頁上，檔案小。有些電視和舊手機不能播放。",
    en: "Good for web pages, with small files. Some TVs and older phones can't play it.",
  },
  mov: { zh: "畫質和檔案大小跟 MP4 一樣，適合在 Mac 或剪輯軟體使用。", en: "Same quality and size as MP4. Good for Macs and video editors." },
  avi: { zh: "給舊的播放器和電視使用，檔案會比 MP4 大不少。", en: "For older players and TVs. Files are much larger than MP4." },
  wmv: { zh: "給很舊的 Windows 電腦使用，檔案會比 MP4 大不少。", en: "For very old Windows PCs. Files are much larger than MP4." },
  gif: {
    zh: "把影片的一小段做成會動的圖片，可以貼在聊天、文件或網頁裡。沒有聲音。",
    en: "Turns a short part of the video into an animated image you can paste into chats, docs, or web pages. No sound.",
  },
};

// mp4/webm/mov 用 CRF（固定品質模式）：ffmpeg 自動依解析度/畫面內容決定位元率。
// avi/wmv 這兩顆老編碼器沒有 CRF 可用，只能靠「位元率」控制畫質，
// 而且現在位元率會跟著「最大寬度」的設定連動 —— 這兩個格式的設定面板要跟其他格式長得不一樣，
// 用意是讓使用者知道「最大寬度」在這裡不只是縮放工具，還直接決定了畫質/檔案大小。
function isBitrateMode(format: OutputFormat) {
  return format === "avi" || format === "wmv";
}

// 大部分人是用「480p / 720p / 1080p」這種說法在認影片規格，不是用寬度的像素數字，
// 這裡列出常見解析度的完整資訊（名稱、實際解析度、典型用途），做成一個像規格表的選擇器，
// 讓使用者不用自己換算，一眼就能對應到自己想要的畫質等級。
// 注意：這裡的「解析度」欄位是假設 16:9 畫面算出來的參考值，實際輸出的高度
// 是根據使用者上傳影片本身的長寬比自動等比例縮放（不會變形），不一定完全等於這個數字。
const RESOLUTION_PRESETS: {
  label: string;
  width: string;
  resolution: string;
  useCase: { zh: string; en: string };
}[] = [
  { label: "4K / UHD", width: "3840", resolution: "3840 × 2160", useCase: { zh: "專業拍攝、大螢幕展示", en: "Professional footage, large displays" } },
  { label: "2K / QHD", width: "2560", resolution: "2560 × 1440", useCase: { zh: "高品質線上影片", en: "High-quality online video" } },
  { label: "1080p / Full HD", width: "1920", resolution: "1920 × 1080", useCase: { zh: "最通用的網路影片標準", en: "The most common web video standard" } },
  { label: "720p / HD", width: "1280", resolution: "1280 × 720", useCase: { zh: "流量敏感情境、行動端", en: "Bandwidth-sensitive, mobile" } },
  { label: "480p / SD", width: "854", resolution: "854 × 480", useCase: { zh: "低頻寬、預覽用途", en: "Low bandwidth, previews" } },
];

function ResolutionPresetButtons({ maxWidth, onChange }: { maxWidth: string; onChange: (value: string) => void }) {
  const { t } = useLanguage();
  const rows: { label: string; width: string; resolution: string; useCase: { zh: string; en: string } | null }[] = [
    { label: t("原始解析度", "Original Resolution"), width: "", resolution: t("維持上傳影片原本大小", "Same as uploaded file"), useCase: null },
    ...RESOLUTION_PRESETS,
  ];

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden mb-2">
      {rows.map((row) => {
        const isSelected = maxWidth === row.width;
        return (
          <button
            key={row.label}
            type="button"
            onClick={() => onChange(row.width)}
            className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left border-b last:border-b-0 border-slate-100 transition-colors ${
              isSelected ? "bg-indigo-50" : "bg-white hover:bg-slate-50"
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className={`text-sm font-medium ${isSelected ? "text-indigo-700" : "text-slate-800"}`}>{row.label}</span>
                <span className="text-xs text-slate-400 font-mono shrink-0">{row.resolution}</span>
              </div>
              {row.useCase && (
                <p className="text-xs text-slate-400 mt-0.5 truncate">{t(row.useCase.zh, row.useCase.en)}</p>
              )}
            </div>
            <span
              className={`w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${
                isSelected ? "border-indigo-600" : "border-slate-300"
              }`}
            >
              {isSelected && <span className="w-2 h-2 rounded-full bg-indigo-600" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface VideoFile {
  id: string;
  file: File;
  status: "pending" | "processing" | "done" | "error";
  previewUrl?: string;
  downloadUrl?: string;
  format?: string;
  qualityNote?: string;
  // 只有指定目標大小時才有值
  outputWidth?: number;
  outputHeight?: number;
  sourceWidth?: number;
  sourceHeight?: number;
  originalSize: number;
  outputSize?: number;
  errorMessage?: string;
}

// 瀏覽器讀到的長度跟後端 ffprobe 算的可能差零點幾秒，前端只擋「明顯超過」的影片，
// 剛好在邊界附近的交給後端判斷，避免前端誤擋後端其實會接受的影片
const WEBM_DURATION_TOLERANCE_SEC = 1;

// 把秒數轉成「約 12 分 30 秒」這種好讀的長度，用在 WebM 長度超過上限的提示
function formatDuration(totalSec: number, t: (zh: string, en: string) => string): string {
  const rounded = Math.round(totalSec);
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  if (minutes === 0) {
    return t(`${seconds} 秒`, `${seconds}s`);
  }
  return t(`${minutes} 分 ${seconds} 秒`, `${minutes}m ${seconds}s`);
}

// 轉檔完成後，組出「使用者實際會下載到的檔名」，顯示在畫面上，
// 讓使用者不用點下載就能先知道自己會拿到哪個格式的檔案。
function getOutputFilename(file: VideoFile): string | null {
  if (!file.format) return null;
  const baseName = file.file.name.substring(0, file.file.name.lastIndexOf(".")) || file.file.name;
  return `${baseName}.${file.format}`;
}

// 輸出比原檔大時用橘色（跟圖片頁一樣）
function sizeChangeClass(file: VideoFile) {
  if (file.outputSize && file.outputSize > file.originalSize) {
    return "text-amber-600";
  }
  return "text-emerald-600";
}

// 轉檔結果的說明：指定目標大小時顯示解析度的變化，其他情況顯示品質參數
function ResultNote({ file, lang }: { file: VideoFile; lang: string }) {
  if (file.status !== "done") {
    return null;
  }
  const resolutionNote = getResolutionNote(file);
  if (resolutionNote) {
    return <p className="text-xs text-slate-500 mt-1">{pickText(resolutionNote, lang)}</p>;
  }
  if (!file.qualityNote) {
    return null;
  }
  return <p className="text-xs text-slate-400 mt-1">{file.qualityNote}</p>;
}

export default function VideoConverter() {
  const { t, lang } = useLanguage();
  const [files, setFiles] = useState<VideoFile[]>([]);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("mp4");
  const [qualityLevel, setQualityLevel] = useState<QualityLevelKey>(DEFAULT_QUALITY_LEVEL);
  // 從文章點進來時網址帶的情境（例如 ?scenario=iphone-mov，lib/toolLinks.ts）
  const search = useSearch();
  const [linkedScenarioId] = useState(() => readScenarioId(search));
  const [maxWidth, setMaxWidth] = useState("");
  const maxWidthPx = parseMaxWidth(maxWidth);
  const [maxFileSizeMB, setMaxFileSizeMB] = useState<number | null>(null);
  // 由後端 /videos/health 提供（.env 的 WEBM_MAX_DURATION_SEC），拿不到時是 null，就不做前端預檢
  const [webmMaxDurationSec, setWebmMaxDurationSec] = useState<number | null>(null);
  const [targetSize, setTargetSize] = useState("");
  const [targetMinKbps, setTargetMinKbps] = useState<number | null>(null);
  const targetSizeKB = parseTargetKB(targetSize);
  const usesTargetSize = targetSize.trim() !== "";
  const [gifStart, setGifStart] = useState("");
  const [gifDuration, setGifDuration] = useState(GIF_DEFAULT_DURATION_SEC);
  const [gifMaxDurationSec, setGifMaxDurationSec] = useState(GIF_MAX_DURATION_SEC);
  const gifStartSec = parseGifStart(gifStart);
  const gifDurationSec = parseGifDuration(gifDuration, gifMaxDurationSec);
  const gifDurationError: LocalizedText = {
    zh: `長度請輸入 1 到 ${gifMaxDurationSec} 秒`,
    en: `Enter a length from 1 to ${gifMaxDurationSec} seconds`,
  };
  // 使用者原本選的格式留在 outputFormat，清空目標大小後會恢復
  let effectiveFormat = outputFormat;
  if (usesTargetSize) {
    effectiveFormat = "mp4";
  }
  // 設定填錯時的提示；沒有錯誤是 null
  let settingsError: LocalizedText | null = null;
  if (targetSizeKB === null) {
    settingsError = TEXT.targetError;
  } else if (effectiveFormat === "gif" && gifStartSec === null) {
    settingsError = TEXT.gifStartError;
  } else if (effectiveFormat === "gif" && gifDurationSec === null) {
    settingsError = gifDurationError;
  } else if (effectiveFormat !== "gif" && maxWidthPx === null) {
    settingsError = MAX_WIDTH_ERROR;
  }

  useEffect(() => {
    fetchResourceInfo("/videos").then((info) => {
      if (info.maxFileSizeMB) setMaxFileSizeMB(info.maxFileSizeMB);
      if (info.webmMaxDurationSec) setWebmMaxDurationSec(info.webmMaxDurationSec);
      if (info.targetMinKbps) setTargetMinKbps(info.targetMinKbps);
      if (info.gifMaxDurationSec) setGifMaxDurationSec(info.gifMaxDurationSec);
    });
  }, []);

  // 選 WebM 時，上傳前先在瀏覽器讀影片長度，明顯超過上限就直接提示，不用等上傳幾百 MB 才被後端拒絕。
  // 回傳要顯示的錯誤訊息；沒問題或無法判斷時回傳 null（放行，由後端做最後的檢查）
  const checkWebmDuration = async (file: File): Promise<string | null> => {
    if (effectiveFormat !== "webm" || webmMaxDurationSec === null) {
      return null;
    }
    const durationSec = await readVideoDuration(file);
    if (durationSec === null || durationSec <= webmMaxDurationSec + WEBM_DURATION_TOLERANCE_SEC) {
      return null;
    }
    const duration = formatDuration(durationSec, t);
    return t(
      `這支影片約 ${duration}，轉成 WebM 的影片長度請在 ${webmMaxDurationSec} 秒以內，較長的影片建議轉成 MP4`,
      `This video is about ${duration}. WebM output is limited to ${webmMaxDurationSec} seconds — please choose MP4 for longer videos.`
    );
  };

  // 轉 GIF 時，開始時間超過影片長度就不用上傳了
  const checkGifStart = async (file: File): Promise<string | null> => {
    if (effectiveFormat !== "gif" || !gifStartSec) {
      return null;
    }
    const durationSec = await readVideoDuration(file);
    if (durationSec === null || gifStartSec < durationSec) {
      return null;
    }
    const duration = formatDuration(durationSec, t);
    return t(
      `這支影片約 ${duration}，開始時間超過影片長度，請改小一點`,
      `This video is about ${duration} long. The start time is past the end — please lower it.`
    );
  };

  // 指定目標大小時，上傳前先用影片長度判斷，明顯做不到就直接提示。
  // 這裡只算影像的最低需求，剛好在邊界附近的交給後端判斷
  const checkTargetSize = async (file: File): Promise<string | null> => {
    if (!targetSizeKB || targetMinKbps === null) {
      return null;
    }
    const durationSec = await readVideoDuration(file);
    if (durationSec === null) {
      return null;
    }
    const minMB = Math.ceil((targetMinKbps * durationSec) / 8 / 100) / 10;
    if (targetSizeKB >= minMB * 1000) {
      return null;
    }
    const duration = formatDuration(durationSec, t);
    return t(
      `這支影片約 ${duration}，至少要填 ${minMB} MB 以上。請調高目標大小，或先把影片剪短`,
      `This video is about ${duration} long and needs a target above ${minMB} MB. Raise the target or trim the video first.`
    );
  };

  // 檔案超過上限時回傳提示文字，沒超過回傳 null。
  // 上限還沒從後端拿到（/videos/info 失敗或還在載入）時不擋，交給後端與 Nginx 判斷。
  // 1 MB 用 1024 × 1024 bytes 算，跟後端 middlewares/upload.js 的 maxFileSize 一致
  const getTooLargeMessage = useCallback(
    (file: File): string | null => {
      if (maxFileSizeMB === null) {
        return null;
      }
      if (file.size <= maxFileSizeMB * 1024 * 1024) {
        return null;
      }
      return pickText(TEXT.tooLarge, lang)
        .replace("{max}", String(maxFileSizeMB))
        .replace("{size}", formatFileSize(file.size));
    },
    [maxFileSizeMB, lang]
  );

  const handleFiles = useCallback(
    (newFiles: FileList | null) => {
      if (!newFiles) return;
      const items: VideoFile[] = Array.from(newFiles)
        .filter((file) => file.type.startsWith("video/"))
        .map((file) => {
          const item: VideoFile = {
            id: Math.random().toString(36).substring(7),
            file,
            status: "pending",
            originalSize: file.size,
          };
          // 選檔時就標成失敗並寫出原因，不用等按下處理、上傳到一半才知道
          const tooLargeMessage = getTooLargeMessage(file);
          if (tooLargeMessage) {
            item.status = "error";
            item.errorMessage = tooLargeMessage;
          }
          return item;
        });
      if (items.length === 0) {
        toast.error(t("請上傳影片檔案", "Please upload video files"));
        return;
      }
      const firstTooLarge = items.find((item) => item.status === "error");
      if (firstTooLarge && firstTooLarge.errorMessage) {
        toast.error(firstTooLarge.errorMessage);
      }
      setFiles((prev) => [...prev, ...items]);
    },
    [t, getTooLargeMessage]
  );

  const processFile = async (id: string) => {
    const fileData = files.find((f) => f.id === id);
    if (!fileData) return;
    // 上傳前就擋下來，不要等幾百 MB 傳完才被後端拒絕
    if (settingsError) {
      toast.error(pickText(settingsError, lang));
      return;
    }
    // 按「重試」或「全部處理」時再檢查一次：選檔當下可能還沒拿到上限
    const tooLargeMessage = getTooLargeMessage(fileData.file);
    if (tooLargeMessage) {
      trackEvent("convert_fail", { tool: "video", output_format: effectiveFormat, fail_reason: "too_large" });
      setFiles((prev) =>
        prev.map((f): VideoFile => {
          if (f.id !== id) {
            return f;
          }
          return { ...f, status: "error", errorMessage: tooLargeMessage };
        })
      );
      toast.error(tooLargeMessage);
      return;
    }

    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: "processing" } : f)));

    const durationError =
      (await checkWebmDuration(fileData.file)) ||
      (await checkTargetSize(fileData.file)) ||
      (await checkGifStart(fileData.file));
    if (durationError) {
      trackEvent("convert_fail", { tool: "video", output_format: effectiveFormat, fail_reason: "precheck" });
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: "error", errorMessage: durationError } : f)));
      toast.error(durationError);
      return;
    }

    // GIF 的寬度固定由後端限制在 480px 以內，不送畫面上的解析度設定；只有 GIF 才送開始時間與長度
    let requestMaxWidth: number | undefined = maxWidthPx || undefined;
    let requestStartSec: number | undefined;
    let requestDurationSec: number | undefined;
    if (effectiveFormat === "gif") {
      requestMaxWidth = undefined;
      requestStartSec = gifStartSec || undefined;
      requestDurationSec = gifDurationSec || undefined;
    }

    trackEvent("convert_start", { tool: "video", output_format: effectiveFormat });
    try {
      const result = await convertMedia("/videos/process", "video", fileData.file, {
        format: effectiveFormat,
        quality: getVideoQuality(effectiveFormat, qualityLevel),
        maxWidth: requestMaxWidth,
        targetSizeKB: targetSizeKB || undefined,
        startSec: requestStartSec,
        durationSec: requestDurationSec,
      });

      setFiles((prev) =>
        prev.map((f) =>
          f.id === id
            ? {
                ...f,
                status: "done",
                previewUrl: result.previewUrl,
                downloadUrl: result.downloadUrl,
                outputSize: result.outputSize,
                format: result.format,
                qualityNote: result.qualityNote,
                outputWidth: result.outputWidth,
                outputHeight: result.outputHeight,
                sourceWidth: result.sourceWidth,
                sourceHeight: result.sourceHeight,
              }
            : f
        )
      );
      // 只送工具與輸出格式，不送檔名（見 lib/analytics.ts 的說明）
      trackEvent("convert_success", { tool: "video", output_format: result.format });
    } catch (err) {
      // 後端回傳的原因（例如超過 WebM 長度上限、請求太頻繁）直接顯示，使用者才知道下一步怎麼做
      const message = getMediaErrorMessage(err, t, t("轉換失敗", "Conversion failed"));
      trackEvent("convert_fail", { tool: "video", output_format: effectiveFormat, fail_reason: getFailReason(err) });
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: "error", errorMessage: message } : f)));
      toast.error(message);
    }
  };

  const { processAll: processWaitingFiles, isProcessingAll } = useProcessAll(files, processFile);

  // 設定填錯時先提示一次，不要讓每支影片各跳一次錯誤
  const processAll = () => {
    if (settingsError) {
      toast.error(pickText(settingsError, lang));
      return;
    }
    processWaitingFiles();
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const clearAll = () => {
    setFiles([]);
  };

  // 檔名統一用 getOutputFilename：畫面上顯示的、單檔下載的、全部下載 ZIP 裡的，三者一定相同
  const downloadFile = (id: string) => {
    const f = files.find((item) => item.id === id);
    if (!f || f.status !== "done" || !f.downloadUrl) return;
    const name = getOutputFilename(f);
    if (!name) return;
    triggerDownload(f.downloadUrl, name);
  };

  // 「全部下載」：已完成的檔案，用跟單檔下載同一套檔名（getOutputFilename）
  const { downloadAll, isPackaging } = useDownloadAll();
  const downloadItems: ZipDownloadItem[] = [];
  files.forEach((f) => {
    const name = getOutputFilename(f);
    if (f.status === "done" && f.downloadUrl && name) {
      downloadItems.push({ downloadUrl: f.downloadUrl, name });
    }
  });
  let downloadAllLabel = t(`全部下載（${downloadItems.length}）`, `Download All (${downloadItems.length})`);
  if (isPackaging) {
    downloadAllLabel = t("打包中…", "Packaging…");
  }

  // 長度限制直接寫在選項上，選之前就看得到
  let webmLabel = "WebM";
  if (webmMaxDurationSec !== null) {
    webmLabel = t(`WebM（${webmMaxDurationSec} 秒以內）`, `WebM (up to ${webmMaxDurationSec}s)`);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center space-x-2 text-sm text-slate-400 mb-6">
            <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-slate-600 font-medium">{t("影片格式轉換", "Video Converter")}</span>
          </div>

          <div className="flex flex-col md:flex-row gap-6 mb-8 items-start">
            <div className="w-12 h-12 shrink-0 bg-indigo-50 rounded-xl flex items-center justify-center">
              <Video className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">{t("影片格式轉換", "Video Converter")}</h1>
              <p className="text-slate-500">
                {t("把影片壓小，或轉成 MP4、WebM、MOV、AVI、WMV，也可以把一小段做成 GIF。", "Shrink videos or convert them to MP4, WebM, MOV, AVI, or WMV — or turn a short clip into a GIF.")}
              </p>
            </div>
          </div>

          {/* 手機：上傳框排在設定前面（order）；電腦：維持左邊設定、右邊上傳 */}
          <div id={getWorkspaceId("video")} className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="order-2 lg:order-1 lg:col-span-1 space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center space-x-2 mb-5">
                  <Settings2 className="w-5 h-5 text-slate-400" />
                  <h2 className="font-semibold text-slate-900">{t("轉換設定", "Settings")}</h2>
                </div>

                <div className="space-y-6">
                  <div>
                    <label htmlFor="target-size" className="block text-sm font-medium text-slate-700 mb-1.5">
                      {pickText(TEXT.targetSize, lang)}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="target-size"
                        type="text"
                        autoComplete="off"
                        inputMode="decimal"
                        placeholder={pickText(TEXT.targetPlaceholder, lang)}
                        value={targetSize}
                        onChange={(e) => setTargetSize(e.target.value)}
                        aria-invalid={targetSizeKB === null}
                        aria-describedby="target-size-hint"
                        className="flex h-9 w-full min-w-0 rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                      />
                      <span className="text-sm text-slate-500">MB</span>
                    </div>
                    {targetSizeKB === null && <p className="text-xs text-red-500 mt-1.5">{pickText(TEXT.targetError, lang)}</p>}
                    <p id="target-size-hint" className="text-xs text-slate-400 mt-1.5">
                      {pickText(TEXT.targetHint, lang)}
                    </p>
                    {/* 有填目標大小才顯示：平常不占手機畫面 */}
                    {usesTargetSize && (
                      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-800">
                        <p className="font-medium mb-1">{pickText(TEXT.targetNoticeTitle, lang)}</p>
                        <ul className="list-disc pl-4 space-y-1">
                          {TEXT.targetNotice.map((item) => (
                            <li key={item.zh}>{pickText(item, lang)}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="output-format" className="block text-sm font-medium text-slate-700 mb-1.5">{t("輸出格式", "Output Format")}</label>
                    <select
                      id="output-format"
                      value={effectiveFormat}
                      disabled={usesTargetSize}
                      onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
                      className="disabled:opacity-50 flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                    >
                      <option value="mp4">MP4</option>
                      <option value="webm">{webmLabel}</option>
                      <option value="mov">MOV</option>
                      <option value="avi">AVI</option>
                      <option value="wmv">WMV</option>
                      <option value="gif">{t(`GIF（${gifMaxDurationSec} 秒以內的片段）`, `GIF (clip up to ${gifMaxDurationSec}s)`)}</option>
                    </select>
                    <p className="text-xs text-slate-400 mt-1.5">{pickText(FORMAT_HINTS[effectiveFormat], lang)}</p>
                    {effectiveFormat === "webm" && webmMaxDurationSec !== null && (
                      <p className="text-xs text-amber-700 mt-1.5">
                        {t(
                          `WebM 編碼較慢，只接受 ${webmMaxDurationSec} 秒以內的影片；較長的影片請選 MP4。`,
                          `WebM encoding is slow, so only videos up to ${webmMaxDurationSec} seconds are accepted. Choose MP4 for longer videos.`
                        )}
                      </p>
                    )}
                  </div>

                  {effectiveFormat === "gif" && (
                    // GIF：只要選從哪裡開始、做幾秒；畫質與寬度由後端固定（每秒 12 張、最寬 480px）
                    <div className="space-y-4">
                      <div>
                        <label htmlFor="gif-start" className="block text-sm font-medium text-slate-700 mb-1.5">{pickText(TEXT.gifStart, lang)}</label>
                        <input
                          id="gif-start"
                          type="text"
                          autoComplete="off"
                          inputMode="decimal"
                          placeholder={pickText(TEXT.gifStartPlaceholder, lang)}
                          value={gifStart}
                          onChange={(e) => setGifStart(e.target.value)}
                          aria-invalid={gifStartSec === null}
                          className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                        />
                        {gifStartSec === null && <p className="text-xs text-red-500 mt-1.5">{pickText(TEXT.gifStartError, lang)}</p>}
                      </div>
                      <div>
                        <label htmlFor="gif-duration" className="block text-sm font-medium text-slate-700 mb-1.5">{pickText(TEXT.gifDuration, lang)}</label>
                        <input
                          id="gif-duration"
                          type="text"
                          autoComplete="off"
                          inputMode="decimal"
                          value={gifDuration}
                          onChange={(e) => setGifDuration(e.target.value)}
                          aria-invalid={gifDurationSec === null}
                          aria-describedby="gif-hint"
                          className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                        />
                        {gifDurationSec === null && <p className="text-xs text-red-500 mt-1.5">{pickText(gifDurationError, lang)}</p>}
                        <p id="gif-hint" className="text-xs text-slate-400 mt-1.5">{pickText(TEXT.gifHint, lang)}</p>
                      </div>
                    </div>
                  )}

                  {effectiveFormat !== "gif" && (isBitrateMode(effectiveFormat) ? (
                    // 位元率模式（AVI/WMV）：品質 + 最大寬度是「連動」的一組設定，
                    // 用一個框把兩者包在一起，並清楚標出「這是位元率模式」，
                    // 跟下面 CRF 模式的獨立品質滑桿在視覺上做出區隔。
                    <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4 space-y-5">
                      <p className="text-xs font-medium text-amber-700 flex items-center gap-1.5">
                        <Settings2 className="w-3.5 h-3.5" />
                        {t("位元率模式", "Bitrate Mode")}
                      </p>

                      <div>
                        <QualityLevelPicker value={qualityLevel} onChange={setQualityLevel} label={TEXT.qualityLabel} />
                        <p className="text-xs text-slate-500 mt-1.5">
                          {t(
                            "這個格式沒有「固定畫質」模式，只能靠位元率控制，而位元率會直接依下面的解析度換算，兩者請一起設定。",
                            "This format has no fixed-quality mode — only bitrate control, which is calculated directly from the resolution below. Set both together."
                          )}
                        </p>
                      </div>

                      <div>
                        <label htmlFor="max-width" className="block text-sm font-medium text-slate-700 mb-1.5">{t("輸出解析度上限 (選填)", "Max Output Resolution (optional)")}</label>
                        <ResolutionPresetButtons maxWidth={maxWidth} onChange={setMaxWidth} />
                        <input
                          id="max-width"
                          type="text"
                          autoComplete="off"
                          inputMode="numeric"
                          aria-invalid={maxWidthPx === null}
                          placeholder={t("或自行輸入寬度(px)", "Or enter a custom width (px)")}
                          value={maxWidth}
                          onChange={(e) => setMaxWidth(e.target.value)}
                          className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                        />
                        {maxWidthPx === null && <p className="text-xs text-red-500 mt-1.5">{pickText(MAX_WIDTH_ERROR, lang)}</p>}
                        <p className="text-xs text-slate-500 mt-1.5">
                          {t(
                            "解析度越高，同樣的品質設定會換算出越高的位元率、檔案越大——縮小解析度是控制檔案大小最有效的方式。",
                            "Higher resolution means a higher calculated bitrate at the same quality setting, and a larger file — lowering resolution is the most effective way to control file size."
                          )}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          {t(
                            "只能縮小，不會放大原影片；選擇比原始解析度更高的選項，會維持原始解析度。",
                            "Only shrinks — never enlarges the original; choosing a resolution higher than the source keeps the original resolution."
                          )}
                        </p>
                      </div>
                    </div>
                  ) : (
                    // CRF 模式（MP4/WebM/MOV）：品質、最大寬度互不影響，各自獨立設定即可
                    <>
                      <div>
                        <QualityLevelPicker
                          value={qualityLevel}
                          onChange={setQualityLevel}
                          label={TEXT.qualityLabel}
                          disabled={usesTargetSize}
                          disabledNote={TEXT.autoQuality}
                        />
                        <p className="text-xs text-slate-400 mt-1.5">{pickText(TEXT.qualityHint, lang)}</p>
                      </div>

                      <div>
                        <label htmlFor="max-width" className="block text-sm font-medium text-slate-700 mb-1.5">{t("輸出解析度上限 (選填)", "Max Output Resolution (optional)")}</label>
                        <ResolutionPresetButtons maxWidth={maxWidth} onChange={setMaxWidth} />
                        <input
                          id="max-width"
                          type="text"
                          autoComplete="off"
                          inputMode="numeric"
                          aria-invalid={maxWidthPx === null}
                          placeholder={t("或自行輸入寬度(px)", "Or enter a custom width (px)")}
                          value={maxWidth}
                          onChange={(e) => setMaxWidth(e.target.value)}
                          className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                        />
                        {maxWidthPx === null && <p className="text-xs text-red-500 mt-1.5">{pickText(MAX_WIDTH_ERROR, lang)}</p>}
                        <p className="text-xs text-slate-400 mt-1.5">
                          {t(
                            "只能縮小，不會放大原影片；選擇比原始解析度更高的選項，會維持原始解析度。",
                            "Only shrinks — never enlarges the original; choosing a resolution higher than the source keeps the original resolution."
                          )}
                        </p>
                      </div>
                    </>
                  ))}
                </div>
              </div>
            </div>

            <div className="order-1 lg:order-2 lg:col-span-2 space-y-6">
              <UploadDropzone
                title={t("點擊或拖曳影片至此", "Click or drag videos here")}
                accept="video/*"
                onFiles={handleFiles}
              >
                <p className="text-sm text-slate-500">
                  {t("可上傳 MP4、MOV、WebM、AVI、MKV、WMV，轉檔可能需要一些時間", "Upload MP4, MOV, WebM, AVI, MKV, or WMV — conversion may take a while")}
                  {maxFileSizeMB !== null && t(`，單檔最大 ${maxFileSizeMB} MB`, `, up to ${maxFileSizeMB} MB per file`)}
                </p>
                <p className="text-xs text-slate-400 mt-1">{t("可轉出 MP4、WebM、MOV、AVI、WMV、GIF（在「輸出格式」選擇）", "Convert to MP4, WebM, MOV, AVI, WMV, or GIF (choose under \"Output Format\")")}</p>
              </UploadDropzone>

              <div className="space-y-2">
                <FileRetentionNote tool="video" />
                <ScenarioJumpLink tool="video" />
              </div>

              {files.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="px-5 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
                    <h3 className="font-medium text-slate-900">
                      {t(`已選擇 ${files.length} 個檔案`, `${files.length} files selected`)}
                    </h3>
                    {/* 三個按鈕包在同一個 div：外層是 justify-between，
                        之前三個按鈕各自是一個子元素，「全部處理」會被推到標題列正中間 */}
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <Button variant="outline" size="sm" onClick={processAll} disabled={isProcessingAll}>
                        <Settings2 className="w-4 h-4 mr-2" />
                        {t("全部處理", "Process All")}
                      </Button>
                      <Button size="sm" onClick={() => {
                        trackDownloadClick("video", "all");
                        downloadAll(downloadItems);
                      }} disabled={downloadItems.length === 0 || isPackaging}>
                        <Download className="w-4 h-4 mr-2" />
                        {downloadAllLabel}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={clearAll}
                        className="text-red-500 border-red-200 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        {t("全部刪除", "Clear All")}
                      </Button>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {files.map((file) => (
                      <div key={file.id} className="p-4 flex flex-col sm:flex-row items-center gap-4 hover:bg-slate-50 transition-colors">
                        <div className="w-12 h-12 shrink-0 bg-indigo-50 rounded-lg flex items-center justify-center">
                          <Video className="w-5 h-5 text-indigo-600" />
                        </div>

                        <div className="flex-grow min-w-0 flex flex-col items-center sm:items-start text-center sm:text-left w-full">
                          <p className="font-medium text-slate-900 truncate w-full mb-1" title={file.file.name}>
                            {file.file.name}
                          </p>
                          {file.status === "done" && getOutputFilename(file) && (
                            <p className="text-xs text-indigo-600 truncate w-full mb-1 flex items-center gap-1">
                              <Download className="w-3 h-3 shrink-0" />
                              {getOutputFilename(file)}
                            </p>
                          )}
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-slate-500">{formatFileSize(file.originalSize)}</span>
                            {file.outputSize && (
                              <>
                                <span className="text-slate-300">→</span>
                                <span className="text-indigo-600 font-medium">
                                  {formatFileSize(file.outputSize)}
                                  <span className={`${sizeChangeClass(file)} ml-1`}>({formatSizeChange(file.originalSize, file.outputSize)})</span>
                                </span>
                              </>
                            )}
                          </div>
                          <ResultNote file={file} lang={lang} />
                          {file.status === "done" && (
                            <SizeGrowthNote
                              tool="video"
                              format={file.format}
                              originalSize={file.originalSize}
                              outputSize={file.outputSize}
                              usedTargetSize={Boolean(file.outputWidth)}
                              lang={lang}
                            />
                          )}
                          {file.status === "error" && file.errorMessage && (
                            <p className="text-xs text-red-500 mt-1">{file.errorMessage}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-center mt-2 sm:mt-0">
                          {file.status === "pending" && (
                            <>
                              <span className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-xs font-medium border border-slate-200">
                                {t("等待中", "Pending")}
                              </span>
                              <Button size="sm" variant="outline" onClick={() => processFile(file.id)} className="shrink-0">
                                <Settings2 className="w-3.5 h-3.5 mr-1.5" />
                                {t("處理", "Process")}
                              </Button>
                            </>
                          )}
                          {file.status === "processing" && (
                            <span className="px-2 py-1 bg-indigo-50 text-indigo-600 rounded text-xs font-medium border border-indigo-100 animate-pulse">
                              {t("處理中...", "Processing...")}
                            </span>
                          )}
                          {file.status === "error" && (
                            <>
                              <span className="px-2 py-1 bg-red-50 text-red-600 rounded text-xs font-medium flex items-center border border-red-100">
                                <AlertCircle className="w-3 h-3 mr-1" />
                                {t("失敗", "Error")}
                              </span>
                              <Button size="sm" variant="outline" onClick={() => processFile(file.id)} className="shrink-0">
                                <Settings2 className="w-3.5 h-3.5 mr-1.5" />
                                {t("重試", "Retry")}
                              </Button>
                            </>
                          )}
                          {file.status === "done" && (
                            <>
                              {file.previewUrl && file.format === "gif" && (
                                <img
                                  src={file.previewUrl}
                                  alt={t("GIF 預覽", "GIF preview")}
                                  className="h-16 w-28 rounded-md bg-slate-100 object-contain shrink-0"
                                />
                              )}
                              {file.previewUrl && file.format !== "gif" && (
                                <video
                                  controls
                                  src={file.previewUrl}
                                  preload="none"
                                  className="h-16 w-28 rounded-md bg-black shrink-0"
                                />
                              )}
                              <Button size="sm" onClick={() => {
                                trackDownloadClick("video", "single");
                                downloadFile(file.id);
                              }} className="shrink-0 bg-indigo-600 hover:bg-indigo-700 shadow-sm">
                                <Download className="w-4 h-4 mr-1.5" />
                                {t("下載", "Download")}
                              </Button>
                            </>
                          )}

                          <button
                            aria-label={t(`移除 ${file.file.name}`, `Remove ${file.file.name}`)}
                            onClick={() => removeFile(file.id)}
                            className="p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 rounded-md transition-colors"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <ScenarioPresets
            tool="video"
            scenarios={videoScenarios}
            linkedScenarioId={linkedScenarioId}
            currentPreset={{ outputFormat: effectiveFormat, qualityLevel, maxWidth, targetSizeKB: targetSizeKB || 0 }}
            describePreset={(preset, lang) => describeVideoPreset(preset, lang)}
            onApply={(preset) => {
              setOutputFormat(preset.outputFormat);
              setQualityLevel(preset.qualityLevel);
              setMaxWidth(preset.maxWidth);
              // 沒有指定大小的情境也要清空，否則會沿用使用者之前填的數字，輸出變成 MP4
              setTargetSize(splitTargetSize(preset.targetSizeKB).value);
            }}
          />

          <ToolFaq tool="video" />
        </div>
      </main>

      <Footer />
    </div>
  );
}
