// App 內建瀏覽器連分享選單都不能用時的最後一招：把圖片放大，請使用者長按儲存，或改用瀏覽器開啟。
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { pickText, type LocalizedText } from "@/lib/i18n";

const TEXT = {
  title: { zh: "長按圖片就能儲存", en: "Press and hold the image to save it" },
  hint: {
    zh: "沒有出現儲存選項的話，請從這個 App 的選單選「用瀏覽器開啟」，再處理一次。",
    en: "If there's no save option, choose \"Open in browser\" from this app's menu and process the image again.",
  },
  alt: { zh: "處理好的圖片", en: "Processed image" },
  close: { zh: "關閉", en: "Close" },
} satisfies Record<string, LocalizedText>;

interface ManualSaveDialogProps {
  // null 代表不顯示
  imageUrl: string | null;
  onClose: () => void;
}

export function ManualSaveDialog({ imageUrl, onClose }: ManualSaveDialogProps) {
  const { lang } = useLanguage();
  const dialogRef = useRef<HTMLDialogElement>(null);

  // showModal 會自動處理焦點、Esc 關閉，背後的內容也不能點
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && imageUrl && !dialog.open) {
      dialog.showModal();
    }
  }, [imageUrl]);

  if (!imageUrl) {
    return null;
  }
  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="manual-save-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-lg backdrop:bg-slate-900/60"
    >
      <h2 id="manual-save-title" className="text-lg font-semibold text-slate-900">
        {pickText(TEXT.title, lang)}
      </h2>
      <p className="mt-1 mb-4 text-sm text-slate-500">{pickText(TEXT.hint, lang)}</p>
      <img src={imageUrl} alt={pickText(TEXT.alt, lang)} className="mx-auto max-h-[55vh] max-w-full rounded-lg border border-slate-200" />
      <Button type="button" variant="outline" onClick={onClose} className="mt-4 w-full">
        {pickText(TEXT.close, lang)}
      </Button>
    </dialog>
  );
}
