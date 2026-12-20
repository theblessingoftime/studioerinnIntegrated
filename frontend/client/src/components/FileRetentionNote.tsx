// 上傳框下方的「檔案會保留多久」說明，三個工具頁共用。
//
// 為什麼放在上傳框旁邊：有使用者在 Threads 問「檔案會不會留檔」，
// 這件事原本只寫在關於頁、隱私權政策和常見問題，要上傳的人不會先去翻。
//
// ⚠️ 文字要跟後端實際行為一致，改其中一邊時要一起改：
// - 原始檔：controller 處理完（成功或失敗）就刪，見 backend/utils/fileCleanup.js 的 cleanupTemp
// - 轉檔結果：FILE_RETENTION_MINUTES（60）＋ CLEANUP_INTERVAL_MINUTES（30）＝最長約 90 分鐘
import { ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { pickText, type LocalizedText } from "@/lib/i18n";

const TEXT = {
  note: {
    zh: "原始檔轉完就刪除，轉好的檔案最長約 90 分鐘後自動刪除。",
    en: "Your original is deleted right after conversion. The converted file is deleted automatically within about 90 minutes.",
  },
  link: { zh: "檔案怎麼處理", en: "How files are handled" },
} satisfies Record<string, LocalizedText>;

export function FileRetentionNote() {
  const { lang } = useLanguage();

  return (
    <p className="flex items-start gap-1.5 text-sm text-slate-500">
      <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
      <span>
        {pickText(TEXT.note, lang)}{" "}
        <Link href="/privacy" className="text-indigo-600 hover:underline whitespace-nowrap">
          {pickText(TEXT.link, lang)}
        </Link>
      </span>
    </p>
  );
}
