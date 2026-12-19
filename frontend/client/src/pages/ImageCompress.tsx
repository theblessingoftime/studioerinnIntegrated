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
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";
import { convertMedia, fetchResourceInfo, formatFileSize, formatSizeChange, getMediaErrorMessage, triggerDownload, type ZipDownloadItem } from "@/lib/mediaApi";
import { useDownloadAll } from "@/hooks/useDownloadAll";
import { ScenarioPresets, describeImagePreset } from "@/components/ScenarioPresets";
import { ToolFaq } from "@/components/ToolFaq";
import { imageScenarios } from "@/lib/scenarios";
import { trackEvent } from "@/lib/analytics";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { TARGET_SIZE_ERROR, parseTargetSizeKB, splitTargetSize, type TargetSizeUnit } from "@/lib/targetSize";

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
} satisfies Record<string, LocalizedText>;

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
  format?: string;
  qualityUsed?: number;
  outputWidth?: number;
  outputHeight?: number;
  status: "pending" | "processing" | "done" | "error";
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

// 指定目標檔案大小時，列表上多顯示「實際用的品質與尺寸」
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
  const [quality, setQuality] = useState(80);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("webp");
  const [maxWidth, setMaxWidth] = useState("");
  const [targetSize, setTargetSize] = useState("");
  const [targetUnit, setTargetUnit] = useState<TargetSizeUnit>("MB");
  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 「全部處理」會跑一段時間，期間使用者可能刪除圖片；用 ref 才讀得到最新的清單
  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  // 有填目標檔案大小時（不管有沒有填對），品質和格式就不能選
  const targetSizeKB = parseTargetSizeKB(targetSize, targetUnit);
  const usesTargetSize = targetSize.trim() !== "";
  // 使用者原本選的格式留在 outputFormat，清空目標大小後會恢復
  let effectiveFormat = outputFormat;
  if (usesTargetSize) {
    effectiveFormat = "jpeg";
  }

  const [serverHealthy, setServerHealthy] = useState<boolean | null>(null);
  const [maxFileSizeMB, setMaxFileSizeMB] = useState<number | null>(null);

  useEffect(() => {
    fetchResourceInfo("/images").then((info) => {
      setServerHealthy(info.healthy);
      if (info.maxFileSizeMB) setMaxFileSizeMB(info.maxFileSizeMB);
    });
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

  const processImage = useCallback(
    async (id: string) => {
      const imgData = images.find((i) => i.id === id);
      if (!imgData) return;
      if (targetSizeKB === null) {
        toast.error(pickText(TARGET_SIZE_ERROR, lang));
        return;
      }

      setImages((prev) => prev.map((i) => (i.id === id ? { ...i, status: "processing" } : i)));

      try {
        const result = await convertMedia("/images/process", "image", imgData.file, {
          format: effectiveFormat,
          quality,
          maxWidth: maxWidth || undefined,
          targetSizeKB: targetSizeKB || undefined,
        });

        setImages((prev) =>
          prev.map((i) =>
            i.id === id
              ? {
                  ...i,
                  compressedUrl: result.previewUrl,
                  downloadUrl: result.downloadUrl,
                  compressedSize: result.outputSize,
                  format: result.format,
                  qualityUsed: result.qualityUsed,
                  outputWidth: result.outputWidth,
                  outputHeight: result.outputHeight,
                  status: "done",
                }
              : i
          )
        );
        // 只送工具與輸出格式，不送檔名（見 lib/analytics.ts 的說明）
        trackEvent("convert_success", { tool: "image", output_format: result.format });
      } catch (err) {
        const message = getMediaErrorMessage(err, t, t("伺服器處理失敗", "Server processing failed"));
        setImages((prev) => prev.map((i) => (i.id === id ? { ...i, status: "error", errorMessage: message } : i)));
        toast.error(message);
      }
    },
    [images, quality, effectiveFormat, maxWidth, targetSizeKB, lang, t]
  );

  // 一張處理完再送下一張。
  // 後端全站同時只處理 2 個檔案，一次全部送出的話，第 3 張起會直接收到「目前轉檔人數較多」
  const processAll = async () => {
    if (targetSizeKB === null) {
      toast.error(pickText(TARGET_SIZE_ERROR, lang));
      return;
    }
    const waiting = images.filter((img) => img.status === "pending" || img.status === "error");
    setIsProcessingAll(true);
    for (const img of waiting) {
      // 排隊期間被刪除、或使用者自己按了「處理」的圖片就跳過
      const current = imagesRef.current.find((i) => i.id === img.id);
      if (current && (current.status === "pending" || current.status === "error")) {
        await processImage(img.id);
      }
    }
    setIsProcessingAll(false);
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const filtered = prev.filter((i) => i.id !== id);
      const removed = prev.find((i) => i.id === id);
      if (removed) URL.revokeObjectURL(removed.originalUrl);
      return filtered;
    });
  };

  const clearAll = () => {
    images.forEach((img) => URL.revokeObjectURL(img.originalUrl));
    setImages([]);
  };

  // 檔名用「轉檔當時」的格式（img.format），不是畫面上目前選的格式：
  // 之前用 outputFormat，轉完 WebP 再把選單改成 PNG，下載下來的 WebP 檔會被取名成 .png
  const downloadImage = (id: string) => {
    const imgData = images.find((i) => i.id === id);
    if (!imgData || imgData.status !== "done" || !imgData.downloadUrl) return;
    const name = getOutputFilename(imgData);
    if (!name) return;
    triggerDownload(imgData.downloadUrl, name);
  };

  // 「全部下載」：已完成的檔案，用跟單檔下載同一套檔名（getOutputFilename）
  const { downloadAll, isPackaging } = useDownloadAll();
  const downloadItems: ZipDownloadItem[] = [];
  images.forEach((img) => {
    const name = getOutputFilename(img);
    if (img.status === "done" && img.downloadUrl && name) {
      downloadItems.push({ downloadUrl: img.downloadUrl, name });
    }
  });
  let downloadAllLabel = t(`全部下載（${downloadItems.length}）`, `Download All (${downloadItems.length})`);
  if (isPackaging) {
    downloadAllLabel = t("打包中…", "Packaging…");
  }

  let qualityLabel = `${quality}%`;
  let qualityClass = "";
  if (usesTargetSize) {
    qualityLabel = pickText(TEXT.autoQuality, lang);
    qualityClass = "opacity-50";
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
                {t("上傳圖片，伺服器端用 sharp 處理，支援 JPG/PNG/WebP/HEIC，畫質與壓縮率精準可控。", "Upload images for server-side processing with sharp. Supports JPG/PNG/WebP/HEIC with precise quality and compression control.")}
              </p>
              <p className={`text-xs mt-2 flex items-center gap-1 ${serverHealthy === false ? "text-red-500" : "text-slate-400"}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${serverHealthy === false ? "bg-red-500" : serverHealthy ? "bg-emerald-500" : "bg-slate-300 animate-pulse"}`} />
                {serverHealthy === null
                  ? t("檢查伺服器連線中...", "Checking server connection...")
                  : serverHealthy
                  ? t("伺服器已連線", "Server connected")
                  : t("伺服器未啟動，請先啟動後端", "Server offline — please start the backend")}
              </p>
              {maxFileSizeMB !== null && (
                <p className="text-xs text-slate-400 mt-1">
                  {t(`單檔上限 ${maxFileSizeMB} MB`, `Max file size: ${maxFileSizeMB} MB`)}
                </p>
              )}
            </div>
          </div>

          <ScenarioPresets
            tool="image"
            scenarios={imageScenarios}
            currentPreset={{ outputFormat: effectiveFormat, quality, maxWidth, targetSizeKB: targetSizeKB || 0 }}
            describePreset={(preset, lang) => describeImagePreset(preset, lang)}
            onApply={(preset) => {
              setOutputFormat(preset.outputFormat);
              setQuality(preset.quality);
              setMaxWidth(preset.maxWidth);
              const target = splitTargetSize(preset.targetSizeKB);
              setTargetSize(target.value);
              setTargetUnit(target.unit);
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-1 space-y-6">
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
                        type="number"
                        min="0"
                        step="any"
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

                  <div className={qualityClass}>
                    <div className="flex justify-between items-center mb-1.5">
                      <label className="block text-sm font-medium text-slate-700">{t("圖片品質", "Quality")}</label>
                      <span className="text-sm text-indigo-600 font-medium">{qualityLabel}</span>
                    </div>
                    <Slider value={[quality]} onValueChange={(v) => setQuality(v[0])} min={10} max={100} step={1} disabled={usesTargetSize} className="py-2" />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">{t("輸出格式", "Output Format")}</label>
                    <select
                      value={effectiveFormat}
                      onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
                      disabled={usesTargetSize}
                      className="disabled:opacity-50 flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                    >
                      <option value="webp">WebP</option>
                      <option value="jpeg">JPEG</option>
                      <option value="png">PNG</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">{t("最大寬度 (選填)", "Max Width (optional)")}</label>
                    <input
                      type="number"
                      placeholder={t("例如: 1920", "e.g., 1920")}
                      value={maxWidth}
                      onChange={(e) => setMaxWidth(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                    />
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

            <div className="lg:col-span-2 space-y-6">
              <div
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
                  isDragging ? "border-indigo-400 bg-indigo-50/50" : "border-slate-300 bg-white hover:border-indigo-300 hover:bg-slate-50"
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="w-14 h-14 bg-indigo-50 text-indigo-500 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Upload className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-medium text-slate-900 mb-1">{t("點擊或拖曳圖片至此", "Click or drag images here")}</h3>
                <p className="text-sm text-slate-500">
                  {t("支援 JPG, PNG, WebP, HEIC 格式", "Supports JPG, PNG, WebP, HEIC")}
                  {maxFileSizeMB !== null && t(`，單檔最大 ${maxFileSizeMB} MB`, `, up to ${maxFileSizeMB} MB per file`)}
                </p>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => handleFiles(e.target.files)}
                  multiple
                  accept="image/*,.heic,.heif"
                  className="hidden"
                />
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
                      <Button size="sm" onClick={() => downloadAll(downloadItems)} disabled={downloadItems.length === 0 || isPackaging}>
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
                          {img.status === "error" && img.errorMessage && (
                            <p className="text-xs text-red-500 mt-1">{img.errorMessage}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-end mt-2 sm:mt-0">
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
                            <Button size="sm" onClick={() => downloadImage(img.id)} className="shrink-0 bg-indigo-600 hover:bg-indigo-700 shadow-sm">
                              <Download className="w-4 h-4 mr-1.5" />
                              {t("下載", "Download")}
                            </Button>
                          )}

                          <button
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

          <ToolFaq tool="image" />
        </div>
      </main>

      <Footer />
    </div>
  );
}
