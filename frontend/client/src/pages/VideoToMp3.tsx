// 影片轉 MP3／M4A（aws-v6.12.0）：在瀏覽器把影片的聲音存成音訊檔，影片不用上傳。
// 瀏覽器做不到時（舊手機、AVI／WMV、瀏覽器解不開的音訊格式），先問使用者，同意才上傳到伺服器處理。
// 轉檔邏輯在 lib/videoToAudio.ts；伺服器的備援是 POST /audio/from-video
import { useState, useCallback, useEffect, useRef } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { AlertCircle, ChevronRight, Download, FileAudio, Settings2, Trash2, UploadCloud, X } from "lucide-react";
import { Link, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { convertMedia, fetchResourceInfo, formatFileSize, getMediaErrorMessage, triggerDownload } from "@/lib/mediaApi";
import { useProcessAll } from "@/hooks/useProcessAll";
import { UploadDropzone } from "@/components/UploadDropzone";
import { FileRetentionNote } from "@/components/FileRetentionNote";
import { ToolFaq } from "@/components/ToolFaq";
import { getFailReason, trackDownloadClick, trackEvent } from "@/lib/analytics";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { BITRATE_OPTIONS, findBitrateOption } from "@/lib/audioBitrates";
import { canShareThese, fitsShareSheet, isAppleMobile, isInAppBrowser, shareImages } from "@/lib/saveImage";
import { LocalAudioError, convertVideoToAudio, type AudioOutputFormat } from "@/lib/videoToAudio";
import { readOutputFormat } from "@/lib/toolLinks";


const OUTPUT_FORMATS: AudioOutputFormat[] = ["mp3", "m4a"];

// 預設 192 kbps：影片的聲音本來就壓縮過，再轉成 MP3 時選得比原本高也不會更好，只會讓檔案變大
const DEFAULT_QUALITY = 50;

const TEXT = {
  title: { zh: "影片轉 MP3", en: "Video to MP3" },
  intro: {
    zh: "把影片的聲音存成 MP3 或 M4A，在你的裝置上處理，影片不用上傳。",
    en: "Save the sound from a video as MP3 or M4A. It's processed on your device, so the video isn't uploaded.",
  },
  dropTitle: { zh: "點擊或拖曳影片至此", en: "Click or drag videos here" },
  dropHint: { zh: "可上傳 MP4、MOV、WebM、MKV、AVI、WMV", en: "Upload MP4, MOV, WebM, MKV, AVI, or WMV" },
  format: { zh: "輸出格式", en: "Output Format" },
  mp3Hint: { zh: "幾乎所有裝置、車用音響都能播放。", en: "Plays on almost every device and car stereo." },
  m4aHint: {
    zh: "iPhone、Apple 音樂常用的格式。影片原本的聲音是 AAC 時（手機拍的影片大多是），會直接取出、不重新壓縮，音質不變。",
    en: "Common on iPhone and Apple Music. If the video's sound is already AAC (as most phone videos are), it's copied out without recompressing, so quality stays the same.",
  },
  bitrate: { zh: "音質（kbps）", en: "Quality (kbps)" },
  bitrateHint: {
    zh: "音質不會比影片原本的聲音更好；不確定就用預設的 192 kbps。",
    en: "Quality can't be better than the video's original sound. If you're not sure, keep the default 192 kbps.",
  },
  m4aCopyNote: {
    zh: "M4A 遇到原本就是 AAC 的聲音會直接取出，這時不會用到這個設定。",
    en: "When the sound is already AAC, M4A copies it out directly and this setting isn't used.",
  },
  needsUpload: { zh: "需要上傳", en: "Needs upload" },
  needsUploadReason: {
    zh: "這台裝置的瀏覽器沒辦法直接處理這支影片（可能是瀏覽器較舊，或是 AVI、WMV 這類格式），要上傳到伺服器才能轉換。",
    en: "This browser can't process this video directly (it may be outdated, or the format is AVI or WMV), so it needs to be uploaded to our server.",
  },
  afterUpload: {
    zh: "上傳的影片轉完就刪除，轉好的檔案最長約 90 分鐘後自動刪除。",
    en: "The uploaded video is deleted right after conversion, and the result within about 90 minutes.",
  },
  tooLargeForServer: {
    zh: "這支影片超過伺服器的上限（{max} MB），沒辦法上傳處理。可以先把影片剪短或壓小，或改用電腦上新版的 Chrome、Edge、Safari。",
    en: "This video is over the server limit ({max} MB) and can't be uploaded. Trim or compress it first, or try a recent version of Chrome, Edge, or Safari on a computer.",
  },
  noAudio: { zh: "這支影片沒有聲音，無法轉成音訊", en: "This video has no sound to convert" },
  copied: {
    zh: "直接取出影片原本的 AAC 聲音，沒有重新壓縮，音質跟影片相同",
    en: "The video's original AAC sound was copied out without recompressing, so quality is unchanged",
  },
  uploadOne: { zh: "上傳處理", en: "Upload" },
  shareHint: {
    zh: "按下載會打開分享選單，選要存檔或傳送的地方（iPhone 選「儲存到檔案」）。",
    en: "Download opens the share menu. Choose where to save or send it (on iPhone, choose Save to Files).",
  },
  inAppHint: {
    zh: "如果按下載沒有反應，請改用 Safari 或 Chrome 打開這個網頁再下載。",
    en: "If Download does nothing, open this page in Safari or Chrome and try again.",
  },
  // aws-v6.14.2：超過 50 MB 的檔案 iPhone 分享選單打不開，改用一般下載（lib/saveImage.ts 的 fitsShareSheet）
  largeFileHint: {
    zh: "超過 50 MB 的檔案不會打開分享選單，按下載會直接下載（iPhone 存在「檔案」App 的「下載項目」）。",
    en: "Files over 50 MB don't open the share menu; Download saves them directly (on iPhone, to Downloads in the Files app).",
  },
} satisfies Record<string, LocalizedText>;

interface AudioJob {
  id: string;
  file: File;
  status: "pending" | "processing" | "done" | "error" | "needsUpload";
  // 0～1，只有在瀏覽器處理時才有
  progress?: number;
  // 瀏覽器處理：blob: 網址；伺服器處理：/downloads/... 網址
  resultUrl?: string;
  // 瀏覽器處理的結果本身（aws-v6.14.1）：iPhone 按下載時要「馬上」打開分享選單，
  // 不能再用 fetch(resultUrl) 讀一次 —— 中間一等待，Safari 就不認為是使用者按的，分享會被拒絕
  resultBlob?: Blob;
  outputSize?: number;
  format?: AudioOutputFormat;
  copied?: boolean;
  errorMessage?: string;
}

function needsUpload(job: AudioJob) {
  return job.status === "needsUpload";
}

function getOutputFilename(job: AudioJob): string | null {
  if (!job.format) {
    return null;
  }
  const dotIndex = job.file.name.lastIndexOf(".");
  let baseName = job.file.name;
  if (dotIndex > 0) {
    baseName = job.file.name.substring(0, dotIndex);
  }
  return `${baseName}.${job.format}`;
}

function releaseJobUrl(job: AudioJob) {
  if (job.resultUrl && job.resultUrl.startsWith("blob:")) {
    URL.revokeObjectURL(job.resultUrl);
  }
}

export default function VideoToMp3() {
  const { t, lang } = useLanguage();
  const [jobs, setJobs] = useState<AudioJob[]>([]);
  // 從文章點進來時網址可以帶 ?format=m4a（lib/toolLinks.ts），沒帶或不認得就用 MP3
  const search = useSearch();
  const [linkedFormat] = useState(() => readOutputFormat(search, OUTPUT_FORMATS));
  // SSG（aws-v6.14.0）：第一次畫面一律是 MP3，才會跟預先產生的 HTML 一致（build 時沒有 ?format=），
  // 網址帶的格式在下面的 useEffect 載入後才套用
  const [format, setFormat] = useState<AudioOutputFormat>("mp3");
  // 開發模式的 StrictMode 會讓 effect 跑兩次，用 ref 擋住，提示才不會跳兩次
  const formatLinkHandled = useRef(false);
  useEffect(() => {
    if (formatLinkHandled.current || !linkedFormat) {
      return;
    }
    formatLinkHandled.current = true;
    setFormat(linkedFormat);
    const label = linkedFormat.toUpperCase();
    toast.success(pickText({ zh: `已選好輸出格式 ${label}`, en: `Output format set to ${label}` }, lang));
    // 只在進頁面時看一次網址，之後使用者改設定不會再被覆蓋
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [quality, setQuality] = useState(DEFAULT_QUALITY);
  const bitrate = findBitrateOption(quality);
  // 伺服器備援的影片大小上限（跟 /videos 一樣），拿不到時不在前端擋，交給後端
  const [serverMaxMB, setServerMaxMB] = useState<number | null>(null);
  const [isInApp] = useState(() => isInAppBrowser());
  const [isApple] = useState(() => isAppleMobile());
  const [canShareAudio] = useState(() => canShareThese([new File(["ID3"], "test.mp3", { type: "audio/mpeg" })]));
  // App 內建瀏覽器、iPhone／iPad：能用分享選單就用，比下載可靠（跟 JPG 轉 PDF 一樣）
  const prefersShare = (isInApp || isApple) && canShareAudio;

  useEffect(() => {
    fetchResourceInfo("/videos").then((info) => {
      if (info.maxFileSizeMB) setServerMaxMB(info.maxFileSizeMB);
    });
  }, []);

  // 離開頁面時釋放轉好的音訊占用的記憶體
  const jobsRef = useRef(jobs);
  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);
  useEffect(() => {
    return () => jobsRef.current.forEach(releaseJobUrl);
  }, []);

  const updateJob = useCallback((id: string, changes: Partial<AudioJob>) => {
    setJobs((prev) =>
      prev.map((job) => {
        if (job.id !== id) {
          return job;
        }
        return { ...job, ...changes };
      })
    );
  }, []);

  const handleFiles = useCallback(
    (newFiles: FileList | null) => {
      if (!newFiles) return;
      const items: AudioJob[] = Array.from(newFiles)
        .filter((file) => file.type.startsWith("video/") || /\.(mp4|mov|webm|mkv|avi|wmv)$/i.test(file.name))
        .map((file) => ({ id: Math.random().toString(36).substring(7), file, status: "pending" }));
      if (items.length === 0) {
        toast.error(t("請上傳影片檔案", "Please upload video files"));
        return;
      }
      setJobs((prev) => [...prev, ...items]);
    },
    [t]
  );

  // 在瀏覽器處理，影片不會離開使用者的裝置
  const processJob = async (id: string) => {
    const job = jobs.find((item) => item.id === id);
    if (!job) return;
    releaseJobUrl(job);
    updateJob(id, { status: "processing", progress: 0, errorMessage: undefined, resultUrl: undefined, resultBlob: undefined });
    trackEvent("convert_start", { tool: "mp3", output_format: format, source: "browser" });
    try {
      const result = await convertVideoToAudio(job.file, {
        format,
        bitrateKbps: bitrate.kbps,
        onProgress: (progress) => updateJob(id, { progress }),
      });
      updateJob(id, {
        status: "done",
        resultUrl: URL.createObjectURL(result.blob),
        resultBlob: result.blob,
        outputSize: result.blob.size,
        format,
        copied: result.copied,
      });
      // 只送工具與輸出格式，不送檔名（見 lib/analytics.ts 的說明）
      trackEvent("convert_success", { tool: "mp3", output_format: format, source: "browser" });
    } catch (err) {
      if (err instanceof LocalAudioError && err.code === "NEEDS_SERVER") {
        // 不自動上傳：要不要把影片交給伺服器，由使用者決定
        updateJob(id, { status: "needsUpload" });
        trackEvent("upload_needed", { tool: "mp3", fail_reason: "browser_unsupported" });
        return;
      }
      let message = t("轉換失敗，請換一支影片或稍後再試", "Conversion failed. Try another video or try again later.");
      let failReason = "unknown";
      if (err instanceof LocalAudioError && err.code === "NO_AUDIO") {
        message = pickText(TEXT.noAudio, lang);
        failReason = "no_audio";
      } else {
        console.error("[videoToAudio]", err);
      }
      updateJob(id, { status: "error", errorMessage: message });
      trackEvent("convert_fail", { tool: "mp3", output_format: format, fail_reason: failReason, source: "browser" });
      toast.error(message);
    }
  };

  // 上傳到伺服器處理。只有使用者自己按下「上傳處理」才會執行
  const uploadJob = async (id: string) => {
    const job = jobs.find((item) => item.id === id);
    if (!job) return;
    if (serverMaxMB !== null && job.file.size > serverMaxMB * 1024 * 1024) {
      const message = pickText(TEXT.tooLargeForServer, lang).replace("{max}", String(serverMaxMB));
      updateJob(id, { status: "error", errorMessage: message });
      toast.error(message);
      return;
    }
    updateJob(id, { status: "processing", progress: undefined, errorMessage: undefined });
    trackEvent("convert_start", { tool: "mp3", output_format: format, source: "server" });
    try {
      const result = await convertMedia("/audio/from-video", "video", job.file, { format, quality });
      updateJob(id, {
        status: "done",
        resultUrl: result.downloadUrl,
        outputSize: result.outputSize,
        format,
        copied: Boolean(result.audioCopied),
      });
      trackEvent("convert_success", { tool: "mp3", output_format: format, source: "server" });
    } catch (err) {
      const message = getMediaErrorMessage(err, t, t("伺服器處理失敗", "Server processing failed"));
      // 回到「需要上傳」，不能變成「失敗」：失敗的重試會走瀏覽器處理，一定又做不到
      updateJob(id, { status: "needsUpload", errorMessage: message });
      trackEvent("convert_fail", { tool: "mp3", output_format: format, fail_reason: getFailReason(err), source: "server" });
      toast.error(message);
    }
  };

  const { processAll, isProcessingAll } = useProcessAll(jobs, processJob);
  const { processAll: uploadAll, isProcessingAll: isUploadingAll } = useProcessAll(jobs, uploadJob, needsUpload);
  const uploadCount = jobs.filter(needsUpload).length;

  const removeJob = (id: string) => {
    const job = jobs.find((item) => item.id === id);
    if (job) releaseJobUrl(job);
    setJobs((prev) => prev.filter((item) => item.id !== id));
  };

  const clearAll = () => {
    jobs.forEach(releaseJobUrl);
    setJobs([]);
  };

  const downloadJob = async (job: AudioJob) => {
    const name = getOutputFilename(job);
    if (!job.resultUrl || !name) return;
    // 分享選單要在按下的當下打開（跟 JPG 轉 PDF 一樣用記憶體裡的檔案），中間不能有 await。
    // 超過 50 MB 不打開分享選單（iPhone 打不開，按了沒反應），直接走下面的一般下載
    if (prefersShare && job.resultBlob && fitsShareSheet(job.resultBlob.size)) {
      trackDownloadClick("mp3", "share");
      const shareFile = new File([job.resultBlob], name, { type: job.resultBlob.type });
      if ((await shareImages([shareFile])) !== "unavailable") {
        return;
      }
    } else {
      trackDownloadClick("mp3", "single");
    }
    triggerDownload(job.resultUrl, name);
  };

  // 有沒有超過分享選單上限的結果（只有瀏覽器處理的結果會走分享選單）
  const hasLargeResult = jobs.some((job) => job.resultBlob !== undefined && !fitsShareSheet(job.resultBlob.size));
  let downloadHint: LocalizedText | null = null;
  // 第二行提示：同時有大檔案時，說明大檔案改成直接下載
  let largeFileHint: LocalizedText | null = null;
  if (prefersShare) {
    downloadHint = TEXT.shareHint;
    if (hasLargeResult) {
      // App 內建瀏覽器的一般下載常常沒反應，大檔案只能請使用者換瀏覽器
      if (isInApp) {
        largeFileHint = TEXT.inAppHint;
      } else {
        largeFileHint = TEXT.largeFileHint;
      }
    }
  } else if (isInApp) {
    downloadHint = TEXT.inAppHint;
  }

  let formatHint = TEXT.mp3Hint;
  if (format === "m4a") {
    formatHint = TEXT.m4aHint;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center space-x-2 text-sm text-slate-400 mb-6">
            <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-slate-600 font-medium">{pickText(TEXT.title, lang)}</span>
          </div>

          <div className="flex flex-col md:flex-row gap-6 mb-8 items-start">
            <div className="w-12 h-12 shrink-0 bg-indigo-50 rounded-xl flex items-center justify-center">
              <FileAudio className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">{pickText(TEXT.title, lang)}</h1>
              <p className="text-slate-500">{pickText(TEXT.intro, lang)}</p>
            </div>
          </div>

          {/* 手機：上傳框排在設定前面（order）；電腦：維持左邊設定、右邊上傳 */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="order-2 lg:order-1 lg:col-span-1 space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center space-x-2 mb-5">
                  <Settings2 className="w-5 h-5 text-slate-400" />
                  <h2 className="font-semibold text-slate-900">{t("轉換設定", "Settings")}</h2>
                </div>

                <div className="space-y-6">
                  <div>
                    <label htmlFor="audio-format" className="block text-sm font-medium text-slate-700 mb-1.5">{pickText(TEXT.format, lang)}</label>
                    <select
                      id="audio-format"
                      value={format}
                      onChange={(e) => setFormat(e.target.value as AudioOutputFormat)}
                      className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                    >
                      <option value="mp3">MP3</option>
                      <option value="m4a">M4A (AAC)</option>
                    </select>
                    <p className="text-xs text-slate-500 mt-1.5">{pickText(formatHint, lang)}</p>
                  </div>

                  <div>
                    <label htmlFor="audio-bitrate" className="block text-sm font-medium text-slate-700 mb-1.5">{pickText(TEXT.bitrate, lang)}</label>
                    <select
                      id="audio-bitrate"
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:border-indigo-400"
                    >
                      {BITRATE_OPTIONS.map((option) => (
                        <option key={option.kbps} value={option.quality}>
                          {`${option.kbps} kbps｜${pickText(option.label, lang)}`}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-slate-500 mt-1.5">{pickText(TEXT.bitrateHint, lang)}</p>
                    {format === "m4a" && <p className="text-xs text-slate-500 mt-1">{pickText(TEXT.m4aCopyNote, lang)}</p>}
                  </div>
                </div>
              </div>
            </div>

            <div className="order-1 lg:order-2 lg:col-span-2 space-y-6">
              <UploadDropzone
                title={pickText(TEXT.dropTitle, lang)}
                accept="video/*,.mkv,.avi,.wmv"
                onFiles={handleFiles}
              >
                <p className="text-sm text-slate-500">{pickText(TEXT.dropHint, lang)}</p>
              </UploadDropzone>

              <div className="space-y-2">
                <FileRetentionNote tool="mp3" />
              </div>

              {jobs.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="px-5 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
                    <h3 className="font-medium text-slate-900">{t(`已選擇 ${jobs.length} 個檔案`, `${jobs.length} files selected`)}</h3>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <Button variant="outline" size="sm" onClick={processAll} disabled={isProcessingAll}>
                        <Settings2 className="w-4 h-4 mr-2" />
                        {t("全部處理", "Process All")}
                      </Button>
                      {uploadCount > 0 && (
                        <Button variant="outline" size="sm" onClick={uploadAll} disabled={isUploadingAll}>
                          <UploadCloud className="w-4 h-4 mr-2" />
                          {t(`上傳處理 ${uploadCount} 個`, `Upload ${uploadCount}`)}
                        </Button>
                      )}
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
                    {jobs.map((job) => (
                      <div key={job.id} className="p-4 flex flex-col sm:flex-row items-center gap-4 hover:bg-slate-50 transition-colors">
                        <div className="w-12 h-12 shrink-0 bg-indigo-50 rounded-lg flex items-center justify-center">
                          <FileAudio className="w-5 h-5 text-indigo-600" />
                        </div>

                        <div className="flex-grow min-w-0 flex flex-col items-center sm:items-start text-center sm:text-left w-full">
                          <p className="font-medium text-slate-900 truncate w-full mb-1" title={job.file.name}>{job.file.name}</p>
                          {job.status === "done" && getOutputFilename(job) && (
                            <p className="text-xs text-indigo-600 truncate w-full mb-1 flex items-center gap-1">
                              <Download className="w-3 h-3 shrink-0" />
                              {getOutputFilename(job)}
                            </p>
                          )}
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-slate-500">{formatFileSize(job.file.size)}</span>
                            {job.outputSize && (
                              <>
                                <span className="text-slate-300">→</span>
                                <span className="text-indigo-600 font-medium">{formatFileSize(job.outputSize)}</span>
                              </>
                            )}
                          </div>
                          {job.status === "done" && job.copied && <p className="text-xs text-slate-500 mt-1">{pickText(TEXT.copied, lang)}</p>}
                          {job.status === "needsUpload" && (
                            <p className="text-xs text-amber-700 mt-1">
                              {pickText(TEXT.needsUploadReason, lang)} {pickText(TEXT.afterUpload, lang)}
                              {job.errorMessage && <span className="block text-red-500 mt-1">{job.errorMessage}</span>}
                            </p>
                          )}
                          {job.status === "error" && job.errorMessage && <p className="text-xs text-red-500 mt-1">{job.errorMessage}</p>}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-center mt-2 sm:mt-0">
                          {(job.status === "pending" || job.status === "error") && (
                            <Button size="sm" variant="outline" onClick={() => processJob(job.id)} className="shrink-0">
                              <Settings2 className="w-3.5 h-3.5 mr-1.5" />
                              {job.status === "error" && t("重試", "Retry")}
                              {job.status === "pending" && t("轉換", "Convert")}
                            </Button>
                          )}
                          {job.status === "processing" && (
                            <span className="px-2 py-1 bg-indigo-50 text-indigo-600 rounded text-xs font-medium border border-indigo-100 animate-pulse">
                              {job.progress !== undefined && t(`處理中 ${Math.round(job.progress * 100)}%`, `Processing ${Math.round(job.progress * 100)}%`)}
                              {job.progress === undefined && t("上傳處理中...", "Uploading...")}
                            </span>
                          )}
                          {job.status === "needsUpload" && (
                            <>
                              <span className="px-2 py-1 bg-amber-50 text-amber-700 rounded text-xs font-medium flex items-center border border-amber-200">
                                <AlertCircle className="w-3 h-3 mr-1" />
                                {pickText(TEXT.needsUpload, lang)}
                              </span>
                              <Button size="sm" variant="outline" onClick={() => uploadJob(job.id)} className="shrink-0">
                                <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                                {pickText(TEXT.uploadOne, lang)}
                              </Button>
                            </>
                          )}
                          {job.status === "done" && job.resultUrl && (
                            <>
                              <audio controls src={job.resultUrl} preload="none" className="h-9 w-48 shrink-0" />
                              <Button size="sm" onClick={() => downloadJob(job)} className="shrink-0 bg-indigo-600 hover:bg-indigo-700 shadow-sm">
                                <Download className="w-4 h-4 mr-1.5" />
                                {t("下載", "Download")}
                              </Button>
                            </>
                          )}
                          <button
                            aria-label={t(`移除 ${job.file.name}`, `Remove ${job.file.name}`)}
                            onClick={() => removeJob(job.id)}
                            className="p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 rounded-md transition-colors"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {downloadHint && <p className="px-5 py-3 text-xs text-slate-500 border-t border-slate-100">{pickText(downloadHint, lang)}</p>}
                  {largeFileHint && <p className="px-5 pb-3 -mt-1 text-xs text-slate-500">{pickText(largeFileHint, lang)}</p>}
                </div>
              )}
            </div>
          </div>

          <ToolFaq tool="mp3" />
        </div>
      </main>

      <Footer />
    </div>
  );
}
