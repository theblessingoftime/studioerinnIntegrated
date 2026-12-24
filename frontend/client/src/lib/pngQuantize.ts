// PNG 減色：把顏色減到指定數量（例如 256 色），輸出「調色盤 PNG」，檔案通常小 70% 左右。
//
// 為什麼需要：瀏覽器內建的 canvas.toBlob("image/png") 一定是無損、全彩，
// 截圖轉 PNG 反而比原檔大 12～13%（2026/12/20 實測），「壓縮」工具卻變大，使用者會以為壞了。
//
// 用 upng-js（MIT）做減色與編碼。遇到要減色的 PNG 才載入（約 50KB），其他格式不會下載。
// aws-v6.11.0 起減色改在 Web Worker 裡做（workers/pngQuantize.worker.ts），大張圖減色時畫面不會卡住；
// 讀像素（getImageData）還是在主執行緒，因為 canvas 在這裡。
// 開不了 Worker 的瀏覽器（很舊的版本、少數 App 內建瀏覽器）改回主執行緒做，結果一樣，只是比較卡。
import { runWorkerTask } from "@/lib/workerTask";

function readPixels(canvas: HTMLCanvasElement): ImageData {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("canvas context unavailable");
  }
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function quantizeInWorker(canvas: HTMLCanvasElement, colors: number): Promise<ArrayBuffer> {
  const pixels = readPixels(canvas);
  const message = { pixels: pixels.data.buffer, width: canvas.width, height: canvas.height, colors };
  // 像素資料用「轉移」的方式交給 Worker，不複製一份（大圖可能有上百 MB）
  return runWorkerTask<ArrayBuffer>(
    () => new Worker(new URL("../workers/pngQuantize.worker.ts", import.meta.url), { type: "module" }),
    message,
    [pixels.data.buffer]
  );
}

async function quantizeOnMainThread(canvas: HTMLCanvasElement, colors: number): Promise<ArrayBuffer> {
  const { default: UPNG } = await import("upng-js");
  const pixels = readPixels(canvas);
  return UPNG.encode([pixels.data.buffer], canvas.width, canvas.height, colors);
}

export async function encodeQuantizedPng(canvas: HTMLCanvasElement, colors: number): Promise<Blob> {
  let png: ArrayBuffer;
  try {
    png = await quantizeInWorker(canvas, colors);
  } catch (err) {
    console.warn("[pngQuantize] worker failed, using main thread", err);
    // 轉移給 Worker 的像素已經不能用了，所以改從畫布重新讀一次
    png = await quantizeOnMainThread(canvas, colors);
  }
  return new Blob([png], { type: "image/png" });
}
