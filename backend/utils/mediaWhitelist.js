// 允許 ffmpeg / ffprobe 讀取的格式與編碼。不在名單上的一律不讀。
//
// 為什麼需要：ffmpeg 內建約 500 種解碼器，大多是冷門或很舊的格式。
// 攻擊者可以做一個特製檔案，利用其中某個解碼器的漏洞讓程式當掉，甚至執行任意程式
// （例如 2026/6 公開的 CVE-2026-8461，問題出在很少人用的 MagicYUV 解碼器）。
// 使用者真正會上傳的只有下面這些，其他全部關掉，以後冷門格式再出現漏洞也影響不到我們。
//
// 要支援新的編碼時，在這裡加一筆，並在 tests/mediaWhitelist.test.js 補測試。
// ⚠️ 要填「解碼器」的名稱，不一定等於編碼名稱：例如 mp3 預設用 mp3float、AV1 會用 libdav1d。
//    用 ffmpeg -decoders 可以查

const VIDEO_DECODERS = [
  'h264', // 手機、行車紀錄器、大部分的 MP4
  'hevc', // iPhone 的「高效率」影片
  'libdav1d', 'libaom-av1', 'av1',
  'vp8', 'vp9',
  'mpeg4', 'msmpeg4', 'h263', // 舊的 AVI（DivX、Xvid）
  'mjpeg', // 舊相機、舊行車紀錄器的 AVI；也是音樂檔的 JPG 封面
  'png', // 音樂檔的 PNG 封面
  'prores', // iPhone Pro、剪輯軟體的 MOV
  'wmv1', 'wmv2', 'wmv3', 'vc1',
];

const AUDIO_DECODERS = [
  'aac', 'mp3float', 'mp3', 'alac', 'flac',
  'opus', 'libopus', 'vorbis', 'libvorbis',
  'ac3', 'eac3',
  'wmav1', 'wmav2', 'wmapro',
  'adpcm_ms', 'adpcm_ima_wav', // 舊錄音筆、舊行車紀錄器
  // 沒有壓縮的 PCM（WAV、MOV、AVI 常見），差別只在位元深度與排列方式
  'pcm_u8', 'pcm_s16le', 'pcm_s16be', 'pcm_s24le', 'pcm_s24be', 'pcm_s32le', 'pcm_s32be',
  'pcm_f32le', 'pcm_f32be', 'pcm_f64le', 'pcm_mulaw', 'pcm_alaw',
];

// 轉檔不會用到字幕，但 ffprobe 會打開檔案裡的「每一條」串流，
// 沒列進來的話，帶有文字字幕的 MKV、MP4 會整個被拒絕
const SUBTITLE_DECODERS = ['srt', 'subrip', 'ass', 'ssa', 'mov_text', 'webvtt', 'text'];

// 允許的檔案格式（ffmpeg 的 demuxer 名稱）。mov 同時負責 MP4、M4A；asf 就是 WMV
const DEMUXERS = ['mov', 'matroska', 'avi', 'asf', 'flac', 'mp3', 'aac', 'wav'];

// 加在「輸入檔」前面的參數，ffmpeg 與 ffprobe 共用。
// ffmpeg 會在啟動解碼器「之前」比對名單，名單以外的解碼器完全不會執行
const INPUT_SAFETY_ARGS = [
  // 只能讀本機檔案，不能透過檔案內容連到其他網址
  '-protocol_whitelist', 'file',
  '-format_whitelist', DEMUXERS.join(','),
  '-codec_whitelist', [...VIDEO_DECODERS, ...AUDIO_DECODERS, ...SUBTITLE_DECODERS].join(','),
];

// 從 ffprobe 的錯誤訊息找出「被白名單擋下的編碼名稱」，用來告訴使用者原因。
// 不是因為白名單而失敗（例如檔案損壞）時回傳 null
function findBlockedCodec(errorMessage) {
  const match = errorMessage.match(/Codec \(([\w-]+)\) not on whitelist/);
  if (!match) {
    return null;
  }
  return match[1];
}

module.exports = { INPUT_SAFETY_ARGS, findBlockedCodec };
