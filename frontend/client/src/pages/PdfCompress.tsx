// PDF 壓縮（aws-v6.21.0）：重新壓縮 PDF 裡的圖片，讓檔案變小；文字、線條不動，壓縮後還能選取文字。
// 全部在使用者的裝置上處理。流程與規則見 lib/pdfCompress.ts（主執行緒）與 lib/pdfCompressCore.ts（Worker 裡的實際工作）。
//
// 一次一個檔案，所以跟 PDF 轉 JPG 一樣只有一欄：上傳框 → 檔案與設定 → 結果。
// aws-v6.24.0：目標檔案大小（壓縮程度變成畫質上限）、情境卡、?target= 與 ?scenario=（SE-LOG-175）
import { useEffect, useRef, useState } from "react";
import { Link, useSearch } from "wouter";
import { toast } from "sonner";
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronRight, Download, FileDown, FileText, Info, Loader2, X } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { UploadDropzone } from "@/components/UploadDropzone";
import { FileRetentionNote } from "@/components/FileRetentionNote";
import { ToolFaq } from "@/components/ToolFaq";
import { ScenarioJumpLink, ScenarioPresets, describePdfCompressPreset, getWorkspaceId } from "@/components/ScenarioPresets";
import { useLanguage } from "@/contexts/LanguageContext";
import { trackDownloadClick, trackEvent } from "@/lib/analytics";
import { canShareThese, downloadWithoutPreview, fitsShareSheet, isAppleMobile, isInAppBrowser, shareImages } from "@/lib/saveImage";
import { formatFileSize, triggerDownload } from "@/lib/mediaApi";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { pdfCompressScenarios } from "@/lib/scenarios";
import { readScenarioId, readTargetSize } from "@/lib/toolLinks";
import { TARGET_SIZE_ERROR, formatTargetSize, parseTargetSizeKB, splitTargetSize, type TargetSizeUnit } from "@/lib/targetSize";
import { getPdfSplitHint } from "@/lib/pdfSplitHint";
import { PDF_COMPRESS_LEVEL_LABELS } from "@/lib/qualityLevels";
import {
  MAX_COMPRESS_BYTES,
  PDF_COMPRESS_LEVELS,
  PdfCompressError,
  compressPdfFile,
  inspectPdfForCompressFile,
  type PdfCompressFileStatus,
  type PdfCompressLevel,
  type PdfCompressProgress,
} from "@/lib/pdfCompress";

const MAX_MB = MAX_COMPRESS_BYTES / 1024 / 1024;
// 目標大小的 KB 跟 JPG 轉 PDF、圖片壓縮一樣：1 KB = 1000 bytes（lib/targetSize.ts）
const BYTES_PER_KB = 1000;

const TEXT = {
  breadcrumb: { zh: "PDF 壓縮", en: "Compress PDF" },
  heading: { zh: "PDF 壓縮：把 PDF 檔案變小", en: "Compress PDF: make a PDF file smaller" },
  intro: {
    zh: "重新壓縮 PDF 裡的照片和掃描頁，讓檔案變小，也能壓到網站規定的大小；文字和線條不動，壓縮後還能選取文字。PDF 在你的裝置上處理，不用上傳。",
    en: "Recompresses the photos and scanned pages inside a PDF to make the file smaller, even down to the size a site requires. Text and lines are left as they are, so text can still be selected. The PDF is processed on your device, with no upload.",
  },
  dropTitle: { zh: "點擊或拖曳 PDF 至此", en: "Click or drag a PDF here" },
  dropFormats: { zh: `一次一個 PDF，最大 ${MAX_MB}MB`, en: `One PDF at a time, up to ${MAX_MB}MB` },
  notPdfPicked: { zh: "請選擇 PDF 檔案", en: "Please choose a PDF file" },
  onlyFirst: { zh: "一次壓縮一個 PDF，只加入了第一個。", en: "One PDF at a time. Only the first one was added." },
  tooLarge: { zh: `檔案超過 ${MAX_MB}MB，無法壓縮。`, en: `The file is over ${MAX_MB}MB and can't be compressed.` },
  checking: { zh: "檢查中…", en: "Checking…" },
  fileSummary: { zh: "{size} · {pages} 頁 · {images} 張可以壓縮的圖片", en: "{size} · {pages} pages · {images} images that can be compressed" },
  remove: { zh: "移除", en: "Remove" },
  levelLabel: { zh: "壓縮程度", en: "Compression level" },
  targetSize: { zh: "目標檔案大小（選填）", en: "Target file size (optional)" },
  targetPlaceholder: { zh: "例如：5", en: "e.g., 5" },
  targetUnit: { zh: "檔案大小單位", en: "File size unit" },
  targetHint: {
    zh: "網站規定「5MB 以下」時，填 5 MB。填了之後，上面的壓縮程度就是畫質上限：本來就在目標以內的不會壓得更小；超過才會降低畫質、縮小圖片，但不會糊到看不清楚，壓不到會告訴你。",
    en: "If a site says \"under 5MB\", enter 5 MB. The compression level above then becomes the quality limit: files already within the target aren't squeezed further. Larger ones get lower quality and smaller images, but not to the point of being unreadable; if the target can't be reached, you'll be told.",
  },
  fixedTooLarge: {
    zh: "這個 PDF 光是文字、字型和不能壓縮的圖片就有約 {size}，壓不到 {target}。請把目標調高。",
    en: "Text, fonts and images that can't be compressed already take about {size}, so {target} can't be reached. Please raise the target.",
  },
  splitHint: {
    zh: "每頁約只分到 {kb} KB，掃描或拍照的小字可能會變模糊。如果上傳的地方可以選多個檔案，建議分成 {parts} 份（每份 {per} 頁以內）分別上傳。",
    en: "Each page only gets about {kb} KB, so small text in scans or photos may blur. If the upload form accepts several files, split the document into {parts} parts (up to {per} pages each).",
  },
  raiseTargetHint: {
    zh: "每頁約只分到 {kb} KB，掃描或拍照的小字可能會變模糊。可以的話，把目標檔案大小調高。",
    en: "Each page only gets about {kb} KB, so small text in scans or photos may blur. If you can, raise the target size.",
  },
  targetUnreachable: {
    zh: "壓不到 {target}：圖片已經縮到還看得清楚的底線，最小只能到約 {size}。可以把目標調高，或把文件分成幾個 PDF。",
    en: "Couldn't get under {target}. The images are already at the smallest size that stays readable, and the PDF only gets down to about {size}. Try a larger target or split the document into several PDFs.",
  },
  progressRound: { zh: "處理圖片 {done}／{total}（第 {round} 輪）", en: "Processing image {done} of {total} (round {round})" },
  noImages: {
    zh: "這個 PDF 沒有找到可以壓縮的圖片，內容多半是文字或線條，壓縮後幾乎不會變小。",
    en: "No images that can be compressed were found. The PDF is mostly text or lines, so it will barely get smaller.",
  },
  signatureWarning: {
    zh: "這個 PDF 有數位簽章。壓縮會改動檔案內容，壓縮後簽章會失效（驗證簽章時會顯示文件已被修改）。要送出有簽章的正式文件，請用原本的檔案。",
    en: "This PDF has a digital signature. Compressing changes the file, so the signature will no longer be valid (signature checks will report that the document was modified). If you need to submit the signed document, use the original file.",
  },
  signatureConfirm: { zh: "我了解簽章會失效，仍要壓縮", en: "I understand the signature will no longer be valid. Compress anyway." },
  compress: { zh: "壓縮 PDF", en: "Compress PDF" },
  compressing: { zh: "壓縮中…", en: "Compressing…" },
  progress: { zh: "處理圖片 {done}／{total}", en: "Processing image {done} of {total}" },
  saving: { zh: "產生 PDF 中…", en: "Creating the PDF…" },
  done: { zh: "PDF 已壓縮", en: "Your PDF is compressed" },
  sizeChange: { zh: "{before} → {after}（小了 {percent}%）", en: "{before} → {after} ({percent}% smaller)" },
  slightOnly: {
    zh: "只小了一點點：這個 PDF 主要是文字或線條，或裡面的圖片本來就壓縮過了，很難再變小。",
    en: "Only slightly smaller. The PDF is mostly text or lines, or its images were already compressed.",
  },
  notSmaller: {
    zh: "壓縮後沒有變小：這個 PDF 主要是文字或線條，或裡面的圖片本來就壓縮過了。建議直接使用原本的檔案。",
    en: "The PDF didn't get smaller. It's mostly text or lines, or its images were already compressed. We suggest using the original file.",
  },
  tryOtherLevel: { zh: "想要更小，可以改選「最小」再壓一次。", en: "For a smaller file, choose Smallest and compress again." },
  download: { zh: "下載 PDF", en: "Download PDF" },
  inAppHint: {
    zh: "如果按了沒有反應，請改用 Safari 或 Chrome 打開這個網頁再下載。",
    en: "If nothing happens, open this page in Safari or Chrome and download again.",
  },
  shareHint: {
    zh: "按下後會打開分享選單，選要存檔或傳送的地方（iPhone 選「儲存到檔案」）。",
    en: "This opens the share menu. Choose where to save or send it (on iPhone, choose Save to Files).",
  },
  largeHint: {
    zh: "檔案超過 50MB，按下後會問你「要下載…嗎？」，按「下載」後到「檔案」App 的「下載項目」找。",
    en: "The file is over 50MB. You'll be asked whether to download it; tap Download, then find it in Downloads in the Files app.",
  },
  previewHint: {
    zh: "iPhone、iPad 會先打開 PDF，請按畫面上的分享按鈕，再選「儲存到檔案」。",
    en: "iPhone and iPad open the PDF first. Tap the Share button, then choose Save to Files.",
  },
  timeout: {
    zh: "壓縮太久沒有完成，可能是檔案太大或裝置記憶體不夠。請重新整理頁面後再試一次。",
    en: "Compressing took too long. The file may be too large for this device. Reload the page and try again.",
  },
  unsupported: {
    zh: "這個瀏覽器不支援在裝置上壓縮圖片，請更新瀏覽器（iPhone 請更新到 iOS 16.4 以上），或改用電腦的 Chrome、Edge、Safari。",
    en: "This browser can't compress images on your device. Please update it (iOS 16.4 or later on iPhone), or use Chrome, Edge, or Safari on a computer.",
  },
  failed: {
    zh: "壓縮失敗，請再試一次。一直失敗的話，檔案可能有問題。",
    en: "Couldn't compress the PDF. Please try again. If it keeps failing, the file may have a problem.",
  },
} satisfies Record<string, LocalizedText>;

const LEVEL_TEXT: Record<PdfCompressLevel, { label: LocalizedText; hint: LocalizedText }> = {
  high: {
    label: PDF_COMPRESS_LEVEL_LABELS.high,
    hint: { zh: "圖片長邊最多 2400 像素，適合列印，檔案小得比較少。", en: "Images up to 2400 pixels on the long side. Good for printing; saves less space." },
  },
  standard: {
    label: PDF_COMPRESS_LEVEL_LABELS.standard,
    hint: { zh: "圖片長邊最多 1800 像素，在手機、電腦上看或上傳都清楚。", en: "Images up to 1800 pixels. Clear on phones and computers, and for uploading." },
  },
  small: {
    label: PDF_COMPRESS_LEVEL_LABELS.small,
    hint: { zh: "圖片長邊最多 1300 像素，檔案最小；掃描的小字可能比較模糊。", en: "Images up to 1300 pixels. Smallest file; small scanned text may look softer." },
  },
};

// 檢查結果不是 ok 時顯示的原因（文字跟常見問題「哪些 PDF 不能壓縮？」一致）
const STATUS_TEXT: Record<Exclude<PdfCompressFileStatus, "ok">, LocalizedText> = {
  needs_password: {
    zh: "要密碼才能打開，目前不支援。請先移除密碼再壓縮。",
    en: "Needs a password to open, which isn't supported yet. Remove the password first.",
  },
  no_modify: {
    zh: "製作的人設定了不允許修改內容，所以不能壓縮。",
    en: "The author doesn't allow changes to this file, so it can't be compressed.",
  },
  damaged: { zh: "檔案損壞，打不開。", en: "This file is damaged and can't be opened." },
  empty: { zh: "這個 PDF 沒有任何頁面。", en: "This PDF has no pages." },
  not_pdf: { zh: "這不是 PDF 檔案。", en: "This isn't a PDF file." },
  timeout: { zh: "檢查太久沒有完成，檔案可能有問題。", en: "Checking took too long. The file may have a problem." },
};

interface CompressItem {
  file: File;
  status: "checking" | PdfCompressFileStatus;
  pageCount: number;
  imageCount: number;
  hasSignature: boolean;
  fixedBytes: number;
}

interface CompressResult {
  blob: Blob;
  url: string;
  name: string;
  originalSize: number;
  // 實際換掉幾張圖片；0 代表只整理了檔案結構，換壓縮程度也不會更小
  changedCount: number;
}

type CompressStatus = "idle" | "compressing" | "done" | "error";

function isPdfFile(file: File) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

// 下載的檔名：原檔名＋-compressed.pdf
function getCompressedName(file: File) {
  const dot = file.name.lastIndexOf(".");
  let base = file.name;
  if (dot > 0) {
    base = file.name.substring(0, dot);
  }
  return `${base}-compressed.pdf`;
}

function fill(text: string, values: Record<string, string | number>) {
  let out = text;
  Object.keys(values).forEach((key) => {
    out = out.split(`{${key}}`).join(String(values[key]));
  });
  return out;
}

function getErrorText(err: unknown): LocalizedText {
  if (err instanceof PdfCompressError) {
    if (err.code === "TIMEOUT") {
      return TEXT.timeout;
    }
    if (err.code === "UNSUPPORTED") {
      return TEXT.unsupported;
    }
  }
  return TEXT.failed;
}

export default function PdfCompress() {
  const { t, lang } = useLanguage();
  const [item, setItem] = useState<CompressItem | null>(null);
  const [level, setLevel] = useState<PdfCompressLevel>("standard");
  const [targetSize, setTargetSize] = useState("");
  const [targetUnit, setTargetUnit] = useState<TargetSizeUnit>("MB");
  const [signatureAccepted, setSignatureAccepted] = useState(false);
  const [status, setStatus] = useState<CompressStatus>("idle");
  const [progress, setProgress] = useState<PdfCompressProgress | null>(null);
  const [result, setResult] = useState<CompressResult | null>(null);
  const [errorText, setErrorText] = useState<LocalizedText | null>(null);
  // SSG 規則：依瀏覽器狀態決定的值放在 effect 裡讀（見 PdfMerge.tsx）
  const [isInApp, setIsInApp] = useState(false);
  const [isApple, setIsApple] = useState(false);
  const [canSharePdf, setCanSharePdf] = useState(false);
  useEffect(() => {
    setIsInApp(isInAppBrowser());
    setIsApple(isAppleMobile());
    setCanSharePdf(canShareThese([new File(["%PDF"], "test.pdf", { type: "application/pdf" })]));
  }, []);
  const prefersShare = (isInApp || isApple) && canSharePdf;
  const isCompressing = status === "compressing";
  // 從文章點進來時網址帶的設定（lib/toolLinks.ts）
  const search = useSearch();
  const [linkedScenarioId] = useState(() => readScenarioId(search));
  const targetLinkHandled = useRef(false);
  const targetSizeKB = parseTargetSizeKB(targetSize, targetUnit);
  let targetBytes = 0;
  if (targetSizeKB !== null) {
    targetBytes = targetSizeKB * BYTES_PER_KB;
  }

  // 網址帶 ?target=5MB：進頁面時填入目標檔案大小，只做一次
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

  // 換了檔案或壓縮程度，之前的結果就不再對應，收起來，避免下載到舊的
  const resultRef = useRef<CompressResult | null>(null);
  const clearResult = () => {
    if (resultRef.current) {
      URL.revokeObjectURL(resultRef.current.url);
      resultRef.current = null;
    }
    setResult(null);
    setStatus("idle");
    setErrorText(null);
    setProgress(null);
  };
  useEffect(() => {
    return () => {
      if (resultRef.current) {
        URL.revokeObjectURL(resultRef.current.url);
      }
    };
  }, []);
  // 改了目標大小，之前的結果也不再對應
  useEffect(() => {
    clearResult();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetSize, targetUnit]);

  // 檢查是非同步的：檢查到一半換了檔案，舊的結果不寫回去
  const inspectToken = useRef(0);

  const handleFiles = (files: FileList | File[] | null) => {
    if (!files || isCompressing) return;
    const picked = Array.from(files).filter(isPdfFile);
    if (picked.length === 0) {
      toast.error(pickText(TEXT.notPdfPicked, lang));
      return;
    }
    if (picked.length > 1) {
      toast.message(pickText(TEXT.onlyFirst, lang));
    }
    const file = picked[0];
    if (file.size > MAX_COMPRESS_BYTES) {
      toast.error(pickText(TEXT.tooLarge, lang));
      return;
    }
    clearResult();
    setSignatureAccepted(false);
    setItem({ file, status: "checking", pageCount: 0, imageCount: 0, hasSignature: false, fixedBytes: file.size });
    inspectToken.current += 1;
    const token = inspectToken.current;
    inspectPdfForCompressFile(file).then((inspected) => {
      if (token !== inspectToken.current) {
        return;
      }
      setItem({ file, ...inspected });
    });
  };

  const removeItem = () => {
    inspectToken.current += 1;
    clearResult();
    setItem(null);
    setSignatureAccepted(false);
  };

  const chooseLevel = (value: PdfCompressLevel) => {
    if (value === level || isCompressing) return;
    setLevel(value);
    clearResult();
  };

  const isReady = item !== null && item.status === "ok";
  const needsSignatureConfirm = isReady && item !== null && item.hasSignature && !signatureAccepted;
  // 壓不到的部分已經超過目標：按下去也壓不到，先告訴使用者（留 5% 給 PDF 結構，跟 lib/pdfCompressCore.ts 一樣）
  const fixedTooLarge = isReady && item !== null && targetBytes > 0 && item.fixedBytes >= targetBytes * 0.95;
  const canCompress = isReady && !needsSignatureConfirm && !isCompressing && targetSizeKB !== null && !fixedTooLarge;

  // 填了目標大小、每頁分到的空間太少時提醒（跟 JPG 轉 PDF 同一條 170 KB 的線，lib/pdfSplitHint.ts）
  let splitHintText: string | null = null;
  if (isReady && item !== null && item.imageCount > 0 && targetSizeKB !== null && !fixedTooLarge) {
    const splitHint = getPdfSplitHint(targetSizeKB, item.pageCount);
    if (splitHint && splitHint.parts > 0) {
      splitHintText = fill(pickText(TEXT.splitHint, lang), { kb: splitHint.perPageKB, parts: splitHint.parts, per: splitHint.perPart });
    } else if (splitHint) {
      splitHintText = fill(pickText(TEXT.raiseTargetHint, lang), { kb: splitHint.perPageKB });
    }
  }

  const compress = async () => {
    if (!canCompress || item === null) return;
    // target_kb：有沒有用「目標檔案大小」（0 = 沒有；aws-v6.24.0，GA4 還沒登記這個參數）
    const eventParams = { tool: "pdf_compress", output_format: "pdf", page_count: item.pageCount, level, target_kb: targetSizeKB || 0 };
    setStatus("compressing");
    setErrorText(null);
    setProgress(null);
    trackEvent("convert_start", eventParams);
    try {
      const output = await compressPdfFile(item.file, level, targetBytes, setProgress);
      if (!output.reachable) {
        // 壓不到目標：跟 JPG 轉 PDF 一樣顯示錯誤、不給下載（Robert 2027/1/1 選 B）
        setErrorText({
          zh: fill(TEXT.targetUnreachable.zh, { target: formatTargetSize(targetSizeKB || 0), size: formatFileSize(output.blob.size) }),
          en: fill(TEXT.targetUnreachable.en, { target: formatTargetSize(targetSizeKB || 0), size: formatFileSize(output.blob.size) }),
        });
        setStatus("error");
        trackEvent("convert_fail", { ...eventParams, fail_reason: "TARGET_UNREACHABLE" });
        return;
      }
      const next = {
        blob: output.blob,
        url: URL.createObjectURL(output.blob),
        name: getCompressedName(item.file),
        originalSize: item.file.size,
        changedCount: output.changedCount,
      };
      resultRef.current = next;
      setResult(next);
      setStatus("done");
      // reduced：有沒有變小（1／0），用來看多少人的 PDF 其實壓不小
      let reduced = 0;
      if (output.blob.size < item.file.size) {
        reduced = 1;
      }
      trackEvent("convert_success", { ...eventParams, reduced });
    } catch (err) {
      console.error("[PdfCompress]", err);
      setErrorText(getErrorText(err));
      setStatus("error");
      let failReason = "unknown";
      if (err instanceof PdfCompressError) {
        failReason = err.code;
      }
      trackEvent("convert_fail", { ...eventParams, fail_reason: failReason });
    }
  };

  // 下載跟 PDF 合併一樣（iPhone、App 內建瀏覽器先打開分享選單；超過 50 MB 直接下載）
  const isSmaller = result !== null && result.blob.size < result.originalSize;
  const resultFitsShareSheet = result !== null && fitsShareSheet(result.blob.size);
  const downloadPdf = async () => {
    if (!result) return;
    if (prefersShare && resultFitsShareSheet) {
      trackDownloadClick("pdf_compress", "share");
      const file = new File([result.blob], result.name, { type: "application/pdf" });
      if ((await shareImages([file])) !== "unavailable") {
        return;
      }
    } else {
      trackDownloadClick("pdf_compress", "single");
    }
    if (isApple && !resultFitsShareSheet) {
      downloadWithoutPreview(result.blob, result.name);
      return;
    }
    triggerDownload(result.url, result.name);
  };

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

  let compressLabel = pickText(TEXT.compress, lang);
  if (isCompressing) {
    compressLabel = pickText(TEXT.compressing, lang);
    if (progress !== null && progress.total > 0) {
      if (progress.done < progress.total && progress.round > 1) {
        compressLabel = fill(pickText(TEXT.progressRound, lang), { done: progress.done + 1, total: progress.total, round: progress.round });
      } else if (progress.done < progress.total) {
        compressLabel = fill(pickText(TEXT.progress, lang), { done: progress.done + 1, total: progress.total });
      } else {
        compressLabel = pickText(TEXT.saving, lang);
      }
    }
  }

  let percent = 0;
  if (result !== null && result.originalSize > 0) {
    percent = Math.round((1 - result.blob.size / result.originalSize) * 100);
  }
  // 沒有換到任何圖片（純文字 PDF）或只小了一點：說明原因；有換到圖片才建議改選「最小」（純文字檔換程度也不會更小）
  const changedImages = result !== null && result.changedCount > 0;
  const showSlightOnly = !changedImages || percent < 10;
  // 填了目標大小時，大小由目標決定，不建議改選「最小」
  const showTryOtherLevel = changedImages && !showSlightOnly && level !== "small" && targetBytes === 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center space-x-2 text-sm text-slate-400 mb-6">
            <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-slate-600 font-medium">{pickText(TEXT.breadcrumb, lang)}</span>
          </div>

          <div className="flex flex-col md:flex-row gap-6 mb-8 items-start">
            <div className="w-12 h-12 shrink-0 bg-indigo-50 rounded-xl flex items-center justify-center">
              <FileDown className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">{pickText(TEXT.heading, lang)}</h1>
              <p className="text-slate-500">{pickText(TEXT.intro, lang)}</p>
            </div>
          </div>

          <div className="space-y-6">
            <div id={getWorkspaceId("pdf_compress")} className="scroll-mt-20">
              <UploadDropzone title={pickText(TEXT.dropTitle, lang)} accept="application/pdf,.pdf" onFiles={handleFiles}>
                <p className="text-sm text-slate-500">{pickText(TEXT.dropFormats, lang)}</p>
              </UploadDropzone>
            </div>

            <div className="space-y-2">
              <FileRetentionNote tool="pdf_compress" />
              <ScenarioJumpLink tool="pdf_compress" />
            </div>

            {item && (
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
                <div className="p-4 flex items-center gap-3 border-b border-slate-100">
                  <div className="w-10 h-12 shrink-0 bg-slate-100 rounded-md border border-slate-200 flex items-center justify-center text-slate-400">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-grow">
                    <p className="font-medium text-slate-900 truncate" title={item.file.name}>{item.file.name}</p>
                    <p className="text-xs text-slate-500">
                      {item.status === "checking" && (
                        <span className="inline-flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          {formatFileSize(item.file.size)} · {pickText(TEXT.checking, lang)}
                        </span>
                      )}
                      {item.status === "ok" &&
                        fill(pickText(TEXT.fileSummary, lang), { size: formatFileSize(item.file.size), pages: item.pageCount, images: item.imageCount })}
                      {item.status !== "checking" && item.status !== "ok" && (
                        <span className="text-red-600">{pickText(STATUS_TEXT[item.status], lang)}</span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`${pickText(TEXT.remove, lang)} ${item.file.name}`}
                    onClick={removeItem}
                    disabled={isCompressing}
                    className="p-2.5 sm:p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 rounded-md transition-colors disabled:opacity-30"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {isReady && (
                  <div className="p-4 space-y-4">
                    {item.imageCount === 0 && (
                      <p className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-md px-3 py-2">
                        <Info className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>{pickText(TEXT.noImages, lang)}</span>
                      </p>
                    )}

                    {item.hasSignature && (
                      <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 space-y-2">
                        <p className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                          <span>{pickText(TEXT.signatureWarning, lang)}</span>
                        </p>
                        <label className="flex items-center gap-2 cursor-pointer ml-6">
                          <input
                            type="checkbox"
                            checked={signatureAccepted}
                            disabled={isCompressing}
                            onChange={(event) => {
                              setSignatureAccepted(event.target.checked);
                            }}
                            className="accent-indigo-600"
                          />
                          <span>{pickText(TEXT.signatureConfirm, lang)}</span>
                        </label>
                      </div>
                    )}

                    <fieldset disabled={isCompressing}>
                      <legend className="text-sm font-medium text-slate-900 mb-2">{pickText(TEXT.levelLabel, lang)}</legend>
                      <div className="grid sm:grid-cols-3 gap-3">
                        {PDF_COMPRESS_LEVELS.map((value) => {
                          let optionClass = "border-slate-200 hover:border-indigo-200";
                          if (value === level) {
                            optionClass = "border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500";
                          }
                          return (
                            <label key={value} className={`block rounded-lg border p-3 cursor-pointer transition-colors ${optionClass}`}>
                              <span className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name="pdf-compress-level"
                                  value={value}
                                  checked={value === level}
                                  onChange={() => chooseLevel(value)}
                                  className="accent-indigo-600"
                                />
                                <span className="font-medium text-slate-900 text-sm">{pickText(LEVEL_TEXT[value].label, lang)}</span>
                              </span>
                              <span className="block text-xs text-slate-500 mt-1 ml-6">{pickText(LEVEL_TEXT[value].hint, lang)}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>

                    <div>
                      <label htmlFor="pdf-compress-target" className="block text-sm font-medium text-slate-900 mb-1.5">
                        {pickText(TEXT.targetSize, lang)}
                      </label>
                      <div className="flex gap-2 max-w-xs">
                        <input
                          id="pdf-compress-target"
                          type="text"
                          autoComplete="off"
                          inputMode="decimal"
                          placeholder={pickText(TEXT.targetPlaceholder, lang)}
                          value={targetSize}
                          disabled={isCompressing}
                          onChange={(event) => setTargetSize(event.target.value)}
                          aria-invalid={targetSizeKB === null}
                          aria-describedby="pdf-compress-target-hint"
                          className="flex h-9 w-full min-w-0 rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                        />
                        <select
                          aria-label={pickText(TEXT.targetUnit, lang)}
                          value={targetUnit}
                          disabled={isCompressing}
                          onChange={(event) => setTargetUnit(event.target.value as TargetSizeUnit)}
                          className="h-9 shrink-0 rounded-md border border-slate-200 bg-transparent px-2 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                        >
                          <option value="MB">MB</option>
                          <option value="KB">KB</option>
                        </select>
                      </div>
                      {targetSizeKB === null && <p className="text-xs text-red-500 mt-1.5">{pickText(TARGET_SIZE_ERROR, lang)}</p>}
                      <p id="pdf-compress-target-hint" className="text-xs text-slate-500 mt-1.5">
                        {pickText(TEXT.targetHint, lang)}
                      </p>
                    </div>

                    {fixedTooLarge && item !== null && (
                      <p role="alert" className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>
                          {fill(pickText(TEXT.fixedTooLarge, lang), { size: formatFileSize(item.fixedBytes), target: formatTargetSize(targetSizeKB || 0) })}
                        </span>
                      </p>
                    )}

                    {splitHintText && (
                      <p role="note" className="flex items-start gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>{splitHintText}</span>
                      </p>
                    )}

                    <Button onClick={compress} disabled={!canCompress} className="w-full sm:w-auto">
                      {isCompressing && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      {!isCompressing && <FileDown className="w-4 h-4 mr-2" />}
                      {compressLabel}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {result && status === "done" && isSmaller && (
              <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-5 shadow-sm" role="status">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-start gap-3 flex-grow min-w-0">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{pickText(TEXT.done, lang)}</p>
                      <p className="text-sm text-slate-600 truncate" title={result.name}>{result.name}</p>
                      <p className="text-sm text-slate-500">
                        {fill(pickText(TEXT.sizeChange, lang), {
                          before: formatFileSize(result.originalSize),
                          after: formatFileSize(result.blob.size),
                          percent,
                        })}
                      </p>
                    </div>
                  </div>
                  <Button onClick={downloadPdf} className="shrink-0 bg-indigo-600 hover:bg-indigo-700 shadow-sm">
                    <Download className="w-4 h-4 mr-1.5" />
                    {pickText(TEXT.download, lang)}
                  </Button>
                </div>
                {showSlightOnly && <p className="text-sm text-slate-600 mt-3">{pickText(TEXT.slightOnly, lang)}</p>}
                {showTryOtherLevel && <p className="text-sm text-slate-500 mt-3">{pickText(TEXT.tryOtherLevel, lang)}</p>}
                {downloadHint && <p className="text-sm text-slate-600 mt-3">{pickText(downloadHint, lang)}</p>}
              </div>
            )}

            {result && status === "done" && !isSmaller && (
              <div className="bg-amber-50 rounded-xl border border-amber-200 p-4 flex items-start gap-2 text-sm text-amber-800" role="status">
                <Info className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{pickText(TEXT.notSmaller, lang)}</span>
              </div>
            )}

            {status === "error" && errorText && (
              <div className="bg-red-50 rounded-xl border border-red-200 p-4 flex items-start gap-2 text-sm text-red-700" role="alert">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{pickText(errorText, lang)}</span>
              </div>
            )}
          </div>

          <ScenarioPresets
            tool="pdf_compress"
            scenarios={pdfCompressScenarios}
            currentPreset={{ level, targetSizeKB: targetSizeKB || 0 }}
            describePreset={(preset, presetLang) => describePdfCompressPreset(preset, presetLang)}
            linkedScenarioId={linkedScenarioId}
            onApply={(preset) => {
              setLevel(preset.level);
              const target = splitTargetSize(preset.targetSizeKB);
              setTargetSize(target.value);
              setTargetUnit(target.unit);
              clearResult();
            }}
          />

          <ToolFaq tool="pdf_compress" />
        </div>
      </main>

      <Footer />
    </div>
  );
}
