// PNG 減色：把顏色減到指定數量（例如 256 色），輸出「調色盤 PNG」，檔案通常小 70% 左右。
//
// 為什麼需要：瀏覽器內建的 canvas.toBlob("image/png") 一定是無損、全彩，
// 截圖轉 PNG 反而比原檔大 12～13%（2026/12/20 實測），「壓縮」工具卻變大，使用者會以為壞了。
//
// 用 upng-js（MIT）做減色與編碼。遇到要減色的 PNG 才載入（約 50KB），其他格式不會下載。
// 減色在主執行緒跑，一般截圖（數百萬像素）約 1 秒內；照片像素多、顏色雜，畫面上仍建議選 JPEG。

export async function encodeQuantizedPng(canvas: HTMLCanvasElement, colors: number): Promise<Blob> {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("canvas context unavailable");
  }
  const { default: UPNG } = await import("upng-js");
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const png = UPNG.encode([pixels.data.buffer], canvas.width, canvas.height, colors);
  return new Blob([png], { type: "image/png" });
}
