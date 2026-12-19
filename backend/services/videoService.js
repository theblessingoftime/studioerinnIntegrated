// 影片轉檔的商業邏輯：支援哪些格式、quality 怎麼換算成 ffmpeg 參數、怎麼呼叫 ffmpeg。
// service 不碰 req / res，也不決定 HTTP 狀態碼
const config = require('../config');
const { createCommand, runCommand, probe, hasAllowedContainer, findStream } = require('../utils/ffmpeg');

// 支援輸入：MP4、MOV、WebM、AVI、MKV、WMV
const ALLOWED_MIME_TYPES = [
  'video/mp4',
  'video/quicktime', // .mov
  'video/webm',
  'video/x-msvideo', // .avi
  'video/x-matroska', // .mkv
  'video/x-ms-wmv', // .wmv
];
const ALLOWED_EXTENSIONS = ['.mp4', '.mov', '.webm', '.avi', '.mkv', '.wmv'];

// ffprobe 判斷出的「實際容器格式」白名單。
// mp4 / mov → "mov,mp4,m4a,3gp,3g2,mj2"；mkv / webm → "matroska,webm"；avi → "avi"；wmv → "asf"
const ALLOWED_CONTAINERS = ['mov', 'mp4', 'matroska', 'webm', 'avi', 'asf'];

// 輸出格式：
//   mp4 / webm ── H.264 / VP9，CRF 品質控制，壓縮效率最好
//   mov        ── 跟 mp4 同一套編碼（H.264 + AAC），只是容器不同
//   avi / wmv  ── 相容性優先的老編碼組合，同畫質下檔案會明顯比較大
const ALLOWED_FORMATS = ['mp4', 'webm', 'mov', 'avi', 'wmv'];

// 每個檔案 10 分鐘逾時保護（實測 60 秒的 1080p 轉 MP4，60 秒逾時會被砍斷）
const PROCESS_TIMEOUT_MS = 10 * 60 * 1000;

// 讀不到來源影片資訊時的保守預設值
const DEFAULT_VIDEO_INFO = { width: 1280, height: 720, fps: 30, durationSec: 0 };

// 讀取檔案的 metadata（讀不到回傳 null）。controller 只呼叫一次，結果傳給下面的函式共用
function probeVideo(filePath) {
  return probe(filePath);
}

// 實際內容是白名單內的容器，而且真的有一條影像串流，才算支援的影片檔
function isSupportedVideo(metadata) {
  return hasAllowedContainer(metadata, ALLOWED_CONTAINERS) && findStream(metadata, 'video') !== null;
}

// 從 metadata 整理出寬、高、幀率、長度（秒）；缺少的欄位用保守預設值
function getVideoInfo(metadata) {
  const videoStream = findStream(metadata, 'video');
  if (!videoStream) {
    return DEFAULT_VIDEO_INFO;
  }
  const width = videoStream.width || DEFAULT_VIDEO_INFO.width;
  const height = videoStream.height || DEFAULT_VIDEO_INFO.height;

  // r_frame_rate 是 "30/1" 或 "30000/1001" 這種分數字串
  let fps = DEFAULT_VIDEO_INFO.fps;
  if (videoStream.r_frame_rate) {
    const [num, den] = videoStream.r_frame_rate.split('/').map(Number);
    if (den) {
      fps = num / den || DEFAULT_VIDEO_INFO.fps;
    }
  }

  let durationSec = DEFAULT_VIDEO_INFO.durationSec;
  if (metadata.format && metadata.format.duration) {
    durationSec = Number(metadata.format.duration) || 0;
  }
  return { width, height, fps, durationSec };
}

// 1-100 的 quality → CRF。CRF 跟 quality 相反：數字越小畫質越好。
// 只適用 mp4（libx264）、webm（libvpx-vp9）這兩顆支援「固定品質」模式的編碼器
function qualityToCrf(quality, format) {
  if (format === 'webm') {
    // libvpx-vp9 建議 CRF 約 15-35
    return Math.round(35 - (quality / 100) * 20);
  }
  // libx264 建議 CRF 約 18-28
  return Math.round(28 - (quality / 100) * 10);
}

// avi（mpeg4）、wmv（wmv2）不支援 CRF，只能用位元率控制畫質。
// 位元率必須跟「輸出解析度」連動：同樣 8000kbps，給 480p 是浪費，給 4K 卻會很糊。
//   位元率(kbps) = 寬 × 高 × fps × 每像素位元數 ÷ 1000
// 0.03（quality=1）～0.12（quality=100）是這類老編碼器「可接受」到「幾乎看不出差異」的區間
function qualityToVideoBitrateKbps(quality, width, height, fps) {
  const bitsPerPixelPerFrame = 0.03 + (quality / 100) * 0.09;
  const bitrateKbps = (width * height * fps * bitsPerPixelPerFrame) / 1000;
  // 上下限保護，避免 8K 或 fps 讀取異常時算出離譜的數字
  return Math.round(Math.min(20000, Math.max(300, bitrateKbps)));
}

// 64k（quality=1）～maxKbps（quality=100）
function qualityToAudioBitrateKbps(quality, maxKbps) {
  return Math.round(64 + (quality / 100) * (maxKbps - 64));
}

// 這次轉檔實際要套用的寬度上限（0 代表不縮放）。
// webm 一律套用 webmMaxWidth：VP9 編碼時間跟像素數量幾乎成正比，1080p 縮到 720p 約省一半以上時間
function getEffectiveMaxWidth(format, maxWidth) {
  if (format !== 'webm') {
    return maxWidth;
  }
  const webmMaxWidth = config.get('limits.webmMaxWidth');
  if (!maxWidth || maxWidth > webmMaxWidth) {
    return webmMaxWidth;
  }
  return maxWidth;
}

// avi / wmv：依「實際輸出解析度」換算位元率，回傳 qualityNote
function applyBitrateFormat(command, { format, quality, maxWidth, videoInfo }) {
  let width = videoInfo.width;
  if (maxWidth) {
    width = Math.min(maxWidth, videoInfo.width);
  }
  // 維持原始長寬比，四捨五入到偶數（多數編碼器要求寬高是偶數）
  const height = Math.round((videoInfo.height * (width / videoInfo.width)) / 2) * 2;
  const videoBitrate = qualityToVideoBitrateKbps(quality, width, height, videoInfo.fps);

  if (format === 'avi') {
    // mpeg4（XviD/DivX 世代）+ mp3：老舊播放器、電視幾乎都吃得下
    const audioBitrate = qualityToAudioBitrateKbps(quality, 320);
    command
      .videoCodec('mpeg4')
      .audioCodec('libmp3lame')
      .outputOptions([`-b:v ${videoBitrate}k`, `-b:a ${audioBitrate}k`, '-vtag xvid']);
  } else {
    // 舊版 WMV（wmv2）：新版 WMV3/VC-1 有專利限制，FFmpeg 只能解碼不能編碼
    const audioBitrate = qualityToAudioBitrateKbps(quality, 192);
    command
      .videoCodec('wmv2')
      .audioCodec('wmav2')
      .outputOptions([`-b:v ${videoBitrate}k`, `-b:a ${audioBitrate}k`]);
  }
  return `影像位元率約 ${videoBitrate}kbps（依 ${width}x${height} 解析度換算）`;
}

// 依輸出格式設定編碼器，回傳這次套用的品質說明（qualityNote）
function applyFormat(command, options) {
  const { format, quality, maxWidth, videoInfo } = options;
  const crfNote = '（固定品質模式，位元率由 ffmpeg 依畫面內容自動決定）';

  if (format === 'webm') {
    const crf = qualityToCrf(quality, format);
    // -b:v 0：讓 CRF 全權決定位元率
    // -deadline good -cpu-used 5：VP9 預設追求極致壓縮率、速度非常慢，
    //   5 是 good 模式下最快的檔位，畫質損失很小
    // -row-mt 1：讓 VP9 用多執行緒編碼（預設只吃 1 顆 CPU）
    command
      .videoCodec('libvpx-vp9')
      .audioCodec('libopus')
      .outputOptions([`-crf ${crf}`, '-b:v 0', '-deadline good', '-cpu-used 5', '-row-mt 1']);
    let note = `CRF ${crf}${crfNote}`;
    if (videoInfo.width > maxWidth) {
      note += `，WebM 輸出寬度上限 ${maxWidth}px`;
    }
    return note;
  }
  if (format === 'mp4' || format === 'mov') {
    const crf = qualityToCrf(quality, format);
    command
      .videoCodec('libx264')
      .audioCodec('aac')
      .outputOptions([`-crf ${crf}`, '-preset veryfast', '-movflags +faststart']);
    return `CRF ${crf}${crfNote}`;
  }
  if (format === 'avi' || format === 'wmv') {
    return applyBitrateFormat(command, options);
  }
  throw new Error(`未處理的影片格式：${format}`);
}

// 轉檔並寫入 outputPath，回傳 { qualityNote }。
// metadata 由 controller 先用 probeVideo 讀好傳進來，避免同一個檔案 probe 兩次
async function convertVideo({ inputPath, outputPath, format, quality, maxWidth, metadata, signal }) {
  const command = createCommand(inputPath);
  const videoInfo = getVideoInfo(metadata);
  const effectiveMaxWidth = getEffectiveMaxWidth(format, maxWidth);

  // 有寬度上限才縮放；min(上限, iw) 確保原影片較窄時不放大，
  // -2 讓 ffmpeg 自動算出符合編碼器要求的偶數高度
  if (effectiveMaxWidth) {
    command.videoFilters(`scale='min(${effectiveMaxWidth},iw)':-2`);
  }

  const qualityNote = applyFormat(command, {
    format,
    quality,
    maxWidth: effectiveMaxWidth,
    videoInfo,
  });
  await runCommand(command, outputPath, { timeoutMs: PROCESS_TIMEOUT_MS, signal });
  return { qualityNote };
}

module.exports = {
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  ALLOWED_FORMATS,
  probeVideo,
  isSupportedVideo,
  getVideoInfo,
  convertVideo,
};
