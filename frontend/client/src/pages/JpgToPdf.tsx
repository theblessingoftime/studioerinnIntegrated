// JPG 轉 PDF（aws-v6.11.0；v6.11.1 加上原畫質、旋轉鈕、Ctrl+V 貼上；v6.11.2 加上第二輪、縮圖顯示不出來時改用圖示）：多張圖片依順序合成一個 PDF，全部在使用者的裝置上處理。
// 流程與規則見 lib/imagesToPdf.ts；頁面配置見 lib/pdfLayout.ts。
//
// 版面跟圖片頁一樣：電腦左邊設定、右邊上傳；手機上傳框排在設定前面。
// 順序用上下箭頭調整，不做拖拉：按鈕用鍵盤、手機都好操作（UI 驗收清單），拖拉之後有需要再加。
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearch } from "wouter";
import { toast } from "sonner";
import { AlertCircle, ArrowDown, ArrowUp, CheckCircle2, ChevronRight, Download, FileImage, FileText, RotateCw, Settings2, Trash2, X } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { UploadDropzone } from "@/components/UploadDropzone";
import { FileRetentionNote } from "@/components/FileRetentionNote";
import { ToolFaq } from "@/components/ToolFaq";
import { QualityLevelPicker } from "@/components/QualityLevelPicker";
import { ScenarioJumpLink, ScenarioPresets, describePdfPreset, getWorkspaceId } from "@/components/ScenarioPresets";
import { useLanguage } from "@/contexts/LanguageContext";
import { pdfScenarios } from "@/lib/scenarios";
import { trackDownloadClick, trackEvent } from "@/lib/analytics";
import { readScenarioId, readTargetSize } from "@/lib/toolLinks";
import { canShareThese, downloadWithoutPreview, fitsShareSheet, isAppleMobile, isInAppBrowser, shareImages } from "@/lib/saveImage";
import { formatFileSize, triggerDownload } from "@/lib/mediaApi";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { MAX_PDF_IMAGES, PdfBuildError, buildPdf, type PdfPhase } from "@/lib/imagesToPdf";
import type { PdfMargin, PdfPageSize, PdfRotation } from "@/lib/pdfLayout";
import type { LocalImageErrorCode } from "@/lib/localImage";
import { TARGET_SIZE_ERROR, formatTargetSize, parseTargetSizeKB, splitTargetSize, type TargetSizeUnit } from "@/lib/targetSize";
import { getPdfSplitHint } from "@/lib/pdfSplitHint";
import { DEFAULT_QUALITY_LEVEL, PDF_LEVEL_LABELS, getImageQuality, type QualityLevelKey } from "@/lib/qualityLevels";

const TEXT = {
  breadcrumb: { zh: "JPG 轉 PDF", en: "JPG to PDF" },
  heading: { zh: "JPG 轉 PDF：多張照片合成一個 PDF", en: "JPG to PDF: combine photos into one PDF" },
  intro: {
    zh: "把 JPG、PNG、HEIC 照片照順序合成一個 PDF，也能壓到指定大小。照片在你的裝置上處理，不用上傳。",
    en: "Combine JPG, PNG, and HEIC photos into one PDF in the order you choose, even down to a target size. Photos are processed on your device, with no upload.",
  },
  settings: { zh: "PDF 設定", en: "PDF settings" },
  targetSize: { zh: "整份 PDF 的目標大小 (選填)", en: "Target size for the whole PDF (optional)" },
  targetPlaceholder: { zh: "例如: 2", en: "e.g., 2" },
  targetUnit: { zh: "檔案大小單位", en: "File size unit" },
  targetHint: {
    zh: "網站規定「2MB 以下」時，填 2 MB。這個大小會平均分給每一頁，畫質由系統決定；目標很小時，會同時縮小圖片。",
    en: "If a site says \"under 2MB\", enter 2 MB. The size is shared evenly across the pages and quality is chosen for you. For very small targets, images are scaled down too.",
  },
  autoQuality: { zh: "自動", en: "Auto" },
  qualityLabel: { zh: "圖片品質", en: "Image quality" },
  originalHint: {
    zh: "JPG、PNG 直接放進 PDF，不重新壓縮，畫質跟原圖一樣；PDF 大小約等於所有圖片加起來。HEIC、WebP 會轉成高畫質 JPG。",
    en: "JPG and PNG files go into the PDF as they are, with no recompression, so quality stays the same. The PDF will be about as large as all the images combined. HEIC and WebP are converted to high-quality JPG.",
  },
  pageSize: { zh: "紙張大小", en: "Page size" },
  pageA4: { zh: "A4（依圖片自動直式或橫式）", en: "A4 (portrait or landscape to match each image)" },
  pageFit: { zh: "跟圖片一樣大", en: "Same as the image" },
  pageA4Hint: {
    zh: "每張圖放進一頁 A4，橫的照片用橫式頁面。要列印，或上傳申請文件時選這個。",
    en: "Each image goes on its own A4 page; landscape photos get a landscape page. Best for printing or submitting documents.",
  },
  pageFitHint: {
    zh: "每一頁的大小跟圖片一樣，適合截圖、只在螢幕上看的文件。",
    en: "Each page matches its image. Good for screenshots and documents read on screen.",
  },
  margin: { zh: "邊界", en: "Margin" },
  marginNone: { zh: "無", en: "None" },
  marginNarrow: { zh: "窄（1 公分）", en: "Narrow (1 cm)" },
  dropTitle: { zh: "點擊或拖曳圖片至此", en: "Click or drag images here" },
  dropFormats: { zh: `支援 JPG, PNG, WebP, HEIC，一次最多 ${MAX_PDF_IMAGES} 張`, en: `Supports JPG, PNG, WebP, HEIC — up to ${MAX_PDF_IMAGES} at a time` },
  pasteHint: {
    zh: "也可以按 Ctrl+V（Mac 是 ⌘+V）貼上剛截的圖",
    en: "You can also paste a screenshot with Ctrl+V (⌘+V on Mac)",
  },
  notImage: { zh: "請上傳圖片檔案", en: "Please upload image files" },
  tooMany: {
    zh: `一次最多 ${MAX_PDF_IMAGES} 張，超過的沒有加入`,
    en: `Up to ${MAX_PDF_IMAGES} images at a time. The extra ones weren't added.`,
  },
  orderHint: {
    zh: "PDF 照這個順序排列。用箭頭調整順序，方向不對按旋轉鈕。",
    en: "The PDF follows this order. Use the arrows to reorder and the rotate button to fix sideways images.",
  },
  create: { zh: "產生 PDF", en: "Create PDF" },
  clearAll: { zh: "全部刪除", en: "Clear All" },
  assembling: { zh: "組合 PDF 中…", en: "Building PDF…" },
  // 第二輪：把用不完的空間分給照片頁、重做那幾頁（lib/imagesToPdf.ts 的 refineSqueezedPages）
  refining: { zh: "調整畫質中 {done}／{total}…", en: "Improving quality {done}/{total}…" },
  done: { zh: "PDF 已產生", en: "Your PDF is ready" },
  download: { zh: "下載 PDF", en: "Download PDF" },
  inAppHint: {
    zh: "如果按了沒有反應，請改用 Safari 或 Chrome 打開這個網頁再下載。",
    en: "If nothing happens, open this page in Safari or Chrome and download again.",
  },
  // iPhone、iPad：有分享選單時直接打開它；沒有時（例如 http 的測試網址）會先打開 PDF 預覽
  shareHint: {
    zh: "按下後會打開分享選單，選要存檔或傳送的地方（iPhone 選「儲存到檔案」）。",
    en: "This opens the share menu. Choose where to save or send it (on iPhone, choose Save to Files).",
  },
  // aws-v6.16.1：iPhone、iPad 超過 50 MB 直接下載，不打開預覽（lib/saveImage.ts 的 downloadWithoutPreview）
  largeHint: {
    zh: "檔案超過 50MB，按下後會問你「要下載…嗎？」，按「下載」後到「檔案」App 的「下載項目」找。",
    en: "The file is over 50MB. You'll be asked whether to download it; tap Download, then find it in Downloads in the Files app.",
  },
  previewHint: {
    zh: "iPhone、iPad 會先打開 PDF，請按畫面上的分享按鈕，再選「儲存到檔案」。",
    en: "iPhone and iPad open the PDF first. Tap the Share button, then choose Save to Files.",
  },
  targetTooSmall: {
    zh: "目標檔案大小對這麼多頁來說太小了，每頁分到的空間不夠，字會看不清楚。請調高目標，或分成兩個 PDF。",
    en: "The target is too small for this many pages — each page wouldn't have enough room to stay readable. Raise the target or split into two PDFs.",
  },
  // aws-v6.22.0：每頁平均分到不到 170 KB 時提醒（lib/pdfSplitHint.ts），只提醒、不擋
  splitHint: {
    zh: "每頁約只分到 {kb} KB，文件裡的小字可能會變模糊。如果上傳的地方可以選多個檔案，建議分成 {parts} 份 PDF（每份 {per} 張以內）分別上傳。",
    en: "Each page only gets about {kb} KB, so small text in documents may turn blurry. If the upload form accepts more than one file, split this into {parts} PDFs (up to {per} images each) and upload them separately.",
  },
  raiseTargetHint: {
    zh: "每頁約只分到 {kb} KB，文件裡的小字可能會變模糊。可以的話，把目標檔案大小調高。",
    en: "Each page only gets about {kb} KB, so small text in documents may turn blurry. If you can, raise the target size.",
  },
  targetUnreachable: {
    zh: "壓不到指定的大小。請把目標檔案大小調高一點，或減少頁數。",
    en: "The PDF can't be made that small. Try a larger target or fewer pages.",
  },
  buildFailed: {
    zh: "PDF 產生失敗，請再試一次。一直失敗的話，可以減少張數。",
    en: "Couldn't create the PDF. Please try again, or use fewer images.",
  },
} satisfies Record<string, LocalizedText>;

// 某一張圖片處理不了時的說明；{n} 會換成第幾張
const IMAGE_ERRORS: Partial<Record<LocalImageErrorCode, LocalizedText>> = {
  HEIC_UNSUPPORTED: {
    zh: "這台裝置打不開第 {n} 張的 HEIC 照片（可能是瀏覽器太舊或記憶體不夠）。可以先把它轉成 JPG，或移除這張。",
    en: "This device couldn't open photo {n} (HEIC). The browser may be outdated or out of memory. Convert it to JPG first, or remove it.",
  },
  HEIC_PIXEL_LIMIT: {
    zh: "第 {n} 張 HEIC 照片解析度太大（超過 3,000 萬像素）。請移除，或換一張小一點的。",
    en: "Photo {n} (HEIC) is too large (over 30 megapixels). Remove it or use a smaller one.",
  },
  PIXEL_LIMIT: {
    zh: "第 {n} 張圖片解析度太大（超過 5,000 萬像素）。請移除，或換一張小一點的。",
    en: "Image {n} is too large (over 50 megapixels). Remove it or use a smaller one.",
  },
  TOO_LARGE: {
    zh: "第 {n} 張圖片太大，這台裝置處理不了。請移除，或先縮小再加入。",
    en: "Image {n} is too large for this device. Remove it or shrink it first.",
  },
  // aws-v6.16.1：解碼或輸出等超過 60 秒（lib/localImage.ts 的 STEP_TIMEOUT_MS），多半是手機記憶體不夠
  TIMEOUT: {
    zh: "第 {n} 張處理太久沒有完成，可能是手機記憶體不夠。請重新整理頁面再試，或減少張數。",
    en: "Image {n} took too long to process. Your phone may be low on memory. Reload the page and try again, or use fewer images.",
  },
  DECODE_FAILED: {
    zh: "打不開第 {n} 張圖片，請確認檔案沒有損壞，而且是 JPG、PNG、WebP 或 HEIC。",
    en: "Couldn't open image {n}. Make sure it isn't damaged and is a JPG, PNG, WebP, or HEIC.",
  },
};

const IMAGE_FAILED_DEFAULT: LocalizedText = {
  zh: "第 {n} 張圖片處理失敗，請再試一次。",
  en: "Couldn't process image {n}. Please try again.",
};

const SELECT_CLASS =
  "flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400";

interface PdfImage {
  id: string;
  file: File;
  previewUrl: string;
  // 使用者按旋轉鈕轉的角度（順時針）。只在 PDF 裡轉，不重新壓縮（lib/pdfLayout.ts 的 placeImage）
  rotation: PdfRotation;
  // 瀏覽器顯示不出縮圖（例如副檔名是 .jpg、內容其實是 HEIC）：改顯示圖示，不顯示破圖。轉 PDF 不受影響
  thumbnailFailed: boolean;
}

interface PdfResult {
  blob: Blob;
  url: string;
  name: string;
  pageCount: number;
}

type BuildStatus = "idle" | "building" | "done" | "error";

// 跟圖片頁一樣：Safari 以外的瀏覽器大多不能直接顯示 HEIC，縮圖改用圖示
function isHeicFile(file: File) {
  return /\.(heic|heif)$/i.test(file.name);
}

function isImageFile(file: File) {
  return file.type.startsWith("image/") || isHeicFile(file);
}

// 從剪貼簿拿出圖片（截圖後按 Ctrl+V）。大多數瀏覽器放在 files，少數只放在 items
function getPastedImages(data: DataTransfer | null): File[] {
  if (!data) {
    return [];
  }
  let files = Array.from(data.files);
  if (files.length === 0) {
    files = [];
    Array.from(data.items).forEach((item) => {
      if (item.kind !== "file") {
        return;
      }
      const file = item.getAsFile();
      if (file) {
        files.push(file);
      }
    });
  }
  return files.filter((file) => file.type.startsWith("image/"));
}

// 貼上的截圖檔名通常都叫 image.png，換成有編號的名字，清單上分得出來；
// 第一張是貼上的圖時，PDF 也會用這個名字（getPdfName）
function renamePasted(file: File, number: number) {
  let extension = file.type.replace("image/", "");
  if (extension === "jpeg") {
    extension = "jpg";
  }
  return new File([file], `pasted-image-${number}.${extension}`, { type: file.type, lastModified: file.lastModified });
}

// 下載的檔名：第一張圖片的名字＋.pdf
function getPdfName(images: PdfImage[]) {
  const first = images[0].file.name;
  const dot = first.lastIndexOf(".");
  let base = first;
  if (dot > 0) {
    base = first.substring(0, dot);
  }
  return `${base}.pdf`;
}

function getErrorMessage(err: unknown, lang: string): { message: string; imageIndex: number | null } {
  if (!(err instanceof PdfBuildError)) {
    return { message: pickText(TEXT.buildFailed, lang), imageIndex: null };
  }
  if (err.code === "TARGET_TOO_SMALL") {
    return { message: pickText(TEXT.targetTooSmall, lang), imageIndex: null };
  }
  if (err.code === "TARGET_UNREACHABLE") {
    return { message: pickText(TEXT.targetUnreachable, lang), imageIndex: err.imageIndex };
  }
  if (err.code === "IMAGE_FAILED" && err.imageIndex !== null) {
    let template = IMAGE_FAILED_DEFAULT;
    if (err.imageCode && IMAGE_ERRORS[err.imageCode]) {
      template = IMAGE_ERRORS[err.imageCode] as LocalizedText;
    }
    const message = pickText(template, lang).replace("{n}", String(err.imageIndex + 1));
    return { message, imageIndex: err.imageIndex };
  }
  return { message: pickText(TEXT.buildFailed, lang), imageIndex: null };
}

export default function JpgToPdf() {
  const { t, lang } = useLanguage();
  const [images, setImages] = useState<PdfImage[]>([]);
  const [qualityLevel, setQualityLevel] = useState<QualityLevelKey>(DEFAULT_QUALITY_LEVEL);
  const [targetSize, setTargetSize] = useState("");
  const [targetUnit, setTargetUnit] = useState<TargetSizeUnit>("MB");
  const [pageSize, setPageSize] = useState<PdfPageSize>("a4");
  const [margin, setMargin] = useState<PdfMargin>("none");
  const [status, setStatus] = useState<BuildStatus>("idle");
  const [progress, setProgress] = useState<{ done: number; total: number; phase: PdfPhase }>({ done: 0, total: 0, phase: "convert" });
  const [result, setResult] = useState<PdfResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedImageId, setFailedImageId] = useState<string | null>(null);
  const [isInApp] = useState(() => isInAppBrowser());
  const [isApple] = useState(() => isAppleMobile());
  // 用一個空的 PDF 檔案問瀏覽器能不能分享 PDF（只有 https 網站、而且支援分享檔案的瀏覽器才行）
  const [canSharePdf] = useState(() => canShareThese([new File(["%PDF"], "test.pdf", { type: "application/pdf" })]));
  // App 內建瀏覽器、iPhone／iPad：能用分享選單就用，比下載可靠
  const prefersShare = (isInApp || isApple) && canSharePdf;
  // 從文章點進來時網址帶的設定（lib/toolLinks.ts）
  const search = useSearch();
  const [linkedScenarioId] = useState(() => readScenarioId(search));
  const targetLinkHandled = useRef(false);
  const pasteCount = useRef(0);

  const targetSizeKB = parseTargetSizeKB(targetSize, targetUnit);
  const usesTargetSize = targetSize.trim() !== "";
  const isBuilding = status === "building";

  // 網址帶 ?target=2MB：進頁面時填入目標檔案大小，只做一次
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

  // 圖片或設定改了，之前產生的 PDF 就不再對應目前的內容，收起來，避免使用者下載到舊的
  useEffect(() => {
    setResult((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous.url);
      }
      return null;
    });
    setStatus("idle");
    setErrorMessage(null);
    setFailedImageId(null);
  }, [images, qualityLevel, targetSize, targetUnit, pageSize, margin]);

  // 離開頁面時釋放縮圖與 PDF 占用的記憶體
  const imagesRef = useRef(images);
  const resultRef = useRef(result);
  useEffect(() => {
    imagesRef.current = images;
    resultRef.current = result;
  }, [images, result]);
  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.previewUrl));
      if (resultRef.current) {
        URL.revokeObjectURL(resultRef.current.url);
      }
    };
  }, []);

  const handleFiles = useCallback(
    (files: FileList | File[] | null) => {
      if (!files || isBuilding) return;
      const picked = Array.from(files).filter(isImageFile);
      if (picked.length === 0) {
        toast.error(pickText(TEXT.notImage, lang));
        return;
      }
      setImages((prev) => {
        const room = MAX_PDF_IMAGES - prev.length;
        if (picked.length > room) {
          toast.error(pickText(TEXT.tooMany, lang));
        }
        const added = picked.slice(0, Math.max(0, room)).map((file) => ({
          id: Math.random().toString(36).substring(7),
          file,
          previewUrl: URL.createObjectURL(file),
          rotation: 0 as PdfRotation,
          thumbnailFailed: false,
        }));
        return [...prev, ...added];
      });
    },
    [isBuilding, lang]
  );

  // 在頁面任何地方按 Ctrl+V（⌘+V）都能貼上剪貼簿裡的圖片；剪貼簿裡是文字時不攔，讓輸入框照常貼上
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const pasted = getPastedImages(event.clipboardData);
      if (pasted.length === 0) {
        return;
      }
      event.preventDefault();
      if (isBuilding) {
        return;
      }
      const renamed = pasted.map((file) => {
        pasteCount.current += 1;
        return renamePasted(file, pasteCount.current);
      });
      handleFiles(renamed);
      toast.success(t(`已貼上 ${renamed.length} 張圖片`, `Pasted ${renamed.length} image(s)`));
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [handleFiles, isBuilding, t]);

  const markThumbnailFailed = (id: string) => {
    setImages((prev) =>
      prev.map((img) => {
        if (img.id !== id) {
          return img;
        }
        return { ...img, thumbnailFailed: true };
      })
    );
  };

  // 每按一次順時針轉 90°，轉四次回到原本的方向
  const rotateImage = (id: string) => {
    setImages((prev) =>
      prev.map((img) => {
        if (img.id !== id) {
          return img;
        }
        return { ...img, rotation: ((img.rotation + 90) % 360) as PdfRotation };
      })
    );
  };

  // direction：-1 往上、1 往下
  const moveImage = (index: number, direction: -1 | 1) => {
    setImages((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) {
        return prev;
      }
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const removed = prev.find((img) => img.id === id);
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      return prev.filter((img) => img.id !== id);
    });
  };

  const clearAll = () => {
    images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    setImages([]);
  };

  const createPdf = async () => {
    if (images.length === 0 || isBuilding) return;
    if (targetSizeKB === null) {
      toast.error(pickText(TARGET_SIZE_ERROR, lang));
      return;
    }
    const pageCount = images.length;
    setStatus("building");
    setErrorMessage(null);
    setFailedImageId(null);
    setProgress({ done: 0, total: pageCount, phase: "convert" });
    trackEvent("convert_start", { tool: "pdf", output_format: "pdf", page_count: pageCount });
    try {
      const built = await buildPdf(
        images.map((img) => ({ file: img.file, rotation: img.rotation })),
        { pageSize, margin, quality: getImageQuality(qualityLevel), targetSizeKB, original: qualityLevel === "high" },
        (done, total, phase) => setProgress({ done, total, phase })
      );
      setResult({ blob: built.blob, url: URL.createObjectURL(built.blob), name: getPdfName(images), pageCount: built.pageCount });
      setStatus("done");
      trackEvent("convert_success", { tool: "pdf", output_format: "pdf", page_count: pageCount });
    } catch (err) {
      console.error("[JpgToPdf]", err);
      const { message, imageIndex } = getErrorMessage(err, lang);
      setErrorMessage(message);
      if (imageIndex !== null && images[imageIndex]) {
        setFailedImageId(images[imageIndex].id);
      }
      setStatus("error");
      let failReason = "unknown";
      if (err instanceof PdfBuildError) {
        failReason = err.code;
        if (err.imageCode) {
          failReason = `${err.code}_${err.imageCode}`;
        }
      }
      trackEvent("convert_fail", { tool: "pdf", output_format: "pdf", page_count: pageCount, fail_reason: failReason });
    }
  };

  // App 內建瀏覽器（LINE、Threads…）常常不能直接下載；iPhone 的 Safari 會先打開預覽（見 lib/saveImage.ts）。
  // 這兩種情況先打開分享選單，裡面可以選「儲存到檔案」；分享失敗才改用一般下載
  // aws-v6.14.2：超過 50 MB 的 PDF 不打開分享選單（iPhone 打不開，按了沒反應），改用下載。
  // aws-v6.16.1：iPhone、iPad 下載大 PDF 不能用一般的 <a download>，Safari 會打開預覽，
  // 太大（實測 165.91 MB）就打不開；改用 downloadWithoutPreview，一定跳出「要下載…嗎？」
  const resultFitsShareSheet = result !== null && fitsShareSheet(result.blob.size);
  const downloadPdf = async () => {
    if (!result) return;
    if (prefersShare && resultFitsShareSheet) {
      trackDownloadClick("pdf", "share");
      const file = new File([result.blob], result.name, { type: "application/pdf" });
      if ((await shareImages([file])) !== "unavailable") {
        return;
      }
    } else {
      trackDownloadClick("pdf", "single");
    }
    if (isApple && !resultFitsShareSheet) {
      downloadWithoutPreview(result.blob, result.name);
      return;
    }
    triggerDownload(result.url, result.name);
  };

  // 填了目標大小、每頁分到的空間太少時，提醒拆成幾份（沒填或格式不對時不提醒）
  let splitHintText: string | null = null;
  if (targetSizeKB !== null) {
    const splitHint = getPdfSplitHint(targetSizeKB, images.length);
    if (splitHint && splitHint.parts > 0) {
      splitHintText = pickText(TEXT.splitHint, lang)
        .replace("{kb}", String(splitHint.perPageKB))
        .replace("{parts}", String(splitHint.parts))
        .replace("{per}", String(splitHint.perPart));
    } else if (splitHint) {
      splitHintText = pickText(TEXT.raiseTargetHint, lang).replace("{kb}", String(splitHint.perPageKB));
    }
  }

  // 下載按鈕下面的提示：分享選單可用 → 說明要選「儲存到檔案」；
  // iPhone 沒有分享選單 → 說明預覽後怎麼存；App 內建瀏覽器沒有分享選單 → 請改用一般瀏覽器
  let downloadHint: LocalizedText | null = null;
  if (prefersShare && resultFitsShareSheet) {
    downloadHint = TEXT.shareHint;
  } else if (isApple && !resultFitsShareSheet) {
    downloadHint = TEXT.largeHint;
  } else if (isInApp) {
    downloadHint = TEXT.inAppHint;
  } else if (isApple) {
    downloadHint = TEXT.previewHint;
  }

  let createLabel = pickText(TEXT.create, lang);
  if (isBuilding) {
    if (progress.phase === "refine" && progress.done < progress.total) {
      createLabel = pickText(TEXT.refining, lang).replace("{done}", String(progress.done + 1)).replace("{total}", String(progress.total));
    } else if (progress.done < progress.total) {
      createLabel = t(`處理中 ${progress.done + 1}／${progress.total}…`, `Processing ${progress.done + 1}/${progress.total}…`);
    } else {
      createLabel = pickText(TEXT.assembling, lang);
    }
  }

  let qualityDisabledNote: LocalizedText | undefined = undefined;
  if (usesTargetSize) {
    qualityDisabledNote = TEXT.autoQuality;
  }
  // 原畫質只在沒有指定大小時才有（指定大小時品質由程式決定）
  const showOriginalHint = qualityLevel === "high" && !usesTargetSize;
  let pageHint: LocalizedText = TEXT.pageA4Hint;
  if (pageSize === "fit") {
    pageHint = TEXT.pageFitHint;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center space-x-2 text-sm text-slate-400 mb-6">
            <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-slate-600 font-medium">{pickText(TEXT.breadcrumb, lang)}</span>
          </div>

          <div className="flex flex-col md:flex-row gap-6 mb-8 items-start">
            <div className="w-12 h-12 shrink-0 bg-indigo-50 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">{pickText(TEXT.heading, lang)}</h1>
              <p className="text-slate-500">{pickText(TEXT.intro, lang)}</p>
            </div>
          </div>

          <div id={getWorkspaceId("pdf")} className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="order-2 lg:order-1 lg:col-span-1 space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center space-x-2 mb-5">
                  <Settings2 className="w-5 h-5 text-slate-400" />
                  <h2 className="font-semibold text-slate-900">{pickText(TEXT.settings, lang)}</h2>
                </div>

                <fieldset disabled={isBuilding} className="space-y-6 disabled:opacity-60">
                  <div>
                    <label htmlFor="pdf-target-size" className="block text-sm font-medium text-slate-700 mb-1.5">
                      {pickText(TEXT.targetSize, lang)}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="pdf-target-size"
                        type="text"
                        autoComplete="off"
                        inputMode="decimal"
                        placeholder={pickText(TEXT.targetPlaceholder, lang)}
                        value={targetSize}
                        onChange={(e) => setTargetSize(e.target.value)}
                        aria-invalid={targetSizeKB === null}
                        aria-describedby="pdf-target-size-hint"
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
                    {targetSizeKB === null && <p className="text-xs text-red-500 mt-1.5">{pickText(TARGET_SIZE_ERROR, lang)}</p>}
                    <p id="pdf-target-size-hint" className="text-xs text-slate-400 mt-1.5">
                      {pickText(TEXT.targetHint, lang)}
                    </p>
                  </div>

                  <QualityLevelPicker
                    value={qualityLevel}
                    onChange={setQualityLevel}
                    label={TEXT.qualityLabel}
                    disabled={qualityDisabledNote !== undefined}
                    disabledNote={qualityDisabledNote}
                    labelOverrides={PDF_LEVEL_LABELS}
                  />
                  {showOriginalHint && <p className="text-xs text-slate-500 -mt-4">{pickText(TEXT.originalHint, lang)}</p>}

                  <div>
                    <label htmlFor="pdf-page-size" className="block text-sm font-medium text-slate-700 mb-1.5">
                      {pickText(TEXT.pageSize, lang)}
                    </label>
                    <select
                      id="pdf-page-size"
                      value={pageSize}
                      onChange={(e) => setPageSize(e.target.value as PdfPageSize)}
                      className={SELECT_CLASS}
                    >
                      <option value="a4">{pickText(TEXT.pageA4, lang)}</option>
                      <option value="fit">{pickText(TEXT.pageFit, lang)}</option>
                    </select>
                    <p className="text-xs text-slate-400 mt-1.5">{pickText(pageHint, lang)}</p>
                  </div>

                  <div>
                    <label htmlFor="pdf-margin" className="block text-sm font-medium text-slate-700 mb-1.5">
                      {pickText(TEXT.margin, lang)}
                    </label>
                    <select
                      id="pdf-margin"
                      value={margin}
                      onChange={(e) => setMargin(e.target.value as PdfMargin)}
                      className={SELECT_CLASS}
                    >
                      <option value="none">{pickText(TEXT.marginNone, lang)}</option>
                      <option value="narrow">{pickText(TEXT.marginNarrow, lang)}</option>
                    </select>
                  </div>
                </fieldset>
              </div>
            </div>

            <div className="order-1 lg:order-2 lg:col-span-2 space-y-6">
              <UploadDropzone title={pickText(TEXT.dropTitle, lang)} accept="image/*,.heic,.heif" onFiles={handleFiles}>
                <p className="text-sm text-slate-500">{pickText(TEXT.dropFormats, lang)}</p>
                <p className="hidden md:block text-xs text-slate-400 mt-1">{pickText(TEXT.pasteHint, lang)}</p>
              </UploadDropzone>

              <div className="space-y-2">
                <FileRetentionNote tool="pdf" />
                <ScenarioJumpLink tool="pdf" />
              </div>

              {result && status === "done" && (
                <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-5 shadow-sm" role="status">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex items-start gap-3 flex-grow min-w-0">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">{pickText(TEXT.done, lang)}</p>
                        <p className="text-sm text-slate-600 truncate" title={result.name}>{result.name}</p>
                        <p className="text-sm text-slate-500">
                          {t(`${result.pageCount} 頁 · ${formatFileSize(result.blob.size)}`, `${result.pageCount} pages · ${formatFileSize(result.blob.size)}`)}
                          {targetSizeKB !== null && targetSizeKB > 0 && (
                            <span className="text-emerald-700">
                              {t(`（${formatTargetSize(targetSizeKB)} 以下）`, ` (under ${formatTargetSize(targetSizeKB)})`)}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <Button onClick={downloadPdf} className="shrink-0 bg-indigo-600 hover:bg-indigo-700 shadow-sm">
                      <Download className="w-4 h-4 mr-1.5" />
                      {pickText(TEXT.download, lang)}
                    </Button>
                  </div>
                  {downloadHint && <p className="text-sm text-slate-600 mt-3">{pickText(downloadHint, lang)}</p>}
                </div>
              )}

              {status === "error" && errorMessage && (
                <div className="bg-red-50 rounded-xl border border-red-200 p-4 flex items-start gap-2 text-sm text-red-700" role="alert">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {images.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 bg-slate-50">
                    <div>
                      <h3 className="font-medium text-slate-900">
                        {t(`已選擇 ${images.length} 張圖片`, `${images.length} images selected`)}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">{pickText(TEXT.orderHint, lang)}</p>
                    </div>
                    <div className="flex flex-wrap sm:flex-nowrap shrink-0 items-center gap-3">
                      <Button size="sm" onClick={createPdf} disabled={isBuilding || targetSizeKB === null}>
                        <FileText className="w-4 h-4 mr-2" />
                        {createLabel}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={clearAll}
                        disabled={isBuilding}
                        className="text-red-500 border-red-200 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        {pickText(TEXT.clearAll, lang)}
                      </Button>
                    </div>
                  </div>

                  {splitHintText && (
                    <p role="note" className="px-5 py-3 border-b border-amber-200 bg-amber-50 text-sm text-amber-800 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{splitHintText}</span>
                    </p>
                  )}

                  <ol className="divide-y divide-slate-100">
                    {images.map((img, index) => {
                      let rowClass = "hover:bg-slate-50";
                      if (img.id === failedImageId) {
                        rowClass = "bg-red-50/60";
                      }
                      const rotateStyle = { transform: `rotate(${img.rotation}deg)` };
                      // HEIC（Safari 以外大多不能直接顯示）或瀏覽器顯示不出來的縮圖，改用圖示
                      let thumbnail = (
                        <img
                          src={img.previewUrl}
                          alt=""
                          className="w-full h-full object-cover transition-transform"
                          style={rotateStyle}
                          onError={() => markThumbnailFailed(img.id)}
                        />
                      );
                      if (isHeicFile(img.file) || img.thumbnailFailed) {
                        let iconLabel: string | null = null;
                        if (isHeicFile(img.file)) {
                          iconLabel = "HEIC";
                        }
                        thumbnail = (
                          <div className="flex flex-col items-center justify-center text-slate-400 transition-transform" style={rotateStyle}>
                            <FileImage className="w-6 h-6" />
                            {iconLabel && <span className="text-[9px] font-medium mt-0.5">{iconLabel}</span>}
                          </div>
                        );
                      }
                      return (
                        // 手機上 4 個按鈕跟檔名放同一行，檔名會被擠到只剩幾個字，所以按鈕排到檔名下面（第二行）；
                        // 電腦上維持一行
                        <li
                          key={img.id}
                          className={`p-3 sm:p-4 grid grid-cols-[1.5rem_auto_minmax(0,1fr)] sm:grid-cols-[1.5rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 sm:gap-x-4 transition-colors ${rowClass}`}
                        >
                          <span className="row-span-2 sm:row-span-1 text-center text-sm font-medium text-slate-500">{index + 1}</span>
                          <div className="row-span-2 sm:row-span-1 w-14 h-14 shrink-0 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center">
                            {thumbnail}
                          </div>
                          <div className="min-w-0 self-end sm:self-center">
                            <p className="font-medium text-slate-900 truncate" title={img.file.name}>{img.file.name}</p>
                            <p className="text-xs text-slate-500">
                              {formatFileSize(img.file.size)}
                              {img.rotation !== 0 && <span>{t(` · 已轉 ${img.rotation}°`, ` · Rotated ${img.rotation}°`)}</span>}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 -ml-2.5 sm:ml-0 self-start sm:self-center">
                            <button
                              type="button"
                              aria-label={t(`把 ${img.file.name} 順時針轉 90 度`, `Rotate ${img.file.name} 90° clockwise`)}
                              title={t("順時針轉 90 度", "Rotate 90° clockwise")}
                              onClick={() => rotateImage(img.id)}
                              disabled={isBuilding}
                              className="p-2.5 sm:p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800 rounded-md transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                            >
                              <RotateCw className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={t(`把 ${img.file.name} 往上移`, `Move ${img.file.name} up`)}
                              onClick={() => moveImage(index, -1)}
                              disabled={index === 0 || isBuilding}
                              className="p-2.5 sm:p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800 rounded-md transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={t(`把 ${img.file.name} 往下移`, `Move ${img.file.name} down`)}
                              onClick={() => moveImage(index, 1)}
                              disabled={index === images.length - 1 || isBuilding}
                              className="p-2.5 sm:p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800 rounded-md transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={t(`移除 ${img.file.name}`, `Remove ${img.file.name}`)}
                              onClick={() => removeImage(img.id)}
                              disabled={isBuilding}
                              className="p-2.5 sm:p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 rounded-md transition-colors disabled:opacity-30"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
            </div>
          </div>

          <ScenarioPresets
            tool="pdf"
            scenarios={pdfScenarios}
            currentPreset={{ pageSize, margin, qualityLevel, targetSizeKB: targetSizeKB || 0 }}
            describePreset={(preset, presetLang) => describePdfPreset(preset, presetLang)}
            linkedScenarioId={linkedScenarioId}
            onApply={(preset) => {
              setPageSize(preset.pageSize);
              setMargin(preset.margin);
              setQualityLevel(preset.qualityLevel);
              const target = splitTargetSize(preset.targetSizeKB);
              setTargetSize(target.value);
              setTargetUnit(target.unit);
            }}
          />

          <ToolFaq tool="pdf" />
        </div>
      </main>

      <Footer />
    </div>
  );
}
