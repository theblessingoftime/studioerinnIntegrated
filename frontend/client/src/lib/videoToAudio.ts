
// 在瀏覽器把影片的聲音轉成 MP3 或 M4A（aws-v6.12.0），影片不用上傳。
//
// 用 Mediabunny（MPL-2.0）讀影片、解碼聲音：解碼用的是瀏覽器內建的 WebCodecs，不用下載整個 ffmpeg。
// MP3 編碼用 @mediabunny/mp3-encoder（LAME 的 WebAssembly 版，LGPL），在背景執行緒（Web Worker）執行，畫面不會卡。
//
// - 只有打開「影片轉 MP3」頁、按下轉換時才載入（動態 import），其他頁面不會下載這些程式
// - M4A：影片原本的聲音就是 AAC 時，直接把音軌拿出來，不重新編碼（音質不變，幾秒鐘就好）
// - 瀏覽器做不到時（舊手機、AVI／WMV、瀏覽器解不開的音訊格式）丟出 LocalAudioError("NEEDS_SERVER")，
//   頁面會先問使用者，同意才上傳到伺服器（POST /audio/from-video）
// - CSP：MP3 編碼器預設用 blob: 網址啟動 Worker，我們的 CSP 不允許，
//   所以改成載入 build 時一起輸出的 worker 檔（vite.config.ts 的 mp3-encoder-worker 別名）；
//   WebAssembly 需要的 'wasm-unsafe-eval' 在 HEIC 解碼時就已經開了
// - 用到 Mediabunny 的程式放在 videoToAudioCore.ts：用一般的 import 寫，build 時才能只留下用到的部分
//   （直接 await import("mediabunny") 會把整個套件打包進來）

export type AudioOutputFormat = "mp3" | "m4a";

export type LocalAudioErrorCode =
  // 這支影片沒有聲音，上傳也沒有用
  | "NO_AUDIO"
  // 這台裝置的瀏覽器做不到，上傳到伺服器可以
  | "NEEDS_SERVER";

export class LocalAudioError extends Error {
  code: LocalAudioErrorCode;

  constructor(code: LocalAudioErrorCode, message = code) {
    super(message);
    this.code = code;
  }
}

export type LocalAudioResult = {
  blob: Blob;
  // true 代表直接取出原本的 AAC 音軌，沒有重新編碼
  copied: boolean;
};

export type ConvertOptions = {
  format: AudioOutputFormat;
  // 只有重新編碼時才會用到
  bitrateKbps: number;
  // 0～1 的進度
  onProgress?: (progress: number) => void;
};

// 這些副檔名 Mediabunny 讀不了（AVI、WMV），不用試，直接交給伺服器
const SERVER_ONLY_EXTENSIONS = [".avi", ".wmv"];

// 瀏覽器有沒有 WebCodecs 的音訊解碼（iOS 26 以前的 Safari、Android 版 Firefox 沒有）
function hasAudioDecoder(): boolean {
  return typeof window !== "undefined" && "AudioDecoder" in window;
}

function isServerOnlyFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return SERVER_ONLY_EXTENSIONS.some((ext) => name.endsWith(ext));
}

export async function convertVideoToAudio(file: File, options: ConvertOptions): Promise<LocalAudioResult> {
  if (isServerOnlyFile(file) || !hasAudioDecoder()) {
    throw new LocalAudioError("NEEDS_SERVER");
  }
  const core = await import("./videoToAudioCore");
  return core.convertInBrowser(file, options);
}
