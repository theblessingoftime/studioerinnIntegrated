import { useState, useCallback, useRef, useEffect } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import {
  Upload,
  ImageDown,
  Download,
  X,
  ChevronRight,
  Settings2,
  AlertCircle,
  FileImage,
  Trash2,
} from "lucide-react";
import { Link, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { convertMedia, formatFileSize, formatSizeChange, getMediaErrorMessage, triggerDownload } from "@/lib/mediaApi";
import { useImageDownloadAll, type ImageDownloadItem } from "@/hooks/useImageDownloadAll";
import { useProcessAll } from "@/hooks/useProcessAll";
import { ScenarioJumpLink, ScenarioPresets, describeImagePreset, getWorkspaceId } from "@/components/ScenarioPresets";
import { ManualSaveDialog } from "@/components/ManualSaveDialog";
import { UploadDropzone } from "@/components/UploadDropzone";
import { FileRetentionNote } from "@/components/FileRetentionNote";
import { ToolFaq } from "@/components/ToolFaq";
import { QualityLevelPicker } from "@/components/QualityLevelPicker";
import { SizeGrowthNote } from "@/components/SizeGrowthNote";
import { imageScenarios } from "@/lib/scenarios";
import { getFailReason, trackDownloadClick, trackEvent } from "@/lib/analytics";
import { readScenarioId, readTargetSize } from "@/lib/toolLinks";
import { canShareFiles, isInAppBrowser, shareImages } from "@/lib/saveImage";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { LocalImageError, canEncodeWebp, processImageLocally, type LocalImageErrorCode } from "@/lib/localImage";
import { MAX_WIDTH_ERROR, parseMaxWidth } from "@/lib/maxWidth";
import { TARGET_SIZE_ERROR, parseTargetSizeKB, splitTargetSize, type TargetSizeUnit } from "@/lib/targetSize";
import { DEFAULT_QUALITY_LEVEL, PNG_LEVEL_LABELS, getImageQuality, getPngColors, type QualityLevelKey } from "@/lib/qualityLevels";

type OutputFormat = "webp" | "jpeg" | "png";

const TEXT = {
  targetSize: { zh: "目標檔案大小 (選填)", en: "Target File Size (optional)" },
  targetPlaceholder: { zh: "例如: 5", en: "e.g., 5" },
  targetUnit: { zh: "檔案大小單位", en: "File size unit" },
  targetHint: {
    zh: "網站規定「5MB 以下」時，填 5 MB 就會自動壓到上限以內。畫質由系統決定，輸出固定為 JPEG；目標很小時，會同時縮小圖片尺寸。",
    en: "If a site says \"under 5MB\", enter 5 MB and the image is compressed to fit. Quality is chosen for you and the output is always JPEG. For very small targets, the dimensions are reduced too.",
  },
  autoQuality: { zh: "自動", en: "Auto" },
  qualityLabel: { zh: "圖片品質", en: "Quality" },
  jpegHint: {
    zh: "幾乎所有網站和表單都能用。透明背景會變成白色。",
    en: "Works on almost every site and form. Transparent areas become white.",
  },
  webpHint: { zh: "檔案比較小，但有些網站和表單不接受。", en: "Smaller files, but some sites and forms don't accept it." },
  webpUploadHint: {
    zh: "這個瀏覽器不能直接轉成 WebP，需要上傳到伺服器處理。選 JPEG 就不用上傳。",
    en: "This browser can't create WebP files, so they need to be uploaded. Choose JPEG to keep photos on your device.",
  },
  pngHint: {
    zh: "可以保留透明背景。「高畫質（無損）」完全不改顏色，檔案較大；其他等級會減少顏色，截圖、圖示通常看不出差別，檔案小很多。照片想縮小請選 JPEG。",
    en: "Keeps transparency. High (lossless) keeps every color but files are larger; other levels reduce colors, which is usually unnoticeable for screenshots and icons and makes files much smaller. For photos, choose JPEG.",
  },
  inAppHint: {
    zh: "按「下載」後，在跳出的選單選「儲存影像」，就會存到手機的照片。",
    en: "After tapping Download, choose Save Image in the menu to save it to your photos.",
  },
  needsUpload: { zh: "需要上傳", en: "Needs upload" },
  upload: { zh: "上傳處理", en: "Upload" },
  afterUpload: {
    zh: "同意的話按「上傳處理」，原始檔轉完就會刪除。",
    en: "If that's OK, click Upload. The original is deleted right after conversion.",
  },
  heicPixelLimit: {
    zh: "這張 HEIC 照片解析度太大（超過 3,000 萬像素），無法處理。請先在手機上轉成 JPG，或換一張較小的照片",
    en: "This HEIC photo is too large (over 30 megapixels) to process. Convert it to JPG on your phone first, or use a smaller photo.",
  },
  pixelLimit: {
    zh: "圖片解析度太大（超過 5,000 萬像素），請換一張較小的圖片",
    en: "This image is too large (over 50 megapixels). Please use a smaller one.",
  },
  targetUnreachable: {
    zh: "這張圖片壓不到指定的大小，請把目標檔案大小調高一點",
    en: "This image can't be compressed to that size. Try a larger target.",
  },
  decodeFailed: {
    zh: "打不開這張圖片，請確認檔案沒有損壞，而且是 JPG、PNG、WebP 或 HEIC",
    en: "Couldn't open this image. Make sure the file isn't damaged and is a JPG, PNG, WebP, or HEIC.",
  },
  localFailed: { zh: "圖片處理失敗，請再試一次", en: "Couldn't process this image. Please try again." },
} satisfies Record<string, LocalizedText>;

// 瀏覽器處理不了、但上傳到伺服器可以處理的原因。不在這份清單裡的錯誤，上傳也沒有用
const UPLOAD_REASONS: Partial<Record<LocalImageErrorCode, LocalizedText>> = {
  HEIC_UNSUPPORTED: {
    zh: "這台裝置沒辦法在瀏覽器裡打開這張 HEIC 照片（可能是瀏覽器太舊或記憶體不夠），要上傳到伺服器才能處理。",
    en: "This device couldn't open this HEIC photo in the browser (the browser may be outdated or out of memory), so it needs to be uploaded to our server.",
  },
  TOO_LARGE: {
    zh: "這張圖片太大，這台裝置處理不了，要上傳到伺服器才能處理。",
    en: "This image is too large for this device. It needs to be uploaded to our server.",
  },
  // aws-v6.16.1：等超過 60 秒（多半是記憶體不夠），伺服器可以處理，跟 TOO_LARGE 一樣先問
  TIMEOUT: {
    zh: "這張圖片在這台裝置處理太久沒有完成（可能是記憶體不夠），可以上傳到伺服器處理，或重新整理頁面再試。",
    en: "This image took too long to process on this device (it may be low on memory). You can upload it to our server, or reload the page and try again.",
  },
  FORMAT_UNSUPPORTED: {
    zh: "這個瀏覽器不能直接轉成 WebP。改選 JPEG 再按「全部處理」，就不用上傳。",
    en: "This browser can't create WebP files. Choose JPEG and click Process All to avoid uploading.",
  },
};

// 瀏覽器（除了 Safari）大多無法原生解碼顯示 HEIC/HEIF 圖片，
// 用副檔名判斷是不是 HEIC，是的話縮圖改顯示佔位圖示，避免破圖。
function isHeicFile(file: File) {
  return /\.(heic|heif)$/i.test(file.name);
}

interface ImageFile {
  id: string;
  file: File;
  originalUrl: string;
  originalSize: number;
  compressedUrl?: string;
  compressedSize?: number;
  downloadUrl?: string;
  // 在瀏覽器裡處理完的檔案；後端處理的沒有這個欄位
  resultBlob?: Blob;
  format?: string;
  qualityUsed?: number;
  outputWidth?: number;
  outputHeight?: number;
  status: "pending" | "processing" | "done" | "error" | "needsUpload";
  // status 是 needsUpload 時才有值
  uploadReason?: LocalImageErrorCode;
  errorMessage?: string;
}

// 轉檔完成後，組出「使用者實際會下載到的檔名」，顯示在畫面上，
// 讓使用者不用點下載就能先知道自己會拿到哪個格式的檔案。
function getOutputFilename(img: ImageFile): string | null {
  if (!img.format) return null;
  const ext = img.format === "jpeg" ? "jpg" : img.format;
  const baseName = img.file.name.substring(0, img.file.name.lastIndexOf(".")) || img.file.name;
  return `${baseName}-compressed.${ext}`;
}

// 「全部處理」要處理的圖片。因為格式而卡住的也算：使用者可能已經改選 JPEG 了
function isWaiting(img: ImageFile) {
  if (img.status === "needsUpload") {
    return img.uploadReason === "FORMAT_UNSUPPORTED";
  }
  return img.status === "pending" || img.status === "error";
}

function needsUpload(img: ImageFile) {
  return img.status === "needsUpload";
}

function releaseImageUrls(img: ImageFile) {
  URL.revokeObjectURL(img.originalUrl);
  if (img.downloadUrl && img.downloadUrl.startsWith("blob:")) {
    URL.revokeObjectURL(img.downloadUrl);
  }
}

// 品質由程式決定時，列表上多顯示「實際用的品質與尺寸」
function OutputDetail({ img, lang }: { img: ImageFile; lang: string }) {
  if (!img.qualityUsed || !img.outputWidth || !img.outputHeight) {
    return null;
  }
  const dimensions = `${img.outputWidth} × ${img.outputHeight}`;
  const detail: LocalizedText = {
    zh: `品質 ${img.qualityUsed} · ${dimensions} 像素`,
    en: `Quality ${img.qualityUsed} · ${dimensions} px`,
  };
  return <p className="text-xs text-slate-500 mt-1">{pickText(detail, lang)}</p>;
}

// 瀏覽器處理不了時，說明原因，請使用者決定要不要上傳
function UploadQuestion({ img, lang }: { img: ImageFile; lang: string }) {
  if (img.status !== "needsUpload" || !img.uploadReason) {
    return null;
  }
  const reason = UPLOAD_REASONS[img.uploadReason];
  if (!reason) {
    return null;
  }
  return (
    <p className="text-xs text-amber-700 mt-1">
      {pickText(reason, lang)} {pickText(TEXT.afterUpload, lang)}
      {img.errorMessage && <span className="block text-red-500 mt-1">{img.errorMessage}</span>}
    </p>
  );
}

// 變小是綠色；變大（例如 HEIC 轉 JPEG）用橘色，提醒使用者檔案沒有變小
function sizeChangeClass(img: ImageFile) {
  if (img.compressedSize && img.compressedSize > img.originalSize) {
    return "text-amber-600";
  }
  return "text-emerald-600";
}

export default function ImageCompress() {
  const { t, lang } = useLanguage();
  const [images, setImages] = useState<ImageFile[]>([]);
  const [qualityLevel, setQualityLevel] = useState<QualityLevelKey>(DEFAULT_QUALITY_LEVEL);
  const quality = getImageQuality(qualityLevel);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("jpeg");
  const [maxWidth, setMaxWidth] = useState("");
  const [targetSize, setTargetSize] = useState("");
  const [targetUnit, setTargetUnit] = useState<TargetSizeUnit>("MB");
  // 從文章點進來時網址帶的設定（lib/toolLinks.ts）
  const search = useSearch();
  const [linkedScenarioId] = useState(() => readScenarioId(search));
  // 開發模式的 StrictMode 會讓 effect 跑兩次，用 ref 擋住，提示才不會跳兩次
  const targetLinkHandled = useRef(false);

  // 有填目標檔案大小時（不管有沒有填對），品質和格式就不能選
  const targetSizeKB = parseTargetSizeKB(targetSize, targetUnit);
  const usesTargetSize = targetSize.trim() !== "";
  const maxWidthPx = parseMaxWidth(maxWidth);
  // 設定填錯時的提示；沒有錯誤是 null
  let settingsError: LocalizedText | null = null;
  if (targetSizeKB === null) {
    settingsError = TARGET_SIZE_ERROR;
  } else if (maxWidthPx === null) {
    settingsError = MAX_WIDTH_ERROR;
  }
  // 使用者原本選的格式留在 outputFormat，清空目標大小後會恢復
  let effectiveFormat = outputFormat;
  if (usesTargetSize) {
    effectiveFormat = "jpeg";
  }

  const [supportsWebp] = useState(canEncodeWebp);
  const [isInApp] = useState(() => isInAppBrowser());
  const [showShareHint] = useState(() => isInAppBrowser() && canShareFiles());
  // App 內建瀏覽器不能用分享選單時，要請使用者長按儲存的那張圖
  const [manualSaveUrl, setManualSaveUrl] = useState<string | null>(null);

  // 網址帶 ?target=500KB：進頁面時填入目標檔案大小，只做一次，之後使用者可以自己改
  useEffect(() => {
    if (targetLinkHandled.current) {
      return;
    }
    targetLinkHandled.current = true;
    const target = readTargetSize(search);
    if (!target) {
      return;
    }
    setTargetSize(target.value);
    setTargetUnit(target.unit);
    toast.success(
      pickText({ zh: `已填入目標檔案大小 ${target.value} ${target.unit}`, en: `Target file size set to ${target.value} ${target.unit}` }, lang)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 離開頁面時釋放圖片占用的記憶體
  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  useEffect(() => {
    return () => imagesRef.current.forEach(releaseImageUrls);
  }, []);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files) return;
      const newImages: ImageFile[] = Array.from(files)
        .filter((file) => file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name))
        .map((file) => ({
          id: Math.random().toString(36).substring(7),
          file,
          originalUrl: URL.createObjectURL(file),
          originalSize: file.size,
          status: "pending",
        }));
      if (newImages.length === 0) {
        toast.error(t("請上傳圖片檔案", "Please upload image files"));
        return;
      }
      setImages((prev) => [...prev, ...newImages]);
    },
    [t]
  );

  const updateImage = useCallback((id: string, changes: Partial<ImageFile>) => {
    setImages((prev) =>
      prev.map((img) => {
        if (img.id !== id) {
          return img;
        }
        return { ...img, ...changes };
      })
    );
  }, []);

  const failImage = useCallback(
    (id: string, message: string) => {
      updateImage(id, { status: "error", errorMessage: message });
      toast.error(message);
    },
    [updateImage]
  );

  // 在瀏覽器裡處理，圖片不會離開使用者的裝置
  const processImage = useCallback(
    async (id: string) => {
      const imgData = images.find((i) => i.id === id);
      if (!imgData) return;
      if (targetSizeKB === null || maxWidthPx === null) {
        toast.error(pickText(settingsError || TARGET_SIZE_ERROR, lang));
        return;
      }

      updateImage(id, { status: "processing", uploadReason: undefined, errorMessage: undefined });
      trackEvent("convert_start", { tool: "image", output_format: effectiveFormat });
      try {
        const result = await processImageLocally(imgData.file, {
          format: effectiveFormat,
          quality,
          maxWidth: maxWidthPx,
          targetSizeKB,
          pngColors: getPngColors(qualityLevel),
        });
        const url = URL.createObjectURL(result.blob);
        updateImage(id, {
          compressedUrl: url,
          downloadUrl: url,
          resultBlob: result.blob,
          compressedSize: result.blob.size,
          format: result.format,
          qualityUsed: result.qualityUsed || undefined,
          outputWidth: result.width,
          outputHeight: result.height,
          status: "done",
        });
        // 只送工具與輸出格式，不送檔名（見 lib/analytics.ts 的說明）
        trackEvent("convert_success", { tool: "image", output_format: result.format });
      } catch (err) {
        let code: LocalImageErrorCode | null = null;
        if (err instanceof LocalImageError) {
          code = err.code;
        }
        if (code && UPLOAD_REASONS[code]) {
          // 不自動上傳：要不要把圖片交給伺服器，由使用者決定
          updateImage(id, { status: "needsUpload", uploadReason: code });
          trackEvent("upload_needed", { tool: "image", fail_reason: code });
          return;
        }
        trackEvent("convert_fail", { tool: "image", output_format: effectiveFormat, fail_reason: code || "unknown" });
        if (code === "HEIC_PIXEL_LIMIT") {
          failImage(id, pickText(TEXT.heicPixelLimit, lang));
          return;
        }
        if (code === "PIXEL_LIMIT") {
          failImage(id, pickText(TEXT.pixelLimit, lang));
          return;
        }
        if (code === "DECODE_FAILED") {
          failImage(id, pickText(TEXT.decodeFailed, lang));
          return;
        }
        if (code === "TARGET_UNREACHABLE") {
          failImage(id, pickText(TEXT.targetUnreachable, lang));
          return;
        }
        console.error("[localImage]", err);
        failImage(id, pickText(TEXT.localFailed, lang));
      }
    },
    [images, quality, qualityLevel, effectiveFormat, maxWidthPx, targetSizeKB, settingsError, lang, updateImage, failImage]
  );

  // 上傳到伺服器處理。只有使用者自己按下「上傳處理」才會執行
  const uploadImage = useCallback(
    async (id: string) => {
      const imgData = images.find((i) => i.id === id);
      if (!imgData) return;
      if (targetSizeKB === null || maxWidthPx === null) {
        toast.error(pickText(settingsError || TARGET_SIZE_ERROR, lang));
        return;
      }

      updateImage(id, { status: "processing" });
      trackEvent("convert_start", { tool: "image", output_format: effectiveFormat });
      try {
        const result = await convertMedia("/images/process", "image", imgData.file, {
          format: effectiveFormat,
          quality,
          maxWidth: maxWidthPx || undefined,
          targetSizeKB: targetSizeKB || undefined,
        });
        updateImage(id, {
          compressedUrl: result.previewUrl,
          downloadUrl: result.downloadUrl,
          compressedSize: result.outputSize,
          format: result.format,
          qualityUsed: result.qualityUsed,
          outputWidth: result.outputWidth,
          outputHeight: result.outputHeight,
          uploadReason: undefined,
          status: "done",
        });
        trackEvent("convert_success", { tool: "image", output_format: result.format });
      } catch (err) {
        const message = getMediaErrorMessage(err, t, t("伺服器處理失敗", "Server processing failed"));
        // 回到「需要上傳」，不能變成「失敗」：失敗的重試會走瀏覽器處理，一定又打不開
        updateImage(id, { status: "needsUpload", errorMessage: message });
        trackEvent("convert_fail", { tool: "image", output_format: effectiveFormat, fail_reason: getFailReason(err) });
        toast.error(message);
      }
    },
    [images, quality, effectiveFormat, maxWidthPx, targetSizeKB, settingsError, lang, t, updateImage]
  );

  const { processAll: processWaitingImages, isProcessingAll } = useProcessAll(images, processImage, isWaiting);
  const { processAll: uploadAll, isProcessingAll: isUploadingAll } = useProcessAll(images, uploadImage, needsUpload);
  const uploadCount = images.filter(needsUpload).length;
  const uploadAllLabel: LocalizedText = { zh: `上傳處理 ${uploadCount} 張`, en: `Upload ${uploadCount} images` };

  // 設定填錯時先提示一次，不要讓每張圖片各跳一次錯誤
  const processAll = () => {
    if (settingsError) {
      toast.error(pickText(settingsError, lang));
      return;
    }
    processWaitingImages();
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const filtered = prev.filter((i) => i.id !== id);
      const removed = prev.find((i) => i.id === id);
      if (removed) releaseImageUrls(removed);
      return filtered;
    });
  };

  const clearAll = () => {
    images.forEach(releaseImageUrls);
    setImages([]);
  };

  // 檔名用「轉檔當時」的格式（img.format），不是畫面上目前選的格式：
  // 之前用 outputFormat，轉完 WebP 再把選單改成 PNG，下載下來的 WebP 檔會被取名成 .png
  // 單張的「下載」按鈕。「全部下載」只有一張時也會呼叫 downloadImage，所以事件不記在 downloadImage 裡
  const handleDownloadClick = (id: string) => {
    const imgData = images.find((i) => i.id === id);
    if (imgData && isInApp && imgData.resultBlob) {
      trackDownloadClick("image", "share");
    } else {
      trackDownloadClick("image", "single");
    }
    downloadImage(id);
  };

  const downloadImage = async (id: string) => {
    const imgData = images.find((i) => i.id === id);
    if (!imgData || imgData.status !== "done" || !imgData.downloadUrl) return;
    const name = getOutputFilename(imgData);
    if (!name) return;
    // 後端處理的圖片是一般的下載網址，App 內建瀏覽器也能下載，不用走分享選單
    if (isInApp && imgData.resultBlob) {
      const file = new File([imgData.resultBlob], name, { type: imgData.resultBlob.type });
      if ((await shareImages([file])) === "unavailable") {
        setManualSaveUrl(imgData.downloadUrl);
      }
      return;
    }
    triggerDownload(imgData.downloadUrl, name);
  };

  // 「全部下載」：已完成的檔案，用跟單檔下載同一套檔名（getOutputFilename）
  const { downloadAll, isPackaging } = useImageDownloadAll();
  const downloadItems: ImageDownloadItem[] = [];
  images.forEach((img) => {
    const name = getOutputFilename(img);
    if (img.status === "done" && img.downloadUrl && name) {
      downloadItems.push({ id: img.id, downloadUrl: img.downloadUrl, name, blob: img.resultBlob || null });
    }
  });
  const saveAll = () => {
    // App 內建瀏覽器會改用分享選單（hooks/useImageDownloadAll.ts）
    if (isInApp) {
      trackDownloadClick("image", "share");
    } else {
      trackDownloadClick("image", "all");
    }
    // 只有一張就跟單張下載一樣，不用打包
    if (downloadItems.length === 1) {
      downloadImage(downloadItems[0].id);
      return;
    }
    downloadAll(downloadItems);
  };
  let downloadAllLabel = t(`全部下載（${downloadItems.length}）`, `Download All (${downloadItems.length})`);
  if (isPackaging) {
    downloadAllLabel = t("打包中…", "Packaging…");
  }

  // 有填目標大小時品質由程式決定。
  // PNG 從 v6.9.0 起也能選等級（高畫質＝無損，其他等級減色），見 lib/qualityLevels.ts
  let qualityDisabledNote: LocalizedText | undefined = undefined;
  if (usesTargetSize) {
    qualityDisabledNote = TEXT.autoQuality;
  }
  let qualityLabelOverrides: typeof PNG_LEVEL_LABELS | undefined = undefined;
  if (effectiveFormat === "png") {
    qualityLabelOverrides = PNG_LEVEL_LABELS;
  }

  let formatHint: LocalizedText = TEXT.jpegHint;
  if (effectiveFormat === "png") {
    formatHint = TEXT.pngHint;
  } else if (effectiveFormat === "webp") {
    formatHint = TEXT.webpHint;
    if (!supportsWebp) {
      formatHint = TEXT.webpUploadHint;
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center space-x-2 text-sm text-slate-400 mb-6">
            <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-slate-600 font-medium">{t("圖片壓縮與轉換", "Image Compress")}</span>
          </div>

          <div className="flex flex-col md:flex-row gap-6 mb-8 items-start">
            <div className="w-12 h-12 shrink-0 bg-indigo-50 rounded-xl flex items-center justify-center">
              <ImageDown className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">{t("圖片壓縮與轉換", "Image Compress & Convert")}</h1>
              <p className="text-slate-500">
                {t("把圖片壓小或轉換格式。照片在你的裝置上處理，不用上傳。", "Shrink or convert images right on your device, with no upload.")}
              </p>
            </div>
          </div>

          {/* 手機：上傳框排在設定前面（order）；電腦：維持左邊設定、右邊上傳 */}
          <div id={getWorkspaceId("image")} className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="order-2 lg:order-1 lg:col-span-1 space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center space-x-2 mb-5">
                  <Settings2 className="w-5 h-5 text-slate-400" />
                  <h2 className="font-semibold text-slate-900">{t("壓縮設定", "Settings")}</h2>
                </div>

                <div className="space-y-6">
                  <div>
                    <label htmlFor="target-size" className="block text-sm font-medium text-slate-700 mb-1.5">
                      {pickText(TEXT.targetSize, lang)}
                    </label>
                    <div className="flex gap-2">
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
                      <select
                        aria-label={pickText(TEXT.targetUnit, lang)}
                        value={targetUnit}
                        onChange={(e) => setTargetUnit(e.target.value as TargetSizeUnit)}
                        className="h-9 shrink-0 rounded-md border border-slate-200 bg-transparent px-2 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                      >
                        <option value="MB">MB</option>
                        <option value="KB">KB</option>
                      </select>
                    </div>
                    {targetSizeKB === null && (
                      <p className="text-xs text-red-500 mt-1.5">{pickText(TARGET_SIZE_ERROR, lang)}</p>
                    )}
                    <p id="target-size-hint" className="text-xs text-slate-400 mt-1.5">
                      {pickText(TEXT.targetHint, lang)}
                    </p>
                  </div>

                  <QualityLevelPicker
                    value={qualityLevel}
                    onChange={setQualityLevel}
                    label={TEXT.qualityLabel}
                    disabled={qualityDisabledNote !== undefined}
                    disabledNote={qualityDisabledNote}
                    labelOverrides={qualityLabelOverrides}
                  />

                  <div>
                    <label htmlFor="output-format" className="block text-sm font-medium text-slate-700 mb-1.5">{t("輸出格式", "Output Format")}</label>
                    <select
                      id="output-format"
                      value={effectiveFormat}
                      onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
                      disabled={usesTargetSize}
                      className="disabled:opacity-50 flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                    >
                      <option value="jpeg">JPEG</option>
                      <option value="webp">WebP</option>
                      <option value="png">PNG</option>
                    </select>
                    <p className="text-xs text-slate-400 mt-1.5">{pickText(formatHint, lang)}</p>
                  </div>

                  <div>
                    <label htmlFor="max-width" className="block text-sm font-medium text-slate-700 mb-1.5">{t("最大寬度 (選填)", "Max Width (optional)")}</label>
                    <input
                      id="max-width"
                      type="text"
                      autoComplete="off"
                      inputMode="numeric"
                      aria-invalid={maxWidthPx === null}
                      placeholder={t("例如: 1920", "e.g., 1920")}
                      value={maxWidth}
                      onChange={(e) => setMaxWidth(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                    />
                    {maxWidthPx === null && (
                      <p className="text-xs text-red-500 mt-1.5">{pickText(MAX_WIDTH_ERROR, lang)}</p>
                    )}
                    <p className="text-xs text-slate-400 mt-1.5">
                      {t(
                        "只能縮小，不會放大原圖；設定的數字比原圖寬時不會有效果。畫質也受限於原圖本身，壓縮品質無法還原成比原圖更清晰的細節。",
                        "Only shrinks — never enlarges the original; a value larger than the source width has no effect. Quality is also capped by the source image itself; compression can't restore detail the original never had."
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="order-1 lg:order-2 lg:col-span-2 space-y-6">
              <UploadDropzone
                title={t("點擊或拖曳圖片至此", "Click or drag images here")}
                accept="image/*,.heic,.heif"
                onFiles={handleFiles}
              >
                <p className="text-sm text-slate-500">
                  {t("支援 JPG, PNG, WebP, HEIC 格式", "Supports JPG, PNG, WebP, HEIC")}
                </p>
              </UploadDropzone>

              <div className="space-y-2">
                <FileRetentionNote tool="image" />
                <ScenarioJumpLink tool="image" />
              </div>

              {images.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="px-5 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
                    <h3 className="font-medium text-slate-900">
                      {t(`已選擇 ${images.length} 張圖片`, `${images.length} images selected`)}
                    </h3>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <Button variant="outline" size="sm" onClick={processAll} disabled={isProcessingAll}>
                        <Settings2 className="w-4 h-4 mr-2" />
                        {t("全部處理", "Process All")}
                      </Button>
                      {uploadCount > 1 && (
                        <Button variant="outline" size="sm" onClick={uploadAll} disabled={isUploadingAll || isProcessingAll}>
                          <Upload className="w-4 h-4 mr-2" />
                          {pickText(uploadAllLabel, lang)}
                        </Button>
                      )}
                      <Button size="sm" onClick={saveAll} disabled={downloadItems.length === 0 || isPackaging}>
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

                  {showShareHint && downloadItems.length > 0 && (
                    <p className="px-5 py-3 text-sm text-slate-600 bg-indigo-50/60">{pickText(TEXT.inAppHint, lang)}</p>
                  )}

                  <div className="divide-y divide-slate-100">
                    {images.map((img) => (
                      <div key={img.id} className="p-4 flex flex-col sm:flex-row items-center gap-4 hover:bg-slate-50 transition-colors">
                        <div className="w-16 h-16 shrink-0 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center">
                          {img.status === "done" && img.compressedUrl ? (
                            <img src={img.compressedUrl} alt="preview" className="w-full h-full object-cover" />
                          ) : isHeicFile(img.file) ? (
                            <div className="flex flex-col items-center justify-center text-slate-400">
                              <FileImage className="w-6 h-6" />
                              <span className="text-[9px] font-medium mt-0.5">HEIC</span>
                            </div>
                          ) : (
                            <img src={img.originalUrl} alt="preview" className="w-full h-full object-cover" />
                          )}
                        </div>

                        <div className="flex-grow min-w-0 flex flex-col items-center sm:items-start text-center sm:text-left w-full">
                          <p className="font-medium text-slate-900 truncate w-full mb-1" title={img.file.name}>
                            {img.file.name}
                          </p>
                          {img.status === "done" && getOutputFilename(img) && (
                            <p className="text-xs text-indigo-600 truncate w-full mb-1 flex items-center gap-1">
                              <Download className="w-3 h-3 shrink-0" />
                              {getOutputFilename(img)}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs">
                            <span className="text-slate-500">{formatFileSize(img.originalSize)}</span>
                            {img.compressedSize && (
                              <>
                                <span className="text-slate-300">→</span>
                                <span className="text-indigo-600 font-medium">
                                  {formatFileSize(img.compressedSize)}
                                  <span className={`${sizeChangeClass(img)} ml-1`}>
                                    ({formatSizeChange(img.originalSize, img.compressedSize)})
                                  </span>
                                </span>
                              </>
                            )}
                          </div>
                          <OutputDetail img={img} lang={lang} />
                          {img.status === "done" && (
                            <SizeGrowthNote
                              tool="image"
                              format={img.format}
                              originalSize={img.originalSize}
                              outputSize={img.compressedSize}
                              usedTargetSize={Boolean(img.qualityUsed)}
                              lang={lang}
                            />
                          )}
                          {img.status === "error" && img.errorMessage && (
                            <p className="text-xs text-red-500 mt-1">{img.errorMessage}</p>
                          )}
                          <UploadQuestion img={img} lang={lang} />
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto sm:shrink-0 justify-center sm:justify-end mt-2 sm:mt-0">
                          {img.status === "pending" && (
                            <>
                              <span className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-xs font-medium border border-slate-200">
                                {t("等待中", "Pending")}
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => processImage(img.id)}
                                className="shrink-0"
                              >
                                <Settings2 className="w-3.5 h-3.5 mr-1.5" />
                                {t("處理", "Process")}
                              </Button>
                            </>
                          )}
                          {img.status === "needsUpload" && (
                            <>
                              <span className="px-2 py-1 bg-amber-50 text-amber-700 whitespace-nowrap rounded text-xs font-medium border border-amber-200">
                                {pickText(TEXT.needsUpload, lang)}
                              </span>
                              <Button size="sm" variant="outline" onClick={() => uploadImage(img.id)} className="shrink-0">
                                <Upload className="w-3.5 h-3.5 mr-1.5" />
                                {pickText(TEXT.upload, lang)}
                              </Button>
                            </>
                          )}
                          {img.status === "processing" && (
                            <span className="px-2 py-1 bg-indigo-50 text-indigo-600 rounded text-xs font-medium border border-indigo-100 animate-pulse">
                              {t("處理中...", "Processing...")}
                            </span>
                          )}
                          {img.status === "error" && (
                            <>
                              <span className="px-2 py-1 bg-red-50 text-red-600 rounded text-xs font-medium flex items-center border border-red-100">
                                <AlertCircle className="w-3 h-3 mr-1" />
                                {t("失敗", "Error")}
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => processImage(img.id)}
                                className="shrink-0"
                              >
                                <Settings2 className="w-3.5 h-3.5 mr-1.5" />
                                {t("重試", "Retry")}
                              </Button>
                            </>
                          )}
                          {img.status === "done" && (
                            <Button size="sm" onClick={() => handleDownloadClick(img.id)} className="shrink-0 bg-indigo-600 hover:bg-indigo-700 shadow-sm">
                              <Download className="w-4 h-4 mr-1.5" />
                              {t("下載", "Download")}
                            </Button>
                          )}

                          <button
                            aria-label={t(`移除 ${img.file.name}`, `Remove ${img.file.name}`)}
                            onClick={() => removeImage(img.id)}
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
            tool="image"
            scenarios={imageScenarios}
            currentPreset={{ outputFormat: effectiveFormat, qualityLevel, maxWidth, targetSizeKB: targetSizeKB || 0 }}
            describePreset={(preset, lang) => describeImagePreset(preset, lang)}
            linkedScenarioId={linkedScenarioId}
            onApply={(preset) => {
              setOutputFormat(preset.outputFormat);
              setQualityLevel(preset.qualityLevel);
              setMaxWidth(preset.maxWidth);
              const target = splitTargetSize(preset.targetSizeKB);
              setTargetSize(target.value);
              setTargetUnit(target.unit);
            }}
          />

          <ToolFaq tool="image" />
        </div>
      </main>

      <ManualSaveDialog imageUrl={manualSaveUrl} onClose={() => setManualSaveUrl(null)} />

      <Footer />
    </div>
  );
}
