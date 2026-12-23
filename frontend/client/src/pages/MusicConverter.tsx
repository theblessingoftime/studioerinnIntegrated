import { useState, useRef, useCallback, useEffect } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Music, Upload, Download, X, Settings2, AlertCircle, ChevronRight, Trash2 } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { convertMedia, fetchResourceInfo, formatFileSize, getMediaErrorMessage, triggerDownload, type ZipDownloadItem } from "@/lib/mediaApi";
import { useDownloadAll } from "@/hooks/useDownloadAll";
import { useProcessAll } from "@/hooks/useProcessAll";
import { ScenarioJumpLink, ScenarioPresets, describeMusicPreset, getWorkspaceId } from "@/components/ScenarioPresets";
import { UploadDropzone } from "@/components/UploadDropzone";
import { FileRetentionNote } from "@/components/FileRetentionNote";
import { ToolFaq } from "@/components/ToolFaq";
import { musicScenarios } from "@/lib/scenarios";
import { getFailReason, trackDownloadClick, trackEvent } from "@/lib/analytics";
import { pickText, type LocalizedText } from "@/lib/i18n";

type OutputFormat = "mp3" | "aac" | "alac" | "wav" | "flac";
const LOSSLESS: OutputFormat[] = ["alac", "wav", "flac"];

interface MusicFile {
  id: string;
  file: File;
  status: "pending" | "processing" | "done" | "error";
  previewUrl?: string;
  downloadUrl?: string;
  format?: string;
  originalSize: number;
  outputSize?: number;
  errorMessage?: string;
}

// 音質選單。只放 MP3 的標準位元率：MP3 沒有 272 kbps 這種規格，
// 以前用滑桿選到中間的數字時，實際輸出會變成最接近的標準值，跟畫面顯示的不一樣。
// quality 是後端 API 的參數（1～100），後端 audioService 的 qualityToBitrate 會換算成左邊的 kbps
const BITRATE_OPTIONS: { kbps: number; quality: number; label: LocalizedText }[] = [
  { kbps: 320, quality: 100, label: { zh: "最高音質，適合車用音響、喇叭", en: "Highest quality, for car stereos and speakers" } },
  { kbps: 256, quality: 75, label: { zh: "高音質，適合平常聽音樂", en: "High quality, for everyday listening" } },
  { kbps: 192, quality: 50, label: { zh: "適合傳給朋友、有配樂的節目", en: "For sharing, or shows with music" } },
  { kbps: 128, quality: 25, label: { zh: "適合 Podcast、有聲書", en: "For podcasts and audiobooks" } },
  { kbps: 96, quality: 13, label: { zh: "檔案最小，適合純人聲", en: "Smallest file, for voice only" } },
];
const DEFAULT_QUALITY = 75;

const TEXT = {
  bitrate: { zh: "音質（kbps）", en: "Quality (kbps)" },
  bitrateHint: { zh: "不知道怎麼選？看下方常見問題「kbps 要選多少？」", en: "Not sure? See \"Which kbps should I choose?\" in the FAQ below." },
  lossless: { zh: "這個格式是無損的，會完整保留音質，不用選 kbps。", en: "This format is lossless and keeps full quality, so there's no kbps to choose." },
} satisfies Record<string, LocalizedText>;

// format(轉檔格式代碼) → 實際檔案副檔名。
// 重點：aac、alac 都是「編碼方式」，不是檔案容器格式，實際存放的容器都是 m4a
// （跟後端 routes/audio.js 的 EXT_MAP 對應，兩邊必須保持一致）。
// 之前這裡直接把 format 字串當副檔名用，導致下載出來的檔案叫「xxx.alac」──
// 這不是一個真實存在的檔案類型，macOS 完全不認得，才會跳出「未設定應用程式開啟」。
const FORMAT_EXTENSION: Record<OutputFormat, string> = {
  mp3: "mp3",
  aac: "m4a",
  alac: "m4a",
  wav: "wav",
  flac: "flac",
};

// Chrome 等主流瀏覽器的 <audio> 標籤原生不支援解碼播放 ALAC，
// 只有 Safari／macOS 生態系的播放器認得，所以線上試聽這裡改成顯示提示文字，
// 不要放一個「看起來能播放、實際上永遠播不出來」的播放器誤導使用者。
function isBrowserPlayable(format?: string) {
  return format !== "alac";
}

// 轉檔完成後，組出「使用者實際會下載到的檔名」（跟 downloadFile 用同一套副檔名對應），
// 顯示在畫面上，讓使用者不用點下載就能先知道自己會拿到哪個格式的檔案。
function getOutputFilename(file: MusicFile): string | null {
  if (!file.format) return null;
  const ext = FORMAT_EXTENSION[file.format as OutputFormat] || file.format;
  const baseName = file.file.name.substring(0, file.file.name.lastIndexOf(".")) || file.file.name;
  return `${baseName}.${ext}`;
}

export default function MusicConverter() {
  const { t, lang } = useLanguage();
  const [files, setFiles] = useState<MusicFile[]>([]);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("aac");
  const [quality, setQuality] = useState(DEFAULT_QUALITY);
  const [maxFileSizeMB, setMaxFileSizeMB] = useState<number | null>(null);

  useEffect(() => {
    fetchResourceInfo("/audio").then((info) => {
      if (info.maxFileSizeMB) setMaxFileSizeMB(info.maxFileSizeMB);
    });
  }, []);

  const handleFiles = useCallback(
    (newFiles: FileList | null) => {
      if (!newFiles) return;
      const items: MusicFile[] = Array.from(newFiles)
        .filter((file) => file.type.startsWith("audio/") || file.name.match(/\.(mp3|wav|ogg|flac|aac|m4a|alac)$/i))
        .map((file) => ({
          id: Math.random().toString(36).substring(7),
          file,
          status: "pending",
          originalSize: file.size,
        }));
      if (items.length === 0) {
        toast.error(t("請上傳音樂檔案", "Please upload audio files"));
        return;
      }
      setFiles((prev) => [...prev, ...items]);
    },
    [t]
  );

  const processFile = async (id: string) => {
    const fileData = files.find((f) => f.id === id);
    // 防呆：已經在處理中或已完成，就不再重複送出請求
    // （避免連續快速點擊、或 processAll 跟個別「處理」按鈕同時觸發同一個檔案）
    if (!fileData || fileData.status === "processing" || fileData.status === "done") return;

    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: "processing" } : f)));
    trackEvent("convert_start", { tool: "music", output_format: outputFormat });

    try {
      const result = await convertMedia("/audio/process", "audio", fileData.file, {
        format: outputFormat,
        quality,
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
              }
            : f
        )
      );
      // 只送工具與輸出格式，不送檔名（見 lib/analytics.ts 的說明）
      trackEvent("convert_success", { tool: "music", output_format: result.format });
    } catch (err) {
      // 後端回傳的原因（例如檔案太大、請求太頻繁）直接顯示，使用者才知道下一步怎麼做
      const message = getMediaErrorMessage(err, t, t("轉換失敗", "Conversion failed"));
      trackEvent("convert_fail", { tool: "music", output_format: outputFormat, fail_reason: getFailReason(err) });
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: "error", errorMessage: message } : f)));
      toast.error(message);
    }
  };

  const { processAll, isProcessingAll } = useProcessAll(files, processFile);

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

  const isLossless = LOSSLESS.includes(outputFormat);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center space-x-2 text-sm text-slate-400 mb-6">
            <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-slate-600 font-medium">{t("音樂格式轉換", "Music Converter")}</span>
          </div>

          <div className="flex flex-col md:flex-row gap-6 mb-8 items-start">
            <div className="w-12 h-12 shrink-0 bg-indigo-50 rounded-xl flex items-center justify-center">
              <Music className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">{t("音樂格式轉換", "Music Converter")}</h1>
              <p className="text-slate-500">
                {t("MP3、AAC、ALAC、WAV、FLAC 等格式互轉，可以自己選音質。", "Convert between MP3, AAC, ALAC, WAV, FLAC, and more, at the quality you choose.")}
              </p>
            </div>
          </div>

          {/* 手機：上傳框排在設定前面（order）；電腦：維持左邊設定、右邊上傳 */}
          <div id={getWorkspaceId("music")} className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="order-2 lg:order-1 lg:col-span-1 space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center space-x-2 mb-5">
                  <Settings2 className="w-5 h-5 text-slate-400" />
                  <h2 className="font-semibold text-slate-900">{t("轉換設定", "Settings")}</h2>
                </div>

                <div className="space-y-6">
                  <div>
                    <label htmlFor="output-format" className="block text-sm font-medium text-slate-700 mb-1.5">{t("輸出格式", "Output Format")}</label>
                    <select
                      id="output-format"
                      value={outputFormat}
                      onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
                      className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                    >
                      <option value="mp3">MP3</option>
                      <option value="aac">AAC (Apple Music)</option>
                      <option value="alac">ALAC</option>
                      <option value="wav">WAV</option>
                      <option value="flac">FLAC</option>
                    </select>
                  </div>

                  <div>
                    {isLossless ? (
                      <p className="text-sm text-slate-500">{pickText(TEXT.lossless, lang)}</p>
                    ) : (
                      <>
                        <label htmlFor="bitrate" className="block text-sm font-medium text-slate-700 mb-1.5">
                          {pickText(TEXT.bitrate, lang)}
                        </label>
                        <select
                          id="bitrate"
                          value={quality}
                          onChange={(e) => setQuality(Number(e.target.value))}
                          aria-describedby="bitrate-hint"
                          className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                        >
                          {BITRATE_OPTIONS.map((option) => (
                            <option key={option.kbps} value={option.quality}>
                              {`${option.kbps} kbps｜${pickText(option.label, lang)}`}
                            </option>
                          ))}
                        </select>
                        <p id="bitrate-hint" className="text-xs text-slate-400 mt-1.5">
                          {pickText(TEXT.bitrateHint, lang)}
                        </p>
                      </>
                    )}
                    <p className="text-xs text-slate-400 mt-1">
                      {t(
                        "音質上限取決於原始檔案本身——例如上傳一個 128kbps 的 MP3，就算選 320kbps，也無法還原成 320kbps 該有的音質，只會讓檔案變大。",
                        "Quality is capped by the source file itself — e.g. uploading a 128kbps MP3 and selecting 320kbps won't restore true 320kbps fidelity, it just makes the file larger."
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="order-1 lg:order-2 lg:col-span-2 space-y-6">
              <UploadDropzone
                title={t("點擊或拖曳音樂至此", "Click or drag audio here")}
                accept="audio/*,.mp3,.wav,.ogg,.flac,.aac,.m4a,.alac"
                onFiles={handleFiles}
              >
                <p className="text-sm text-slate-500">
                  {t("支援 MP3, WAV, FLAC 等格式", "Supports MP3, WAV, FLAC, etc.")}
                  {maxFileSizeMB !== null && t(`，單檔最大 ${maxFileSizeMB} MB`, `, up to ${maxFileSizeMB} MB per file`)}
                </p>
              </UploadDropzone>

              <div className="space-y-2">
                <FileRetentionNote tool="music" />
                <ScenarioJumpLink tool="music" />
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
                        trackDownloadClick("music", "all");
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
                          <Music className="w-5 h-5 text-indigo-600" />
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
                                <span className="text-indigo-600 font-medium">{formatFileSize(file.outputSize)}</span>
                              </>
                            )}
                          </div>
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
                              {file.previewUrl && isBrowserPlayable(file.format) && (
                                <audio
                                  controls
                                  src={file.previewUrl}
                                  preload="none"
                                  className="h-9 w-full sm:w-56 max-w-full"
                                />
                              )}
                              {file.previewUrl && !isBrowserPlayable(file.format) && (
                                <span className="text-xs text-slate-400 italic">
                                  {t("ALAC 瀏覽器無法線上試聽，請下載後用 Apple Music／QuickTime 開啟", "ALAC can't be previewed in-browser — download and open with Apple Music/QuickTime")}
                                </span>
                              )}
                              <Button size="sm" onClick={() => {
                                trackDownloadClick("music", "single");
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
            tool="music"
            scenarios={musicScenarios}
            currentPreset={{ outputFormat, quality }}
            describePreset={(preset, lang) => describeMusicPreset(preset, lang)}
            onApply={(preset) => {
              setOutputFormat(preset.outputFormat);
              setQuality(preset.quality);
            }}
          />

          <ToolFaq tool="music" />
        </div>
      </main>

      <Footer />
    </div>
  );
}
