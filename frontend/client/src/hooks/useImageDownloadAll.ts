/*
 * useImageDownloadAll — 圖片頁的「全部下載」。
 *
 * 跟音樂、影片頁的 useDownloadAll 分開：圖片在瀏覽器裡處理，檔案已經在使用者的裝置上，
 * 所以 ZIP 也在瀏覽器裡打包，不會為了打包把圖片送到後端。
 * 有經過後端處理的圖片（例如 Chrome 打不開的 HEIC），先從後端下載回來，再一起打包。
 *
 * 在 App 內建的瀏覽器（Threads、Instagram…）不能下載 ZIP，改用分享選單一次儲存全部圖片。
 */
import { useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { triggerDownload } from "@/lib/mediaApi";
import { isInAppBrowser, shareImages } from "@/lib/saveImage";
import { createZip, type ZipEntry } from "@/lib/zip";

const TEXT = {
  expired: { zh: "有檔案已經過期，請重新處理後再下載", en: "Some files have expired. Please process them again." },
  failed: { zh: "打包下載失敗，請改成一張一張下載", en: "Couldn't create the ZIP. Please download the images one by one." },
  oneByOne: { zh: "這個 App 裡不能一次儲存全部，請一張一張下載", en: "This app can't save all images at once. Please download them one by one." },
} satisfies Record<string, LocalizedText>;

export interface ImageDownloadItem {
  id: string;
  name: string;
  downloadUrl: string;
  // 在瀏覽器裡處理的圖片才有；後端處理的要用 downloadUrl 抓回來
  blob: Blob | null;
}

// 下載開始後再等一下才釋放網址，太早釋放有些瀏覽器會存不到檔案
const REVOKE_DELAY_MS = 60_000;

// 直接用手上的 blob，不用 fetch(blob: 網址)：網站的 CSP 沒有開放（connect-src），會被擋下來
async function getBlob(item: ImageDownloadItem) {
  if (item.blob) {
    return item.blob;
  }
  const response = await fetch(item.downloadUrl);
  if (!response.ok) {
    throw new Error("EXPIRED");
  }
  return response.blob();
}

export function useImageDownloadAll() {
  const { lang } = useLanguage();
  const [isPackaging, setIsPackaging] = useState(false);

  const downloadAll = async (items: ImageDownloadItem[]) => {
    if (items.length === 0 || isPackaging) {
      return;
    }
    setIsPackaging(true);
    try {
      const entries: ZipEntry[] = [];
      for (const item of items) {
        entries.push({ name: item.name, blob: await getBlob(item) });
      }
      if (isInAppBrowser()) {
        const files = entries.map((entry) => new File([entry.blob], entry.name, { type: entry.blob.type }));
        if ((await shareImages(files)) === "unavailable") {
          toast.error(pickText(TEXT.oneByOne, lang));
        }
        return;
      }

      const url = URL.createObjectURL(await createZip(entries));
      triggerDownload(url, "studioerinn-images.zip");
      setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
    } catch (err) {
      let message = TEXT.failed;
      if (err instanceof Error && err.message === "EXPIRED") {
        message = TEXT.expired;
      }
      toast.error(pickText(message, lang));
    } finally {
      setIsPackaging(false);
    }
  };

  return { downloadAll, isPackaging };
}
