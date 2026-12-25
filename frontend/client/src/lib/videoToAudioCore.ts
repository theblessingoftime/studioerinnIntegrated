// 影片轉 MP3／M4A 真正用到 Mediabunny 的部分。只會被 videoToAudio.ts 用 await import() 載入，
// 所以只有在「影片轉 MP3」頁按下轉換時才會下載。說明見 videoToAudio.ts 開頭
import {
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  MATROSKA,
  MP4,
  Mp3OutputFormat,
  Mp4OutputFormat,
  Output,
  QTFF,
  WEBM,
  canEncodeAudio,
} from "mediabunny";
import mp3WorkerUrl from "mp3-encoder-worker?url";
import { LocalAudioError, type ConvertOptions, type LocalAudioResult } from "./videoToAudio";

let mp3EncoderReady = false;

// 瀏覽器幾乎都沒有內建 MP3 編碼器，才註冊 LAME 版；有的話用內建的
async function prepareMp3Encoder() {
  if (mp3EncoderReady) {
    return;
  }
  if (!(await canEncodeAudio("mp3"))) {
    // MP3 編碼器（約 120KB）只有轉 MP3 才下載，轉 M4A 用不到
    const { registerMp3Encoder } = await import("@mediabunny/mp3-encoder");
    const workerKey = Symbol.for("@mediabunny/mp3-encoder:workerUrl");
    (globalThis as Record<symbol, unknown>)[workerKey] = mp3WorkerUrl;
    registerMp3Encoder();
  }
  mp3EncoderReady = true;
}

export async function convertInBrowser(file: File, options: ConvertOptions): Promise<LocalAudioResult> {
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, MATROSKA, WEBM] });

  let audioTrack;
  try {
    audioTrack = await input.getPrimaryAudioTrack();
  } catch {
    // 讀不懂這個檔案（格式不支援或檔頭壞掉）：伺服器的 ffmpeg 可能讀得懂
    throw new LocalAudioError("NEEDS_SERVER");
  }
  if (!audioTrack) {
    throw new LocalAudioError("NO_AUDIO");
  }

  const bitrate = options.bitrateKbps * 1000;
  let output;
  let audioOptions;
  let copied = false;
  if (options.format === "mp3") {
    await prepareMp3Encoder();
    output = new Output({ format: new Mp3OutputFormat(), target: new BufferTarget() });
    audioOptions = { codec: "mp3" as const, bitrate };
  } else {
    // fastStart：把索引放在檔案開頭，跟後端轉 M4A 時的 -movflags +faststart 同樣目的（Apple 音樂才讀得到長度）
    output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    if (audioTrack.codec === "aac") {
      // 不指定 codec 和 bitrate：Mediabunny 會直接搬移 AAC 封包，不重新編碼
      audioOptions = {};
      copied = true;
    } else {
      audioOptions = { codec: "aac" as const, bitrate };
    }
  }

  const conversion = await Conversion.init({
    input,
    output,
    video: { discard: true },
    audio: audioOptions,
    showWarnings: false,
  });
  // 解不開原本的聲音、或這台裝置沒有需要的編碼器：交給伺服器
  if (!conversion.isValid) {
    throw new LocalAudioError("NEEDS_SERVER");
  }
  if (options.onProgress) {
    conversion.onProgress = options.onProgress;
  }

  try {
    await conversion.execute();
  } catch (err) {
    console.error("[videoToAudio]", err);
    throw new LocalAudioError("NEEDS_SERVER");
  }

  const buffer = output.target.buffer;
  if (!buffer || buffer.byteLength === 0) {
    throw new LocalAudioError("NEEDS_SERVER");
  }
  let mimeType = "audio/mp4";
  if (options.format === "mp3") {
    mimeType = "audio/mpeg";
  }
  return { blob: new Blob([buffer], { type: mimeType }), copied };
}
