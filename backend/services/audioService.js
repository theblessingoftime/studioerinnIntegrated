// 音樂轉檔的商業邏輯：支援哪些格式、quality 怎麼換算成 ffmpeg 參數、怎麼呼叫 ffmpeg。
// service 不碰 req / res，也不決定 HTTP 狀態碼
const { createCommand, runCommand, probe, hasAllowedContainer, findStream } = require('../utils/ffmpeg');

// 支援輸入：FLAC、MP3、AAC/M4A、ALAC（容器同樣是 m4a）、WAV
const ALLOWED_MIME_TYPES = [
  'audio/flac',
  'audio/x-flac',
  'audio/mpeg', // mp3
  'audio/mp3',
  'audio/aac',
  'audio/x-aac',
  'audio/mp4', // aac / alac 都包在 m4a(mp4) 容器裡，光靠 mimetype 分不出來
  'audio/x-m4a',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/vnd.wave',
];
const ALLOWED_EXTENSIONS = ['.flac', '.mp3', '.aac', '.m4a', '.wav'];

// ffprobe 判斷出的「實際容器格式」白名單（m4a 會被判斷成 "mov,mp4,m4a,..."）
const ALLOWED_CONTAINERS = ['flac', 'mp3', 'aac', 'mov', 'mp4', 'm4a', 'wav'];

// 輸出格式：aac、alac 都輸出成 m4a 容器（-f ipod 是 ffmpeg 產生 Apple Music 相容 m4a 的慣用寫法）
const ALLOWED_FORMATS = ['mp3', 'aac', 'alac', 'wav', 'flac'];
const EXT_MAP = { mp3: 'mp3', aac: 'm4a', alac: 'm4a', wav: 'wav', flac: 'flac' };

// 每個檔案 90 秒逾時保護（音樂通常比影片小，但無損格式仍可能偏大）
const PROCESS_TIMEOUT_MS = 90 * 1000;

// flac 是唯一 Apple Music 不原生支援的格式
function isAppleMusicCompatible(format) {
  return format !== 'flac';
}

// 1-100 的 quality → mp3 / aac 的位元率（64k～320k，四捨五入到 16k）
function qualityToBitrate(quality) {
  const raw = 64 + (quality / 100) * 256;
  const rounded = Math.round(raw / 16) * 16;
  return Math.min(320, Math.max(64, rounded));
}

// 1-100 的 quality → flac 的 compression level（0-8）。
// ⚠️ flac 是無損格式，compression level 只影響壓縮花多久、檔案多小，不影響音質
function qualityToFlacCompression(quality) {
  const level = Math.round(8 - (quality / 100) * 8);
  return Math.min(8, Math.max(0, level));
}

// 讀取檔案的 metadata（讀不到回傳 null）。controller 只呼叫一次，結果傳給下面的函式共用
function probeAudio(filePath) {
  return probe(filePath);
}

// 實際內容是白名單內的容器，而且真的有一條音訊串流，才算支援的音樂檔
function isSupportedAudio(metadata) {
  return hasAllowedContainer(metadata, ALLOWED_CONTAINERS) && findStream(metadata, 'audio') !== null;
}

// sampleRate 只做「降頻」：使用者指定的值 >= 原始取樣率時不套用
// （升頻不會提升音質，跟圖片 maxWidth 的 withoutEnlargement 是同一個概念）。
// 回傳實際要套用的取樣率，不套用時回傳 null
function getEffectiveSampleRate(metadata, requestedSampleRate) {
  if (!requestedSampleRate) {
    return null;
  }
  const audioStream = findStream(metadata, 'audio');
  let originalSampleRate = null;
  if (audioStream && audioStream.sample_rate) {
    originalSampleRate = Number(audioStream.sample_rate);
  }
  if (!originalSampleRate || requestedSampleRate < originalSampleRate) {
    return requestedSampleRate;
  }
  return null;
}

// 依輸出格式設定編碼器，回傳這次套用的品質說明（qualityNote）
function applyFormat(command, format, quality) {
  switch (format) {
    case 'mp3': {
      const bitrate = qualityToBitrate(quality);
      command.audioCodec('libmp3lame').audioBitrate(`${bitrate}k`);
      return `位元率約 ${bitrate}kbps`;
    }
    case 'aac': {
      const bitrate = qualityToBitrate(quality);
      // -movflags +faststart：把檔案索引搬到最前面，
      // 否則部分版本的 Apple Music 匯入後會無法播放、時間長度顯示異常
      command
        .audioCodec('aac')
        .audioBitrate(`${bitrate}k`)
        .toFormat('ipod')
        .outputOptions(['-movflags +faststart']);
      return `位元率約 ${bitrate}kbps`;
    }
    case 'alac': {
      command.audioCodec('alac').toFormat('ipod').outputOptions(['-movflags +faststart']);
      return '無損格式，音質不受 quality 參數影響';
    }
    case 'wav': {
      command.audioCodec('pcm_s16le'); // CD 規格 16-bit PCM
      return '無損格式，音質不受 quality 參數影響';
    }
    case 'flac': {
      const level = qualityToFlacCompression(quality);
      command.audioCodec('flac').outputOptions([`-compression_level ${level}`]);
      return `無損格式，quality 只影響壓縮率（compression level ${level}），不影響音質`;
    }
    default:
      throw new Error(`未處理的音樂格式：${format}`);
  }
}

// ── 影片轉音訊 ──
// 平常在使用者的瀏覽器處理（前端 /video-to-mp3），這支 API 是瀏覽器做不到時的備援
// （舊手機的瀏覽器、AVI／WMV、瀏覽器解不開的音訊格式），而且要先問過使用者才會上傳
const VIDEO_AUDIO_FORMATS = ['mp3', 'm4a'];

// 抽音軌不用處理畫面，比轉影片快很多（10 分鐘的影片轉 MP3 約 6 秒，雲端 Intel 主機實測），
// 但影片最長可到 2 小時（limits.videoAudioMaxDurationSec），t4g（ARM）可能比較慢，
// 所以逾時比音樂的 90 秒寬、比影片轉檔的 10 分鐘短
const VIDEO_AUDIO_TIMEOUT_MS = 5 * 60 * 1000;

function hasAudioStream(metadata) {
  return findStream(metadata, 'audio') !== null;
}

// 影片原本的聲音就是 AAC（手機、相機拍的 MP4、MOV 幾乎都是），轉 M4A 時直接把音軌拿出來、不重新編碼：
// 音質跟原本一模一樣，而且幾乎不花時間
function canCopyAac(metadata) {
  const audioStream = findStream(metadata, 'audio');
  return Boolean(audioStream) && audioStream.codec_name === 'aac';
}

// 把影片的第一條音軌轉成 mp3 或 m4a，寫入 outputPath，回傳 { qualityNote, copied }
async function extractAudioFromVideo({ inputPath, outputPath, format, quality, metadata, signal }) {
  const command = createCommand(inputPath);
  // -map 0:a:0：只取第一條音軌（有些影片有多國語言音軌）；-vn -sn -dn：不要畫面、字幕、資料串流
  command.noVideo().outputOptions(['-map 0:a:0', '-sn', '-dn']);

  let qualityNote;
  let copied = false;
  if (format === 'm4a' && canCopyAac(metadata)) {
    command.audioCodec('copy').toFormat('ipod').outputOptions(['-movflags +faststart']);
    qualityNote = '直接取出影片原本的 AAC 音軌，沒有重新編碼，音質跟影片相同';
    copied = true;
  } else if (format === 'm4a') {
    qualityNote = applyFormat(command, 'aac', quality);
  } else {
    qualityNote = applyFormat(command, 'mp3', quality);
  }

  await runCommand(command, outputPath, { timeoutMs: VIDEO_AUDIO_TIMEOUT_MS, signal });
  return { qualityNote, copied };
}

// 轉檔並寫入 outputPath，回傳 { qualityNote }
async function convertAudio({ inputPath, outputPath, format, quality, sampleRate, signal }) {
  const command = createCommand(inputPath);

  // 很多音樂檔（尤其 CD rip）內嵌封面圖，技術上是多一條 video stream。
  // 這個工具只處理音訊，用 -vn 排除，否則塞進 m4a 容器時容易讓整首轉檔失敗
  command.noVideo();

  if (sampleRate) {
    command.audioFrequency(sampleRate);
  }

  const qualityNote = applyFormat(command, format, quality);
  await runCommand(command, outputPath, { timeoutMs: PROCESS_TIMEOUT_MS, signal });
  return { qualityNote };
}

module.exports = {
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  ALLOWED_FORMATS,
  EXT_MAP,
  isAppleMusicCompatible,
  probeAudio,
  isSupportedAudio,
  getEffectiveSampleRate,
  convertAudio,
  VIDEO_AUDIO_FORMATS,
  hasAudioStream,
  extractAudioFromVideo,
};
