import { useEffect, useRef, useState } from "react";

interface QueueItem {
  id: string;
  // needsUpload：只有圖片頁會用到，瀏覽器處理不了、等使用者決定要不要上傳
  status: "pending" | "processing" | "done" | "error" | "needsUpload";
}

function needsProcessing(item: QueueItem) {
  return item.status === "pending" || item.status === "error";
}

/**
 * 「全部處理」：一個檔案處理完，再送下一個。圖片、音樂、影片三個頁面共用。
 * shouldProcess 決定要處理哪些檔案，預設是「等待中」和「失敗」。
 *
 * 為什麼不能一次全部送出：後端全站同時只處理 2 個檔案（middlewares/concurrencyLimit.js），
 * 第 3 個起會直接收到「目前轉檔人數較多，請稍後再試」
 */
export function useProcessAll<T extends QueueItem>(
  items: T[],
  processOne: (id: string) => Promise<void>,
  shouldProcess: (item: T) => boolean = needsProcessing
) {
  const [isProcessingAll, setIsProcessingAll] = useState(false);

  // 排隊會跑一段時間，期間使用者可能刪除檔案；用 ref 才讀得到最新的清單
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // 使用者離開頁面後，不再送出剩下的檔案，避免白白占用伺服器的轉檔名額
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const processAll = async () => {
    const waiting = items.filter(shouldProcess);
    setIsProcessingAll(true);
    for (const item of waiting) {
      if (!isMountedRef.current) {
        return;
      }
      // 排隊期間被刪除、或使用者自己按了「處理」的檔案就跳過
      const current = itemsRef.current.find((i) => i.id === item.id);
      if (current && shouldProcess(current)) {
        await processOne(item.id);
      }
    }
    setIsProcessingAll(false);
  };

  return { processAll, isProcessingAll };
}
