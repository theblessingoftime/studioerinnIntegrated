// 上傳框下方的「檔案怎麼處理」說明，各工具頁共用。
//
// 為什麼放在上傳框旁邊：有使用者在 Threads 問「檔案會不會留檔」，
// 這件事原本只寫在關於頁、隱私權政策和常見問題，要上傳的人不會先去翻。
//
// ⚠️ 文字要跟後端實際行為一致，改其中一邊時要一起改：
// - 圖片：在瀏覽器處理（lib/localImage.ts），處理不了時先問使用者才上傳
// - JPG 轉 PDF：全部在瀏覽器處理，不會上傳（lib/imagesToPdf.ts）
// - PDF 合併：全部在瀏覽器處理，不會上傳（lib/pdfMerge.ts，aws-v6.16.0）
// - PDF 轉 JPG：全部在瀏覽器處理，不會上傳（lib/pdfToJpg.ts，aws-v6.18.0）
// - PDF 壓縮：全部在瀏覽器處理，不會上傳（lib/pdfCompress.ts，aws-v6.21.0）
// - 影片轉 MP3：在瀏覽器處理（lib/videoToAudio.ts），瀏覽器做不到時先問使用者才上傳（/audio/from-video）
// - 音樂、影片的原始檔：controller 處理完（成功或失敗）就刪，見 backend/utils/fileCleanup.js 的 cleanupTemp
// - 轉檔結果：FILE_RETENTION_MINUTES（60）＋ CLEANUP_INTERVAL_MINUTES（30）＝最長約 90 分鐘
import { Clock, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { pickText, type LocalizedText } from "@/lib/i18n";
import type { ToolKey } from "@/lib/scenarios";

const TEXT = {
  imageNote: {
    zh: "照片直接在你的裝置上處理，不會上傳。少數需要上傳的情況，會先問你。",
    en: "Photos are processed on your device and not uploaded. If one needs to be uploaded, we ask you first.",
  },
  serverNote: {
    zh: "原始檔轉完就刪除，轉好的檔案最長約 90 分鐘後自動刪除。",
    en: "Your original is deleted right after conversion. The converted file is deleted automatically within about 90 minutes.",
  },
  // 數字跟後端 CONVERT_LIMIT_PER_HOUR、CONCURRENT_JOBS 的正式設定一致，免責聲明頁也有寫，改的時候要一起改
  serverLimit: {
    zh: "每小時最多處理 20 次；全站同時處理 2 個檔案，忙碌時請稍後再試。",
    en: "Up to 20 conversions per hour. The site handles 2 files at a time, so please try again if it's busy.",
  },
  // JPG 轉 PDF：完全不上傳，處理不了的圖片也不會改成上傳（lib/imagesToPdf.ts）
  pdfNote: {
    zh: "照片和 PDF 都在你的裝置上處理，完全不會上傳。",
    en: "Your photos and the PDF are processed on your device and never uploaded.",
  },
  // PDF 合併：完全不上傳（lib/pdfMerge.ts）
  pdfMergeNote: {
    zh: "PDF 都在你的裝置上檢查與合併，完全不會上傳。",
    en: "Your PDFs are checked and merged on your device and never uploaded.",
  },
  // PDF 轉 JPG：完全不上傳，密碼也只在裝置上使用（lib/pdfToJpg.ts）
  pdfToJpgNote: {
    zh: "PDF 在你的裝置上轉成圖片，PDF 和轉好的圖片都不會上傳。",
    en: "Your PDF is turned into images on your device. Neither the PDF nor the images are uploaded.",
  },
  // PDF 壓縮：完全不上傳（lib/pdfCompress.ts）
  pdfCompressNote: {
    zh: "PDF 在你的裝置上檢查與壓縮，原檔和壓縮後的檔案都不會上傳。",
    en: "Your PDF is checked and compressed on your device. Neither the original nor the compressed file is uploaded.",
  },
  mp3Note: {
    zh: "影片直接在你的裝置上處理，不會上傳。少數瀏覽器做不到、需要上傳的情況，會先問你。",
    en: "Videos are processed on your device and not uploaded. If your browser can't handle one and it needs to be uploaded, we ask you first.",
  },
  link: { zh: "檔案怎麼處理", en: "How files are handled" },
} satisfies Record<string, LocalizedText>;

export function FileRetentionNote({ tool }: { tool: ToolKey }) {
  const { lang } = useLanguage();
  let note: LocalizedText = TEXT.serverNote;
  if (tool === "image") {
    note = TEXT.imageNote;
  } else if (tool === "pdf") {
    note = TEXT.pdfNote;
  } else if (tool === "mp3") {
    note = TEXT.mp3Note;
  } else if (tool === "pdf_merge") {
    note = TEXT.pdfMergeNote;
  } else if (tool === "pdf_to_jpg") {
    note = TEXT.pdfToJpgNote;
  } else if (tool === "pdf_compress") {
    note = TEXT.pdfCompressNote;
  }
  // 只有音樂、影片會用到伺服器
  const usesServer = tool === "music" || tool === "video";

  return (
    <>
      <p className="flex items-start gap-1.5 text-sm text-slate-500">
        <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
        <span>
          {pickText(note, lang)}{" "}
          <Link href="/privacy" className="text-indigo-600 hover:underline whitespace-nowrap">
            {pickText(TEXT.link, lang)}
          </Link>
        </span>
      </p>
      {usesServer && (
        <p className="flex items-start gap-1.5 text-sm text-slate-500">
          <Clock className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />
          <span>{pickText(TEXT.serverLimit, lang)}</span>
        </p>
      )}
    </>
  );
}
