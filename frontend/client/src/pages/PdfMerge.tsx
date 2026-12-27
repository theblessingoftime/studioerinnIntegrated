// PDF 合併（aws-v6.16.0）：多個 PDF 照清單順序合成一個檔案，全部在使用者的裝置上處理。
// 流程與規則見 lib/pdfMerge.ts（主執行緒）與 lib/pdfMergeCore.ts（Worker 裡的實際工作）。
//
// 沒有設定可以調，所以不像 JPG 轉 PDF 分左右兩欄，只有一欄：上傳框 → 結果 → 檔案清單。
// 順序用上下箭頭調整，不做拖拉（跟 JPG 轉 PDF 一樣：鍵盤、手機都好操作）。
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { AlertCircle, ArrowDown, ArrowUp, CheckCircle2, ChevronRight, Download, FileText, Files, Loader2, Trash2, X } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { UploadDropzone } from "@/components/UploadDropzone";
import { FileRetentionNote } from "@/components/FileRetentionNote";
import { ToolFaq } from "@/components/ToolFaq";
import { useLanguage } from "@/contexts/LanguageContext";
import { trackDownloadClick, trackEvent } from "@/lib/analytics";
import { canShareThese, downloadWithoutPreview, fitsShareSheet, isAppleMobile, isInAppBrowser, shareImages } from "@/lib/saveImage";
import { formatFileSize, triggerDownload } from "@/lib/mediaApi";
import { pickText, type LocalizedText } from "@/lib/i18n";
import {
  MAX_MERGE_FILES,
  MAX_MERGE_TOTAL_BYTES,
  PdfMergeError,
  inspectPdfFile,
  mergePdfFiles,
  type PdfFileStatus,
} from "@/lib/pdfMerge";

const TEXT = {
  breadcrumb: { zh: "PDF 合併", en: "Merge PDF" },
  heading: { zh: "PDF 合併：多個 PDF 合成一個檔案", en: "Merge PDF: combine several PDFs into one file" },
  intro: {
    zh: "把多個 PDF 照你排的順序合併成一個檔案，頁面原封不動，不重新壓縮。PDF 在你的裝置上處理，不用上傳。",
    en: "Combine several PDFs into one file in the order you choose. Pages are copied as they are, with no recompression. PDFs are processed on your device, with no upload.",
  },
  dropTitle: { zh: "點擊或拖曳 PDF 至此", en: "Click or drag PDFs here" },
  dropFormats: {
    zh: `一次最多 ${MAX_MERGE_FILES} 個 PDF、合計 ${MAX_MERGE_TOTAL_BYTES / 1024 / 1024}MB`,
    en: `Up to ${MAX_MERGE_FILES} PDFs, ${MAX_MERGE_TOTAL_BYTES / 1024 / 1024}MB in total`,
  },
  notPdfPicked: { zh: "請選擇 PDF 檔案", en: "Please choose PDF files" },
  tooMany: {
    zh: `一次最多 ${MAX_MERGE_FILES} 個 PDF，超過的沒有加入`,
    en: `Up to ${MAX_MERGE_FILES} PDFs at a time. The extra ones weren't added.`,
  },
  tooLarge: {
    zh: `合計不能超過 ${MAX_MERGE_TOTAL_BYTES / 1024 / 1024}MB，超過的沒有加入`,
    en: `The total can't exceed ${MAX_MERGE_TOTAL_BYTES / 1024 / 1024}MB. The extra files weren't added.`,
  },
  orderHint: {
    zh: "合併後的 PDF 照這個順序排列，用箭頭調整順序。",
    en: "The merged PDF follows this order. Use the arrows to reorder.",
  },
  needTwo: { zh: "加入至少 2 個 PDF 才能合併。", en: "Add at least 2 PDFs to merge." },
  removeProblems: {
    zh: "有檔案不能合併，請先移除標成紅色的檔案。",
    en: "Some files can't be merged. Remove the ones marked in red first.",
  },
  merge: { zh: "合併 PDF", en: "Merge PDF" },
  merging: { zh: "合併中…", en: "Merging…" },
  checking: { zh: "檢查中…", en: "Checking…" },
  clearAll: { zh: "全部刪除", en: "Clear All" },
  done: { zh: "PDF 已合併", en: "Your PDF is ready" },
  download: { zh: "下載 PDF", en: "Download PDF" },
  inAppHint: {
    zh: "如果按了沒有反應，請改用 Safari 或 Chrome 打開這個網頁再下載。",
    en: "If nothing happens, open this page in Safari or Chrome and download again.",
  },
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
  mergeTimeout: {
    zh: "合併太久沒有完成，可能是檔案太大或手機記憶體不夠。請減少檔案再試一次。",
    en: "Merging took too long. The files may be too large for this device. Try fewer files.",
  },
  mergeFileFailed: {
    zh: "第 {n} 個檔案合併時出錯，請移除它再試一次。",
    en: "File {n} couldn't be merged. Remove it and try again.",
  },
  mergeFailed: {
    zh: "合併失敗，請再試一次。一直失敗的話，可以減少檔案數量。",
    en: "Couldn't merge the PDFs. Please try again, or use fewer files.",
  },
} satisfies Record<string, LocalizedText>;

// 檢查結果不是 ok 時，清單上那一列顯示的原因（文字跟常見問題「為什麼有些 PDF 不能合併？」一致）
const STATUS_TEXT: Record<Exclude<PdfFileStatus, "ok">, LocalizedText> = {
  needs_password: {
    zh: "要密碼才能打開，目前不支援。請先移除密碼再加入。",
    en: "Needs a password to open, which isn't supported yet. Remove the password first.",
  },
  no_assemble: {
    zh: "製作的人設定了不允許組合頁面，所以不能合併。",
    en: "The author doesn't allow page assembly for this file, so it can't be merged.",
  },
  damaged: { zh: "檔案損壞，打不開。", en: "This file is damaged and can't be opened." },
  empty: { zh: "這個 PDF 沒有任何頁面。", en: "This PDF has no pages." },
  not_pdf: { zh: "這不是 PDF 檔案。", en: "This isn't a PDF file." },
  timeout: {
    zh: "檢查太久沒有完成，檔案可能有問題。",
    en: "Checking took too long. The file may have a problem.",
  },
};

type ItemStatus = "checking" | PdfFileStatus;

interface MergeItem {
  id: string;
  file: File;
  status: ItemStatus;
  pageCount: number;
}

interface MergeResult {
  blob: Blob;
  url: string;
  name: string;
  pageCount: number;
}

type MergeStatus = "idle" | "merging" | "done" | "error";

// 選檔時先用副檔名、檔案類型過濾；真正是不是 PDF，檢查時看檔頭（lib/pdfMerge.ts 的 looksLikePdf）
function isPdfFile(file: File) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

// 下載的檔名：第一個檔案的名字＋-merged.pdf
function getMergedName(items: MergeItem[]) {
  const first = items[0].file.name;
  const dot = first.lastIndexOf(".");
  let base = first;
  if (dot > 0) {
    base = first.substring(0, dot);
  }
  return `${base}-merged.pdf`;
}

function getMergeErrorMessage(err: unknown, lang: string) {
  if (err instanceof PdfMergeError) {
    if (err.code === "TIMEOUT") {
      return pickText(TEXT.mergeTimeout, lang);
    }
    if (err.code === "FILE_FAILED" && err.fileIndex !== null) {
      return pickText(TEXT.mergeFileFailed, lang).replace("{n}", String(err.fileIndex + 1));
    }
  }
  return pickText(TEXT.mergeFailed, lang);
}

export default function PdfMerge() {
  const { t, lang } = useLanguage();
  const [items, setItems] = useState<MergeItem[]>([]);
  const [status, setStatus] = useState<MergeStatus>("idle");
  const [result, setResult] = useState<MergeResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // 依瀏覽器狀態決定的值放在 effect 裡讀（SSG 規則：預先產生 HTML 時沒有 navigator，初始畫面要跟伺服器產生的一樣）
  const [isInApp, setIsInApp] = useState(false);
  const [isApple, setIsApple] = useState(false);
  const [canSharePdf, setCanSharePdf] = useState(false);
  useEffect(() => {
    setIsInApp(isInAppBrowser());
    setIsApple(isAppleMobile());
    setCanSharePdf(canShareThese([new File(["%PDF"], "test.pdf", { type: "application/pdf" })]));
  }, []);
  // App 內建瀏覽器、iPhone／iPad：能用分享選單就用，比下載可靠（跟 JPG 轉 PDF 一樣）
  const prefersShare = (isInApp || isApple) && canSharePdf;
  const isMerging = status === "merging";

  // 清單改了，之前合併的 PDF 就不再對應目前的內容，收起來，避免使用者下載到舊的
  const fileKey = items.map((item) => item.id).join(",");
  useEffect(() => {
    setResult((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous.url);
      }
      return null;
    });
    setStatus("idle");
    setErrorMessage(null);
  }, [fileKey]);

  // 離開頁面時釋放合併結果占用的記憶體
  const resultRef = useRef(result);
  useEffect(() => {
    resultRef.current = result;
  }, [result]);
  useEffect(() => {
    return () => {
      if (resultRef.current) {
        URL.revokeObjectURL(resultRef.current.url);
      }
    };
  }, []);

  // 一次檢查一個檔案（同時開很多個 Worker，手機記憶體會不夠）。檢查完的結果用 id 寫回清單；
  // 檢查期間被移除的檔案就不寫
  const inspectQueue = useRef<Promise<void>>(Promise.resolve());
  const inspectItems = useCallback((added: MergeItem[]) => {
    added.forEach((item) => {
      inspectQueue.current = inspectQueue.current.then(async () => {
        const inspected = await inspectPdfFile(item.file);
        setItems((prev) =>
          prev.map((current) => {
            if (current.id !== item.id) {
              return current;
            }
            return { ...current, status: inspected.status, pageCount: inspected.pageCount };
          })
        );
      });
    });
  }, []);

  const handleFiles = useCallback(
    (files: FileList | File[] | null) => {
      if (!files || isMerging) return;
      const picked = Array.from(files).filter(isPdfFile);
      if (picked.length === 0) {
        toast.error(pickText(TEXT.notPdfPicked, lang));
        return;
      }
      const added: MergeItem[] = [];
      let skippedForCount = false;
      let skippedForSize = false;
      let count = items.length;
      let total = items.reduce((sum, item) => sum + item.file.size, 0);
      picked.forEach((file) => {
        if (count >= MAX_MERGE_FILES) {
          skippedForCount = true;
          return;
        }
        if (total + file.size > MAX_MERGE_TOTAL_BYTES) {
          skippedForSize = true;
          return;
        }
        count += 1;
        total += file.size;
        added.push({ id: Math.random().toString(36).substring(7), file, status: "checking", pageCount: 0 });
      });
      if (skippedForCount) {
        toast.error(pickText(TEXT.tooMany, lang));
      } else if (skippedForSize) {
        toast.error(pickText(TEXT.tooLarge, lang));
      }
      if (added.length === 0) {
        return;
      }
      setItems((prev) => [...prev, ...added]);
      inspectItems(added);
    },
    [isMerging, items, lang, inspectItems]
  );

  // direction：-1 往上、1 往下
  const moveItem = (index: number, direction: -1 | 1) => {
    setItems((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) {
        return prev;
      }
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearAll = () => {
    setItems([]);
  };

  const isChecking = items.some((item) => item.status === "checking");
  const problemCount = items.filter((item) => item.status !== "checking" && item.status !== "ok").length;
  const totalPages = items.reduce((sum, item) => sum + item.pageCount, 0);
  const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);
  const canMerge = items.length >= 2 && !isChecking && problemCount === 0 && !isMerging;

  let blockHint: LocalizedText | null = null;
  if (problemCount > 0) {
    blockHint = TEXT.removeProblems;
  } else if (items.length < 2) {
    blockHint = TEXT.needTwo;
  }

  const mergePdf = async () => {
    if (!canMerge) return;
    const fileCount = items.length;
    setStatus("merging");
    setErrorMessage(null);
    trackEvent("convert_start", { tool: "pdf_merge", output_format: "pdf", page_count: totalPages, file_count: fileCount });
    try {
      const blob = await mergePdfFiles(items.map((item) => item.file));
      setResult({ blob, url: URL.createObjectURL(blob), name: getMergedName(items), pageCount: totalPages });
      setStatus("done");
      trackEvent("convert_success", { tool: "pdf_merge", output_format: "pdf", page_count: totalPages, file_count: fileCount });
    } catch (err) {
      console.error("[PdfMerge]", err);
      setErrorMessage(getMergeErrorMessage(err, lang));
      setStatus("error");
      let failReason = "unknown";
      if (err instanceof PdfMergeError) {
        failReason = err.code;
      }
      trackEvent("convert_fail", { tool: "pdf_merge", output_format: "pdf", page_count: totalPages, file_count: fileCount, fail_reason: failReason });
    }
  };

  // 下載跟 JPG 轉 PDF 一樣：iPhone、App 內建瀏覽器先打開分享選單；超過 50 MB 改用下載（aws-v6.14.2）。
  // iPhone、iPad 下載大 PDF 用 downloadWithoutPreview，不打開預覽（aws-v6.16.1，原因見 lib/saveImage.ts）
  const resultFitsShareSheet = result !== null && fitsShareSheet(result.blob.size);
  const downloadPdf = async () => {
    if (!result) return;
    if (prefersShare && resultFitsShareSheet) {
      trackDownloadClick("pdf_merge", "share");
      const file = new File([result.blob], result.name, { type: "application/pdf" });
      if ((await shareImages([file])) !== "unavailable") {
        return;
      }
    } else {
      trackDownloadClick("pdf_merge", "single");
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

  let mergeLabel = pickText(TEXT.merge, lang);
  if (isMerging) {
    mergeLabel = pickText(TEXT.merging, lang);
  } else if (isChecking) {
    mergeLabel = pickText(TEXT.checking, lang);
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
              <Files className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">{pickText(TEXT.heading, lang)}</h1>
              <p className="text-slate-500">{pickText(TEXT.intro, lang)}</p>
            </div>
          </div>

          <div className="space-y-6">
            <UploadDropzone title={pickText(TEXT.dropTitle, lang)} accept="application/pdf,.pdf" onFiles={handleFiles}>
              <p className="text-sm text-slate-500">{pickText(TEXT.dropFormats, lang)}</p>
            </UploadDropzone>

            <FileRetentionNote tool="pdf_merge" />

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

            {items.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 bg-slate-50">
                  <div>
                    <h3 className="font-medium text-slate-900">
                      {t(
                        `已選擇 ${items.length} 個 PDF，共 ${totalPages} 頁（${formatFileSize(totalBytes)}）`,
                        `${items.length} PDFs selected, ${totalPages} pages (${formatFileSize(totalBytes)})`
                      )}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{pickText(TEXT.orderHint, lang)}</p>
                  </div>
                  <div className="flex flex-wrap sm:flex-nowrap shrink-0 items-center gap-3">
                    <Button size="sm" onClick={mergePdf} disabled={!canMerge}>
                      <FileText className="w-4 h-4 mr-2" />
                      {mergeLabel}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={clearAll}
                      disabled={isMerging}
                      className="text-red-500 border-red-200 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      {pickText(TEXT.clearAll, lang)}
                    </Button>
                  </div>
                </div>

                {blockHint && !isChecking && (
                  <p className="px-5 py-3 text-sm text-amber-700 bg-amber-50 border-b border-amber-100">{pickText(blockHint, lang)}</p>
                )}

                <ol className="divide-y divide-slate-100">
                  {items.map((item, index) => {
                    const hasProblem = item.status !== "checking" && item.status !== "ok";
                    let rowClass = "hover:bg-slate-50";
                    if (hasProblem) {
                      rowClass = "bg-red-50/60";
                    }
                    let detail = (
                      <span>{t(`${formatFileSize(item.file.size)} · ${item.pageCount} 頁`, `${formatFileSize(item.file.size)} · ${item.pageCount} pages`)}</span>
                    );
                    if (item.status === "checking") {
                      detail = (
                        <span className="inline-flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          {formatFileSize(item.file.size)} · {pickText(TEXT.checking, lang)}
                        </span>
                      );
                    } else if (item.status !== "ok") {
                      detail = <span className="text-red-600">{pickText(STATUS_TEXT[item.status], lang)}</span>;
                    }
                    return (
                      // 手機上按鈕排到檔名下面（第二行），跟 JPG 轉 PDF 一樣
                      <li
                        key={item.id}
                        className={`p-3 sm:p-4 grid grid-cols-[1.5rem_auto_minmax(0,1fr)] sm:grid-cols-[1.5rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 sm:gap-x-4 transition-colors ${rowClass}`}
                      >
                        <span className="row-span-2 sm:row-span-1 text-center text-sm font-medium text-slate-500">{index + 1}</span>
                        <div className="row-span-2 sm:row-span-1 w-10 h-12 shrink-0 bg-slate-100 rounded-md border border-slate-200 flex items-center justify-center text-slate-400">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 self-end sm:self-center">
                          <p className="font-medium text-slate-900 truncate" title={item.file.name}>{item.file.name}</p>
                          <p className="text-xs text-slate-500">{detail}</p>
                        </div>
                        <div className="flex items-center gap-1 -ml-2.5 sm:ml-0 self-start sm:self-center">
                          <button
                            type="button"
                            aria-label={t(`把 ${item.file.name} 往上移`, `Move ${item.file.name} up`)}
                            onClick={() => moveItem(index, -1)}
                            disabled={index === 0 || isMerging}
                            className="p-2.5 sm:p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800 rounded-md transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={t(`把 ${item.file.name} 往下移`, `Move ${item.file.name} down`)}
                            onClick={() => moveItem(index, 1)}
                            disabled={index === items.length - 1 || isMerging}
                            className="p-2.5 sm:p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800 rounded-md transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={t(`移除 ${item.file.name}`, `Remove ${item.file.name}`)}
                            onClick={() => removeItem(item.id)}
                            disabled={isMerging}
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

          <ToolFaq tool="pdf_merge" />
        </div>
      </main>

      <Footer />
    </div>
  );
}
