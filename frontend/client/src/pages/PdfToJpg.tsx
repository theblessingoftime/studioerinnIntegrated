// PDF 轉 JPG（aws-v6.18.0）：PDF 每一頁存成一張 JPG，全部在使用者的裝置上處理。
// 流程與規則見 lib/pdfToJpg.ts。
//
// 一次處理一個 PDF：選檔 → 打開（要密碼就顯示密碼框）→ 選解析度 → 轉換 → 下載。
// 版面跟 PDF 合併一樣只有一欄：設定只有解析度一項，不需要左右兩欄。
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, ChevronRight, Download, FileImage, FileText, Loader2, Lock, Square, X } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { UploadDropzone } from "@/components/UploadDropzone";
import { FileRetentionNote } from "@/components/FileRetentionNote";
import { ToolFaq } from "@/components/ToolFaq";
import { useLanguage } from "@/contexts/LanguageContext";
import { trackDownloadClick, trackEvent } from "@/lib/analytics";
import { canShareThese, fitsShareSheet, isAppleMobile, isInAppBrowser, shareImages } from "@/lib/saveImage";
import { formatFileSize, triggerDownload } from "@/lib/mediaApi";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { createZip } from "@/lib/zip";
import { parsePageRange } from "@/lib/pageRange";
import {
  MAX_PDF_TO_JPG_BYTES,
  MAX_PDF_TO_JPG_PAGES,
  PDF_TO_JPG_DPIS,
  PdfToJpgError,
  closePdf,
  convertPdfPages,
  getDefaultPages,
  getPageFileName,
  getZipFileName,
  openPdf,
  type JpgPage,
  type OpenedPdf,
  type PdfToJpgDpi,
} from "@/lib/pdfToJpg";

const TEXT = {
  breadcrumb: { zh: "PDF 轉 JPG", en: "PDF to JPG" },
  heading: { zh: "PDF 轉 JPG：每一頁存成一張圖片", en: "PDF to JPG: save every page as an image" },
  intro: {
    zh: "把 PDF 的每一頁轉成 JPG 圖片，可以選螢幕用的 150 dpi 或列印用的 300 dpi。PDF 在你的裝置上處理，不用上傳。",
    en: "Turn every page of a PDF into a JPG image, at 150 dpi for screens or 300 dpi for printing. The PDF is processed on your device, with no upload.",
  },
  dropTitle: { zh: "點擊或拖曳 PDF 至此", en: "Click or drag a PDF here" },
  dropFormats: {
    zh: `一次一個 PDF，最大 ${MAX_PDF_TO_JPG_BYTES / 1024 / 1024}MB，最多轉 ${MAX_PDF_TO_JPG_PAGES} 頁`,
    en: `One PDF at a time, up to ${MAX_PDF_TO_JPG_BYTES / 1024 / 1024}MB, up to ${MAX_PDF_TO_JPG_PAGES} pages`,
  },
  notPdfPicked: { zh: "請選擇 PDF 檔案", en: "Please choose a PDF file" },
  onlyFirst: { zh: "一次轉一個 PDF，只加入第一個", en: "One PDF at a time. Only the first one was added." },
  tooLarge: {
    zh: `PDF 不能超過 ${MAX_PDF_TO_JPG_BYTES / 1024 / 1024}MB`,
    en: `The PDF can't be larger than ${MAX_PDF_TO_JPG_BYTES / 1024 / 1024}MB`,
  },
  opening: { zh: "打開中…", en: "Opening…" },
  passwordTitle: { zh: "這個 PDF 要密碼才能打開", en: "This PDF needs a password to open" },
  passwordHint: {
    zh: "密碼只用來在你的裝置上打開這個 PDF，不會上傳，也不會保存。",
    en: "The password is only used to open this PDF on your device. It isn't uploaded or saved.",
  },
  passwordLabel: { zh: "PDF 密碼", en: "PDF password" },
  passwordOpen: { zh: "打開", en: "Open" },
  wrongPassword: { zh: "密碼不對，請再試一次。", en: "That password isn't right. Please try again." },
  dpiLabel: { zh: "解析度", en: "Resolution" },
  convert: { zh: "轉成 JPG", en: "Convert to JPG" },
  stop: { zh: "停止", en: "Stop" },
  done: { zh: "JPG 已完成", en: "Your JPGs are ready" },
  saveImages: { zh: "儲存圖片", en: "Save Images" },
  downloadJpg: { zh: "下載 JPG", en: "Download JPG" },
  downloadZip: { zh: "下載 ZIP", en: "Download ZIP" },
  packaging: { zh: "打包中…", en: "Packaging…" },
  shareHint: {
    zh: "按下後會打開分享選單，選「儲存影像」就會存到照片。",
    en: "This opens the share menu. Choose Save Image to save to Photos.",
  },
  zipHint: {
    zh: "ZIP 是一個壓縮檔，裡面是每一頁的 JPG，解壓縮後就能使用。",
    en: "The ZIP contains one JPG per page. Unzip it to use the images.",
  },
  inAppHint: {
    zh: "如果按了沒有反應，請改用 Safari 或 Chrome 打開這個網頁再下載。",
    en: "If nothing happens, open this page in Safari or Chrome and download again.",
  },
  zipFailed: { zh: "打包失敗，請再試一次。", en: "Couldn't create the ZIP. Please try again." },
  removeFile: { zh: "換一個 PDF", en: "Choose another PDF" },
  // aws-v6.19.0：指定頁碼（lib/pageRange.ts）
  pagesLabel: { zh: "要轉哪些頁", en: "Pages to convert" },
  pagesAll: { zh: "全部", en: "All pages" },
  pagesRange: { zh: "指定頁碼", en: "Choose pages" },
  rangeLabel: { zh: "頁碼", en: "Page numbers" },
  rangePlaceholder: { zh: "例如 1-3, 8, 201-250", en: "e.g. 1-3, 8, 201-250" },
  rangeHint: {
    zh: "用逗號分開，連續的頁用 - 連起來。",
    en: "Separate with commas; use - for a run of pages.",
  },
  rangeInvalid: { zh: "看不懂「{part}」，請用 1-3, 8 這種寫法。", en: "Couldn't read \"{part}\". Use a format like 1-3, 8." },
  rangeOutOfRange: {
    zh: "「{part}」超出範圍，這個 PDF 只有第 1～{count} 頁。",
    en: "\"{part}\" is out of range. This PDF has pages 1–{count}.",
  },
  rangeTooMany: {
    zh: `選了 {selected} 頁，一次最多 ${MAX_PDF_TO_JPG_PAGES} 頁，請分次轉換。`,
    en: `{selected} pages selected. Up to ${MAX_PDF_TO_JPG_PAGES} pages at a time, so please convert in batches.`,
  },
} satisfies Record<string, LocalizedText>;

const DPI_TEXT: Record<PdfToJpgDpi, { label: LocalizedText; hint: LocalizedText }> = {
  150: {
    label: { zh: "150 dpi（建議）", en: "150 dpi (recommended)" },
    hint: { zh: "適合在手機、電腦上看，或傳 LINE、Email。", en: "For phones, computers, messaging, and email." },
  },
  300: {
    label: { zh: "300 dpi（列印）", en: "300 dpi (print)" },
    hint: { zh: "列印用，字最清楚，但檔案會大好幾倍。", en: "For printing. Sharpest text, but files are several times larger." },
  },
};

// 打開或轉換失敗時顯示的原因（文字跟常見問題「為什麼有些 PDF 轉不了？」一致）
const ERROR_TEXT: Record<Exclude<PdfToJpgError["code"], "NEEDS_PASSWORD" | "WRONG_PASSWORD" | "CANCELLED">, LocalizedText> = {
  NOT_PDF: { zh: "這不是 PDF 檔案。", en: "This isn't a PDF file." },
  DAMAGED: { zh: "檔案損壞，打不開。", en: "This file is damaged and can't be opened." },
  EMPTY: { zh: "這個 PDF 沒有任何頁面。", en: "This PDF has no pages." },
  LOAD_FAILED: {
    zh: "轉換工具沒有載入完成，請檢查網路後重新整理頁面。",
    en: "The converter didn't finish loading. Check your connection and reload the page.",
  },
  TIMEOUT: {
    zh: "處理太久沒有完成，可能是檔案有問題，或手機記憶體不夠。請改用 150 dpi，或重新整理頁面後再試一次。",
    en: "This took too long. The file may have a problem, or the device ran out of memory. Try 150 dpi, or reload the page and try again.",
  },
  PAGE_FAILED: {
    zh: "第 {n} 頁轉換失敗，這一頁的內容可能有問題。",
    en: "Page {n} couldn't be converted. Its content may have a problem.",
  },
  OUTPUT_TOO_LARGE: {
    zh: "轉出來的圖片太大，裝置的記憶體可能不夠。請改用 150 dpi 再試一次。",
    en: "The images are too large for this device's memory. Please try 150 dpi.",
  },
};

function isPdfFile(file: File) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

function getErrorMessage(err: unknown, lang: string): string {
  let code: keyof typeof ERROR_TEXT = "DAMAGED";
  let pageNumber: number | null = null;
  if (err instanceof PdfToJpgError && err.code in ERROR_TEXT) {
    code = err.code as keyof typeof ERROR_TEXT;
    pageNumber = err.pageNumber;
  }
  let message = pickText(ERROR_TEXT[code], lang);
  if (code === "TIMEOUT" && pageNumber !== null) {
    message = `${pickText(ERROR_TEXT.PAGE_FAILED, lang).replace("{n}", String(pageNumber))} ${message}`;
  } else {
    message = message.replace("{n}", String(pageNumber));
  }
  return message;
}

type OpenStatus = "idle" | "opening" | "needs_password" | "ready" | "error";
type ConvertStatus = "idle" | "converting" | "done" | "error";

interface ConvertResult {
  pages: JpgPage[];
  totalBytes: number;
  // 第一張的預覽圖網址，換檔案、離開頁面時釋放
  previewUrl: string;
  dpi: PdfToJpgDpi;
  // 這份 PDF 的總頁數：決定檔名的頁碼補幾個 0（lib/pdfToJpg.ts 的 getPageFileName）
  pageCount: number;
}

type PageMode = "all" | "range";

export default function PdfToJpg() {
  const { t, lang } = useLanguage();
  const [file, setFile] = useState<File | null>(null);
  const [opened, setOpened] = useState<OpenedPdf | null>(null);
  const [openStatus, setOpenStatus] = useState<OpenStatus>("idle");
  const [openError, setOpenError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [wrongPassword, setWrongPassword] = useState(false);
  const [dpi, setDpi] = useState<PdfToJpgDpi>(150);
  const [pageMode, setPageMode] = useState<PageMode>("all");
  const [rangeText, setRangeText] = useState("");
  const [convertStatus, setConvertStatus] = useState<ConvertStatus>("idle");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [isPackaging, setIsPackaging] = useState(false);
  const cancelRef = useRef(false);
  // 轉完時把結果捲到畫面裡：手機上結果在按鈕下方，不捲的話使用者看不到已經完成
  const resultBoxRef = useRef<HTMLDivElement>(null);
  // 每次選新檔案、換檔案都加 1。打開 PDF 要一點時間，回來時編號不一樣，代表使用者已經換掉或移除這個檔案，結果就不用了
  const openTokenRef = useRef(0);
  // 依瀏覽器狀態決定的值放在 effect 裡讀（SSG 規則：預先產生 HTML 時沒有 navigator）
  const [isInApp, setIsInApp] = useState(false);
  const [isApple, setIsApple] = useState(false);
  const [canShareJpg, setCanShareJpg] = useState(false);
  useEffect(() => {
    setIsInApp(isInAppBrowser());
    setIsApple(isAppleMobile());
    setCanShareJpg(canShareThese([new File(["x"], "test.jpg", { type: "image/jpeg" })]));
  }, []);
  // iPhone、App 內建瀏覽器：用分享選單存到照片，比下載 ZIP 方便（App 內建瀏覽器也不能下載 ZIP）
  const prefersShare = (isInApp || isApple) && canShareJpg;
  const isConverting = convertStatus === "converting";

  // 離開頁面時關掉 PDF、釋放預覽圖
  const openedRef = useRef(opened);
  const resultRef = useRef(result);
  useEffect(() => {
    openedRef.current = opened;
  }, [opened]);
  useEffect(() => {
    resultRef.current = result;
  }, [result]);
  useEffect(() => {
    return () => {
      cancelRef.current = true;
      if (openedRef.current) {
        closePdf(openedRef.current);
      }
      if (resultRef.current) {
        URL.revokeObjectURL(resultRef.current.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (convertStatus === "done" && resultBoxRef.current) {
      resultBoxRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [convertStatus]);

  const clearResult = () => {
    setResult((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous.previewUrl);
      }
      return null;
    });
    setConvertStatus("idle");
    setConvertError(null);
  };

  const resetFile = () => {
    cancelRef.current = true;
    openTokenRef.current += 1;
    if (opened) {
      closePdf(opened);
    }
    clearResult();
    setOpened(null);
    setFile(null);
    setOpenStatus("idle");
    setOpenError(null);
    setPassword("");
    setWrongPassword(false);
    setPageMode("all");
    setRangeText("");
  };

  // 打開 PDF；要密碼時停在密碼框，使用者按「打開」再用同一個函式重試
  const tryOpen = async (target: File, typedPassword: string) => {
    openTokenRef.current += 1;
    const token = openTokenRef.current;
    setOpenStatus("opening");
    setOpenError(null);
    try {
      const doc = await openPdf(target, typedPassword);
      if (token !== openTokenRef.current) {
        closePdf(doc);
        return;
      }
      setOpened(doc);
      setOpenStatus("ready");
      setPassword("");
      setWrongPassword(false);
    } catch (err) {
      if (token !== openTokenRef.current) {
        return;
      }
      if (err instanceof PdfToJpgError && err.code === "NEEDS_PASSWORD") {
        setOpenStatus("needs_password");
        return;
      }
      if (err instanceof PdfToJpgError && err.code === "WRONG_PASSWORD") {
        setOpenStatus("needs_password");
        setWrongPassword(true);
        return;
      }
      console.error("[PdfToJpg] open", err);
      setOpenError(getErrorMessage(err, lang));
      setOpenStatus("error");
    }
  };

  const handleFiles = (files: FileList | File[] | null) => {
    if (!files || isConverting) return;
    const picked = Array.from(files).filter(isPdfFile);
    if (picked.length === 0) {
      toast.error(pickText(TEXT.notPdfPicked, lang));
      return;
    }
    if (picked.length > 1) {
      toast(pickText(TEXT.onlyFirst, lang));
    }
    const target = picked[0];
    if (target.size > MAX_PDF_TO_JPG_BYTES) {
      toast.error(pickText(TEXT.tooLarge, lang));
      return;
    }
    resetFile();
    cancelRef.current = false;
    setFile(target);
    tryOpen(target, "");
  };

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    if (!file || password === "") return;
    tryOpen(file, password);
  };

  // 解析度改了，之前轉的圖片就不再對應，收起來，避免下載到舊的
  const chooseDpi = (value: PdfToJpgDpi) => {
    if (value === dpi || isConverting) return;
    setDpi(value);
    clearResult();
  };

  // 選的頁改了，之前轉的圖片也不再對應
  const choosePageMode = (value: PageMode) => {
    if (value === pageMode || isConverting) return;
    setPageMode(value);
    clearResult();
  };

  const changeRangeText = (value: string) => {
    setRangeText(value);
    clearResult();
  };

  // 這次要轉的頁。指定頁碼有問題時 selectedPages 是空的，rangeError 說明原因（還沒填不算錯，只是不能按轉換）
  let selectedPages: number[] = [];
  let rangeError: string | null = null;
  if (opened && pageMode === "all") {
    selectedPages = getDefaultPages(opened.pageCount);
  } else if (opened) {
    const parsed = parsePageRange(rangeText, opened.pageCount);
    if (parsed.ok && parsed.pages.length > MAX_PDF_TO_JPG_PAGES) {
      rangeError = pickText(TEXT.rangeTooMany, lang).replace("{selected}", String(parsed.pages.length));
    } else if (parsed.ok) {
      selectedPages = parsed.pages;
    } else if (parsed.error === "INVALID") {
      rangeError = pickText(TEXT.rangeInvalid, lang).replace("{part}", parsed.detail);
    } else if (parsed.error === "OUT_OF_RANGE") {
      rangeError = pickText(TEXT.rangeOutOfRange, lang).replace("{part}", parsed.detail).replace("{count}", String(opened.pageCount));
    }
  }
  const pagesToConvert = selectedPages.length;

  const convert = async () => {
    if (!opened || !file || isConverting || pagesToConvert === 0) return;
    cancelRef.current = false;
    clearResult();
    setConvertStatus("converting");
    setProgress({ done: 0, total: pagesToConvert });
    // page_selection：all = 全部；range = 指定頁碼（aws-v6.19.0），看有多少人用到指定頁碼
    const eventParams = { tool: "pdf_to_jpg", output_format: "jpg", page_count: pagesToConvert, dpi, page_selection: pageMode };
    trackEvent("convert_start", eventParams);
    try {
      const pages = await convertPdfPages(opened, {
        dpi,
        pages: selectedPages,
        onProgress: (done, total) => setProgress({ done, total }),
        isCancelled: () => cancelRef.current,
      });
      const totalBytes = pages.reduce((sum, page) => sum + page.blob.size, 0);
      setResult({ pages, totalBytes, previewUrl: URL.createObjectURL(pages[0].blob), dpi, pageCount: opened.pageCount });
      setConvertStatus("done");
      trackEvent("convert_success", eventParams);
    } catch (err) {
      if (err instanceof PdfToJpgError && err.code === "CANCELLED") {
        setConvertStatus("idle");
        return;
      }
      console.error("[PdfToJpg] convert", err);
      setConvertError(getErrorMessage(err, lang));
      setConvertStatus("error");
      let failReason = "unknown";
      if (err instanceof PdfToJpgError) {
        failReason = err.code;
      }
      trackEvent("convert_fail", { ...eventParams, fail_reason: failReason });
    }
  };

  const stopConvert = () => {
    cancelRef.current = true;
  };

  const resultFiles = () => {
    if (!result || !file) return [];
    return result.pages.map((page) => new File([page.blob], getPageFileName(file.name, page.pageNumber, result.pageCount), { type: "image/jpeg" }));
  };

  const canShareResult = result !== null && prefersShare && fitsShareSheet(result.totalBytes);

  // iPhone、App 內建瀏覽器：分享選單一次存全部圖片（超過 50MB 分享選單打不開，改下載 ZIP，見 lib/saveImage.ts）
  const saveWithShare = async () => {
    if (!result) return;
    trackDownloadClick("pdf_to_jpg", "share");
    if ((await shareImages(resultFiles())) === "unavailable") {
      downloadFiles();
    }
  };

  // 一頁：直接下載 JPG；多頁：在瀏覽器裡打包成 ZIP（lib/zip.ts，不送到後端）
  const downloadFiles = async () => {
    if (!result || !file) return;
    if (result.pages.length === 1) {
      const url = URL.createObjectURL(result.pages[0].blob);
      triggerDownload(url, getPageFileName(file.name, result.pages[0].pageNumber, result.pageCount));
      setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
      return;
    }
    setIsPackaging(true);
    try {
      const zip = await createZip(resultFiles().map((item) => ({ name: item.name, blob: item })));
      const url = URL.createObjectURL(zip);
      triggerDownload(url, getZipFileName(file.name));
      setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
    } catch (err) {
      console.error("[PdfToJpg] zip", err);
      toast.error(pickText(TEXT.zipFailed, lang));
    } finally {
      setIsPackaging(false);
    }
  };

  const handleDownloadClick = () => {
    if (result && result.pages.length === 1) {
      trackDownloadClick("pdf_to_jpg", "single");
    } else {
      trackDownloadClick("pdf_to_jpg", "all");
    }
    downloadFiles();
  };

  let downloadLabel = pickText(TEXT.downloadZip, lang);
  if (result && result.pages.length === 1) {
    downloadLabel = pickText(TEXT.downloadJpg, lang);
  }
  if (isPackaging) {
    downloadLabel = pickText(TEXT.packaging, lang);
  }

  let downloadHint: LocalizedText | null = null;
  if (canShareResult) {
    downloadHint = TEXT.shareHint;
  } else if (isInApp) {
    downloadHint = TEXT.inAppHint;
  } else if (result && result.pages.length > 1) {
    downloadHint = TEXT.zipHint;
  }

  // 分享選單是主要按鈕時，下載 ZIP 改成次要（外框）按鈕
  let downloadVariant: "default" | "outline" = "default";
  let downloadClass = "bg-indigo-600 hover:bg-indigo-700 shadow-sm";
  if (canShareResult) {
    downloadVariant = "outline";
    downloadClass = "";
  }

  let progressPercent = 0;
  if (progress.total > 0) {
    progressPercent = Math.round((progress.done / progress.total) * 100);
  }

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
              <FileImage className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">{pickText(TEXT.heading, lang)}</h1>
              <p className="text-slate-500">{pickText(TEXT.intro, lang)}</p>
            </div>
          </div>

          <div className="space-y-6">
            {!file && (
              <UploadDropzone title={pickText(TEXT.dropTitle, lang)} accept="application/pdf,.pdf" onFiles={handleFiles}>
                <p className="text-sm text-slate-500">{pickText(TEXT.dropFormats, lang)}</p>
              </UploadDropzone>
            )}

            <FileRetentionNote tool="pdf_to_jpg" />

            {file && (
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-4 flex items-center gap-3 border-b border-slate-200 bg-slate-50">
                  <div className="w-10 h-12 shrink-0 bg-white rounded-md border border-slate-200 flex items-center justify-center text-slate-400">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-grow">
                    <p className="font-medium text-slate-900 truncate" title={file.name}>{file.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatFileSize(file.size)}
                      {opened && t(` · ${opened.pageCount} 頁`, ` · ${opened.pageCount} pages`)}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={pickText(TEXT.removeFile, lang)}
                    title={pickText(TEXT.removeFile, lang)}
                    onClick={resetFile}
                    disabled={isConverting}
                    className="p-2.5 sm:p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 rounded-md transition-colors disabled:opacity-30"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-5">
                  {openStatus === "opening" && (
                    <p className="flex items-center gap-2 text-sm text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {pickText(TEXT.opening, lang)}
                    </p>
                  )}

                  {openStatus === "error" && openError && (
                    <p className="flex items-start gap-2 text-sm text-red-700" role="alert">
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{openError}</span>
                    </p>
                  )}

                  {openStatus === "needs_password" && (
                    <form onSubmit={submitPassword} className="space-y-3">
                      <p className="flex items-center gap-2 font-medium text-slate-900">
                        <Lock className="w-4 h-4 text-slate-500" />
                        {pickText(TEXT.passwordTitle, lang)}
                      </p>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <label className="sr-only" htmlFor="pdf-password">{pickText(TEXT.passwordLabel, lang)}</label>
                        <input
                          id="pdf-password"
                          type="password"
                          autoComplete="off"
                          value={password}
                          onChange={(event) => {
                            setPassword(event.target.value);
                            setWrongPassword(false);
                          }}
                          placeholder={pickText(TEXT.passwordLabel, lang)}
                          className="flex-grow min-w-0 h-10 rounded-md border border-slate-300 px-3 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                        />
                        <Button type="submit" disabled={password === ""} className="shrink-0 bg-indigo-600 hover:bg-indigo-700">
                          {pickText(TEXT.passwordOpen, lang)}
                        </Button>
                      </div>
                      {wrongPassword && (
                        <p className="text-sm text-red-600" role="alert">{pickText(TEXT.wrongPassword, lang)}</p>
                      )}
                      <p className="text-xs text-slate-500">{pickText(TEXT.passwordHint, lang)}</p>
                    </form>
                  )}

                  {openStatus === "ready" && opened && (
                    <>
                      {opened.pageCount > MAX_PDF_TO_JPG_PAGES && (
                        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-md px-3 py-2">
                          {t(
                            `這個 PDF 有 ${opened.pageCount} 頁，一次最多轉 ${MAX_PDF_TO_JPG_PAGES} 頁。選「全部」會轉第 1～${MAX_PDF_TO_JPG_PAGES} 頁，其他頁請用「指定頁碼」，例如 ${MAX_PDF_TO_JPG_PAGES + 1}-${Math.min(opened.pageCount, MAX_PDF_TO_JPG_PAGES * 2)}。`,
                            `This PDF has ${opened.pageCount} pages. Up to ${MAX_PDF_TO_JPG_PAGES} pages are converted at a time. All pages converts pages 1–${MAX_PDF_TO_JPG_PAGES}; for the rest, use Choose pages, e.g. ${MAX_PDF_TO_JPG_PAGES + 1}-${Math.min(opened.pageCount, MAX_PDF_TO_JPG_PAGES * 2)}.`
                          )}
                        </p>
                      )}

                      <fieldset disabled={isConverting}>
                        <legend className="text-sm font-medium text-slate-900 mb-2">{pickText(TEXT.dpiLabel, lang)}</legend>
                        <div className="grid sm:grid-cols-2 gap-3">
                          {PDF_TO_JPG_DPIS.map((value) => {
                            let optionClass = "border-slate-200 hover:border-indigo-200";
                            if (value === dpi) {
                              optionClass = "border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500";
                            }
                            return (
                              <label key={value} className={`block rounded-lg border p-3 cursor-pointer transition-colors ${optionClass}`}>
                                <span className="flex items-center gap-2">
                                  <input
                                    type="radio"
                                    name="pdf-to-jpg-dpi"
                                    value={value}
                                    checked={value === dpi}
                                    onChange={() => chooseDpi(value)}
                                    className="accent-indigo-600"
                                  />
                                  <span className="font-medium text-slate-900 text-sm">{pickText(DPI_TEXT[value].label, lang)}</span>
                                </span>
                                <span className="block text-xs text-slate-500 mt-1 ml-6">{pickText(DPI_TEXT[value].hint, lang)}</span>
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>

                      {/* aws-v6.19.0：全部，或指定頁碼（lib/pageRange.ts） */}
                      <fieldset disabled={isConverting}>
                        <legend className="text-sm font-medium text-slate-900 mb-2">{pickText(TEXT.pagesLabel, lang)}</legend>
                        <div className="flex flex-wrap gap-x-6 gap-y-2">
                          <label className="flex items-center gap-2 text-sm text-slate-900 cursor-pointer">
                            <input
                              type="radio"
                              name="pdf-to-jpg-pages"
                              value="all"
                              checked={pageMode === "all"}
                              onChange={() => choosePageMode("all")}
                              className="accent-indigo-600"
                            />
                            {pickText(TEXT.pagesAll, lang)}
                            <span className="text-slate-500">
                              {t(
                                `（第 1～${Math.min(opened.pageCount, MAX_PDF_TO_JPG_PAGES)} 頁）`,
                                ` (pages 1–${Math.min(opened.pageCount, MAX_PDF_TO_JPG_PAGES)})`
                              )}
                            </span>
                          </label>
                          <label className="flex items-center gap-2 text-sm text-slate-900 cursor-pointer">
                            <input
                              type="radio"
                              name="pdf-to-jpg-pages"
                              value="range"
                              checked={pageMode === "range"}
                              onChange={() => choosePageMode("range")}
                              className="accent-indigo-600"
                            />
                            {pickText(TEXT.pagesRange, lang)}
                          </label>
                        </div>
                        {pageMode === "range" && (
                          <div className="mt-3 space-y-1.5">
                            <label className="sr-only" htmlFor="pdf-page-range">{pickText(TEXT.rangeLabel, lang)}</label>
                            <input
                              id="pdf-page-range"
                              type="text"
                              autoComplete="off"
                              value={rangeText}
                              onChange={(event) => changeRangeText(event.target.value)}
                              placeholder={pickText(TEXT.rangePlaceholder, lang)}
                              aria-invalid={rangeError !== null}
                              aria-describedby="pdf-page-range-hint"
                              className="w-full h-10 rounded-md border border-slate-300 px-3 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                            />
                            {rangeError && (
                              <p className="text-sm text-red-600" role="alert">{rangeError}</p>
                            )}
                            <p id="pdf-page-range-hint" className="text-xs text-slate-500">{pickText(TEXT.rangeHint, lang)}</p>
                          </div>
                        )}
                      </fieldset>

                      {!isConverting && (
                        <Button onClick={convert} disabled={pagesToConvert === 0} className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700">
                          <FileImage className="w-4 h-4 mr-2" />
                          {pickText(TEXT.convert, lang)}
                          {pagesToConvert > 0 && t(`（${pagesToConvert} 頁）`, ` (${pagesToConvert} pages)`)}
                        </Button>
                      )}

                      {isConverting && (
                        <div className="space-y-2" role="status">
                          <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
                            <span className="flex items-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              {t(`轉換中… ${progress.done}／${progress.total} 頁`, `Converting… ${progress.done} of ${progress.total} pages`)}
                            </span>
                            <Button variant="outline" size="sm" onClick={stopConvert}>
                              <Square className="w-3.5 h-3.5 mr-1.5" />
                              {pickText(TEXT.stop, lang)}
                            </Button>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div className="h-full bg-indigo-500 transition-all" style={{ width: `${progressPercent}%` }} />
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {convertStatus === "error" && convertError && (
              <div className="bg-red-50 rounded-xl border border-red-200 p-4 flex items-start gap-2 text-sm text-red-700" role="alert">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{convertError}</span>
              </div>
            )}

            {result && convertStatus === "done" && file && (
              <div ref={resultBoxRef} className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-5 shadow-sm" role="status">
                <div className="flex flex-col sm:flex-row gap-4">
                  <img
                    src={result.previewUrl}
                    alt={t("第 1 頁預覽", "Preview of page 1")}
                    className="w-24 sm:w-28 self-start rounded-md border border-slate-200 bg-white shadow-sm"
                  />
                  <div className="flex-grow min-w-0 space-y-3">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">{pickText(TEXT.done, lang)}</p>
                        <p className="text-sm text-slate-500">
                          {t(
                            `${result.pages.length} 張 JPG · ${result.dpi} dpi · ${formatFileSize(result.totalBytes)}`,
                            `${result.pages.length} JPGs · ${result.dpi} dpi · ${formatFileSize(result.totalBytes)}`
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {canShareResult && (
                        <Button onClick={saveWithShare} className="bg-indigo-600 hover:bg-indigo-700 shadow-sm">
                          <Download className="w-4 h-4 mr-1.5" />
                          {pickText(TEXT.saveImages, lang)}
                        </Button>
                      )}
                      {/* 分享選單是主要按鈕時，ZIP 是次要選擇；App 內建瀏覽器下載不了 ZIP，不顯示 */}
                      {!(canShareResult && isInApp) && (
                        <Button
                          onClick={handleDownloadClick}
                          disabled={isPackaging}
                          variant={downloadVariant}
                          className={downloadClass}
                        >
                          <Download className="w-4 h-4 mr-1.5" />
                          {downloadLabel}
                        </Button>
                      )}
                    </div>
                    {downloadHint && <p className="text-sm text-slate-600">{pickText(downloadHint, lang)}</p>}
                  </div>
                </div>
              </div>
            )}
          </div>

          <ToolFaq tool="pdf_to_jpg" />
        </div>
      </main>

      <Footer />
    </div>
  );
}
