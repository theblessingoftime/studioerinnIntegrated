// 數字輸入框的檢查，圖片頁和影片頁的「目標檔案大小」「最大寬度」共用。
//
// 為什麼輸入框用 type="text" 而不是 type="number"：
// type="number" 遇到不合法的內容（例如「--」「abc」），JavaScript 只讀得到空字串，
// 跟「使用者沒填」分不出來；「1.2.3」還會被瀏覽器悄悄改成「1.23」。
// 用文字框才拿得到使用者真正輸入的內容，再由這裡判斷。手機鍵盤用 inputMode 指定，一樣會跳出數字鍵盤。

// 只接受 20、0.5、.5 這種寫法；負號、正號、1e2、0x10、20MB、1.2.3 都不算
const PLAIN_NUMBER = /^(\d+(\.\d+)?|\.\d+)$/;

export function isBlank(value: string): boolean {
  return value.trim() === "";
}

// 不是一般數字時回傳 null。全形數字（中文輸入法打出的「２０」）會先轉成半形
export function parsePlainNumber(value: string): number | null {
  const text = value.normalize("NFKC").trim();
  if (!PLAIN_NUMBER.test(text)) {
    return null;
  }
  return Number(text);
}
