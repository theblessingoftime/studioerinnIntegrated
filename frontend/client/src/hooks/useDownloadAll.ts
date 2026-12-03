/*
 * useDownloadAll — 圖片、音樂、影片三個頁面共用的「全部下載」。
 *
 * - 只有 1 個檔案：直接下載那個檔案，不用多包一層 ZIP
 * - 2 個以上：先請後端打包（requestZipDownload），再用拿到的網址下載 ZIP
 * - isPackaging：打包申請進行中，按鈕顯示「打包中…」並暫時不能再按，避免連點送出很多次
 */
import { useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import { getMediaErrorMessage, requestZipDownload, triggerDownload, type ZipDownloadItem } from "@/lib/mediaApi";

export function useDownloadAll() {
  const { t } = useLanguage();
  const [isPackaging, setIsPackaging] = useState(false);

  const downloadAll = async (items: ZipDownloadItem[]) => {
    if (items.length === 0 || isPackaging) return;

    if (items.length === 1) {
      triggerDownload(items[0].downloadUrl, items[0].name);
      return;
    }

    setIsPackaging(true);
    try {
      const zipUrl = await requestZipDownload(items);
      triggerDownload(zipUrl, "");
    } catch (err) {
      // 後端回傳的中文訊息（例如「檔案不存在或已過期，請重新轉檔」）會直接顯示，規則跟三個轉檔頁面共用
      const message = getMediaErrorMessage(
        err,
        t,
        t("打包下載失敗，請稍後再試", "Failed to prepare the download. Please try again.")
      );
      toast.error(message);
    } finally {
      setIsPackaging(false);
    }
  };

  return { downloadAll, isPackaging };
}
