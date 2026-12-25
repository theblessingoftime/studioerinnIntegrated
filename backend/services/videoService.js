// 影片轉檔的商業邏輯：支援哪些格式、quality 怎麼換算成 ffmpeg 參數、怎麼呼叫 ffmpeg。
// service 不碰 req / res，也不決定 HTTP 狀態碼
const fs = require('node:fs');
const config = require('../config');
const { createCommand, runCommand, probe, hasAllowedContainer, findStream } = require('../utils/ffmpeg');
const targetPlan = require('./videoTargetPlan');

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
//   gif        ── 只取影片的一小段（見下面的 GIF_*），沒有聲音
const ALLOWED_FORMATS = ['mp4', 'webm', 'mov', 'avi', 'wmv', 'gif'];

// GIF 的限制。GIF 每一張都是完整的圖片、只有 256 色，檔案大小跟「秒數 × 寬度 × 每秒張數」成正比：
// 480px、每秒 12 張、5 秒約 1～3MB，再長就不適合傳給別人看，應該用影片
const GIF_MAX_DURATION_SEC = 10;
const GIF_DEFAULT_DURATION_SEC = 5;
const GIF_MAX_WIDTH = 480;
const GIF_FPS = 12;

// 每個檔案 10 分鐘逾時保護（實測 60 秒的 1080p 轉 MP4，60 秒逾時會被砍斷）
const PROCESS_TIMEOUT_MS = 10 * 60 * 1000;

// 壓到指定大小時，結果超過目標就調低位元率重做，最多做幾次
const TARGET_MAX_ATTEMPTS = 3;
// 壓到指定大小時的最高畫質。內容簡單的影片用這個畫質就會小於目標，不用硬塞到目標大小
const TARGET_CRF = 20;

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
  const crfNote = '（固定品質模式，位元率依畫面內容自動調整）';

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
      // -pix_fmt yuv420p：iPhone 的 HDR 影片是 10-bit，不指定的話輸出也會是 10-bit 的 H.264，
      // 很多電腦、電視和瀏覽器播不出來
      .outputOptions([`-crf ${crf}`, '-preset veryfast', '-pix_fmt yuv420p', '-movflags +faststart']);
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

// GIF 實際的寬度上限：使用者填的寬度和 GIF_MAX_WIDTH 取小的
function getGifWidth(maxWidth) {
  if (!maxWidth || maxWidth > GIF_MAX_WIDTH) {
    return GIF_MAX_WIDTH;
  }
  return maxWidth;
}

// 把影片的一段轉成 GIF，寫入 outputPath，回傳 { qualityNote }。
// startSec、durationSec 由 controller 先檢查過（durationSec 已經扣掉超過影片結尾的部分）。
//
// 為什麼要 palettegen + paletteuse：GIF 一張圖最多 256 色，ffmpeg 預設用固定的通用色盤，
// 照片類的畫面會有明顯的色塊。先掃過這一段做出專屬色盤，再用這個色盤上色，顏色會自然很多。
// stats_mode=diff：色盤以「會動的部分」為主，背景不動的影片效果較好
async function convertVideoToGif({ inputPath, outputPath, startSec, durationSec, maxWidth, signal }) {
  const width = getGifWidth(maxWidth);
  const filter = [
    `fps=${GIF_FPS}`,
    `scale='min(${width},iw)':-2:flags=lanczos`,
    'split[frames][forPalette]',
  ].join(',') + ';[forPalette]palettegen=stats_mode=diff[palette];[frames][palette]paletteuse=dither=bayer:bayer_scale=5';

  const command = createCommand(inputPath);
  // seekInput 會放在 -i 前面：ffmpeg 直接跳到開始時間，不用從頭解碼，長影片也很快
  command
    .seekInput(startSec)
    .duration(durationSec)
    .noAudio()
    .outputOptions(['-vf', filter, '-loop', '0', '-sn', '-dn'])
    .toFormat('gif');
  await runCommand(command, outputPath, { timeoutMs: PROCESS_TIMEOUT_MS, signal });

  const seconds = Math.round(durationSec * 10) / 10;
  return { qualityNote: `${seconds} 秒、每秒 ${GIF_FPS} 張、寬度最多 ${width}px，沒有聲音` };
}

// 手機直拍的影片，存的常常是橫的畫面，再加一個「請轉 90 度」的標記。
// ffmpeg 轉檔時會自動轉正，所以計算尺寸時寬高要對調
function getDisplaySize(metadata) {
  const { width, height } = getVideoInfo(metadata);
  const videoStream = findStream(metadata, 'video');
  // 新版 ffprobe 寫在 rotation，舊版寫在 tags.rotate（fluent-ffmpeg 會把 rotation 放在串流的最外層）
  let rotation = 0;
  if (videoStream && videoStream.rotation !== undefined) {
    rotation = Number(videoStream.rotation) || 0;
  } else if (videoStream && videoStream.tags && videoStream.tags.rotate) {
    rotation = Number(videoStream.tags.rotate) || 0;
  }
  if (Math.abs(rotation) % 180 === 90) {
    return { width: height, height: width };
  }
  return { width, height };
}

// 最小可以壓到多少 KB；讀不到影片長度時回傳 null
function getMinTargetKB(metadata) {
  const { durationSec } = getVideoInfo(metadata);
  if (!durationSec) {
    return null;
  }
  return targetPlan.getMinTargetKB(durationSec, findStream(metadata, 'audio') !== null);
}

function createTargetError() {
  const err = new Error('cannot reach target size');
  err.code = 'TARGET_SIZE_UNREACHABLE';
  return err;
}

function isTargetSizeError(err) {
  return Boolean(err) && err.code === 'TARGET_SIZE_UNREACHABLE';
}

// 壓到 targetSizeKB 以下，寫入 outputPath，回傳 { qualityNote, width, height }。
//
// 為什麼用「CRF＋位元率上限」，不用常見的 two-pass：two-pass 要完整編碼兩次，2 vCPU 的主機太慢。
// 加上 -maxrate／-bufsize 後，平均位元率不會超過上限，通常做一次就會小於目標；
// 少數超過時再依比例調低重做。所有嘗試合計不能超過 PROCESS_TIMEOUT_MS
async function convertVideoToTargetSize({ inputPath, outputPath, targetSizeKB, maxWidth, metadata, originalSize, signal }) {
  const { fps, durationSec } = getVideoInfo(metadata);
  const { width, height } = getDisplaySize(metadata);
  const targetBytes = targetSizeKB * targetPlan.BYTES_PER_KB;
  // 原檔比目標小時，也不要比原檔大，免得越「壓」越大
  let budgetBytes = Math.min(targetBytes, originalSize);
  const limitBytes = targetBytes;
  const deadline = Date.now() + PROCESS_TIMEOUT_MS;

  for (let attempt = 1; attempt <= TARGET_MAX_ATTEMPTS; attempt += 1) {
    let plan = targetPlan.planTargetEncode({
      targetBytes: budgetBytes,
      durationSec,
      width,
      height,
      fps,
      hasAudio: findStream(metadata, 'audio') !== null,
      maxWidth,
    });
    // 原檔本來就很小，照原檔大小算不出來時，改用使用者指定的目標
    if (!plan && attempt === 1 && budgetBytes < targetBytes) {
      budgetBytes = targetBytes;
      plan = targetPlan.planTargetEncode({
        targetBytes,
        durationSec,
        width,
        height,
        fps,
        hasAudio: findStream(metadata, 'audio') !== null,
        maxWidth,
      });
    }
    if (!plan) {
      throw createTargetError();
    }

    const command = createCommand(inputPath);
    const filters = [`scale=trunc(iw*${plan.scale}/2)*2:trunc(ih*${plan.scale}/2)*2`];
    if (plan.fps) {
      filters.unshift(`fps=${plan.fps}`);
    }
    command
      .videoFilters(filters)
      .videoCodec('libx264')
      .outputOptions([
        `-crf ${TARGET_CRF}`,
        `-maxrate ${plan.videoKbps}k`,
        `-bufsize ${plan.bufferKbits}k`,
        '-preset veryfast',
        '-pix_fmt yuv420p',
        '-movflags +faststart',
        '-sn',
        '-dn',
      ]);
    if (plan.audio) {
      command
        .audioCodec('aac')
        .outputOptions([`-b:a ${plan.audio.audioKbps}k`, `-ac ${plan.audio.channels}`]);
    } else {
      command.noAudio();
    }
    await runCommand(command, outputPath, { timeoutMs: Math.max(1, deadline - Date.now()), signal });

    const outputSize = (await fs.promises.stat(outputPath)).size;
    if (outputSize <= limitBytes) {
      const output = getVideoInfo(await probe(outputPath));
      return {
        qualityNote: `解析度 ${output.width}x${output.height}，影像位元率上限 ${plan.videoKbps}kbps`,
        width: output.width,
        height: output.height,
      };
    }
    // 依超過的比例調低，再多扣 3% 留餘裕
    budgetBytes = Math.floor(budgetBytes * (limitBytes / outputSize) * 0.97);
  }
  throw createTargetError();
}

module.exports = {
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  ALLOWED_FORMATS,
  GIF_MAX_DURATION_SEC,
  GIF_DEFAULT_DURATION_SEC,
  GIF_MAX_WIDTH,
  probeVideo,
  isSupportedVideo,
  getVideoInfo,
  getDisplaySize,
  getMinTargetKB,
  qualityToCrf,
  qualityToVideoBitrateKbps,
  convertVideo,
  convertVideoToTargetSize,
  convertVideoToGif,
  isTargetSizeError,
};
