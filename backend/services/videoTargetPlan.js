// 「壓到指定大小」的計算：目標大小 → 位元率 → 解析度。只有數學，不呼叫 ffmpeg，方便單獨測試。
//
// 原理：檔案大小 = 位元率 × 長度。長度固定，所以由目標大小可以倒推位元率。
// 但位元率太低時，高解析度會糊成方塊，縮小解析度反而比較清楚，所以要再依位元率選解析度。

// 使用者可以指定的範圍（KB）。1 KB 用 1000 bytes 算，理由跟圖片相同（見 imageService.js）
const BYTES_PER_KB = 1000;
const TARGET_SIZE_MIN_KB = 500;
const TARGET_SIZE_MAX_KB = 200_000;
// 只支援 MP4（H.264）：最多裝置能播，編碼也最快
const TARGET_SIZE_FORMAT = 'mp4';

// 畫面短邊的選項。短邊 720 就是一般說的 720p，直式影片也適用
const SHORT_EDGES = [2160, 1440, 1080, 720, 480, 360, 240];

// 每個像素、每一格至少要分到多少位元，畫面才不會明顯變糊。
// 0.035 大約等於 1080p 30fps 用 2,200kbps、720p 30fps 用 970kbps。
// 調高會更早縮小解析度（畫面較不會糊成方塊），調低會保留較高的解析度（字和車牌較清楚）
const MIN_BITS_PER_PIXEL = 0.035;
// 縮到 240p 還低於這個位元率就不做了，硬壓出來的影片看不清楚
const MIN_VIDEO_KBPS = 90;
// 位元率不夠時，超過 30fps 的影片先降到 30fps，比縮小畫面划算
const REDUCED_FPS = 30;

// MP4 檔案本身的索引也占空間：固定約 10kbps，再留 1% 的餘裕
const OVERHEAD_KBPS = 10;
const SAFETY_RATIO = 0.99;

// ffmpeg 的位元率緩衝（bufsize）最多幾秒。緩衝越大，動作多的片段可以借用越多位元率，畫質比較平均；
// 但最多會超過「位元率 × 長度」這麼多，所以計算位元率時要先扣掉
const MAX_BUFFER_SEC = 10;
const BUFFER_RATIO = 0.1;

// 總位元率越低，聲音分到越少。64kbps 以下改成單聲道，聲音會比較清楚
const AUDIO_STEPS = [
  { minTotalKbps: 1000, audioKbps: 128, channels: 2 },
  { minTotalKbps: 500, audioKbps: 96, channels: 2 },
  { minTotalKbps: 250, audioKbps: 64, channels: 2 },
  { minTotalKbps: 0, audioKbps: 48, channels: 1 },
];
const LOWEST_AUDIO_KBPS = 48;

function getBufferSec(durationSec) {
  return Math.min(MAX_BUFFER_SEC, durationSec * BUFFER_RATIO);
}

function getTotalKbps(targetBytes, durationSec) {
  const seconds = durationSec + getBufferSec(durationSec);
  return (targetBytes * 8 * SAFETY_RATIO) / 1000 / seconds - OVERHEAD_KBPS;
}

// 這個長度的影片，最小可以壓到多少 KB。做不到時用來告訴使用者「至少要填多少」
function getMinTargetKB(durationSec, hasAudio) {
  let kbps = MIN_VIDEO_KBPS + OVERHEAD_KBPS;
  if (hasAudio) {
    kbps += LOWEST_AUDIO_KBPS;
  }
  const seconds = durationSec + getBufferSec(durationSec);
  return Math.ceil((kbps * seconds * 1000) / 8 / SAFETY_RATIO / BYTES_PER_KB);
}

// 縮到指定短邊需要的比例；不放大
function getScale(width, height, shortEdge, maxWidth) {
  let scale = Math.min(1, shortEdge / Math.min(width, height));
  if (maxWidth) {
    scale = Math.min(scale, maxWidth / width);
  }
  return scale;
}

// 回傳 { videoKbps, bufferKbits, audio, scale, fps }；目標太小做不到時回傳 null。
// fps 是 null 代表維持原本的幀率。width、height 要用「轉正後」的尺寸（見 videoService 的 getDisplaySize）
function planTargetEncode({ targetBytes, durationSec, width, height, fps, hasAudio, maxWidth }) {
  const totalKbps = getTotalKbps(targetBytes, durationSec);
  let audio = null;
  let videoKbps = totalKbps;
  if (hasAudio) {
    audio = AUDIO_STEPS.find((step) => totalKbps >= step.minTotalKbps) || AUDIO_STEPS[AUDIO_STEPS.length - 1];
    videoKbps -= audio.audioKbps;
  }
  videoKbps = Math.floor(videoKbps);
  if (videoKbps < MIN_VIDEO_KBPS) {
    return null;
  }

  // 從原始解析度開始往下找，第一個「位元率夠用」的就是答案
  const sourceShortEdge = Math.min(width, height);
  const candidates = [sourceShortEdge, ...SHORT_EDGES.filter((edge) => edge < sourceShortEdge)];
  const baseFps = Math.min(fps, REDUCED_FPS);
  let scale = 1;
  for (const shortEdge of candidates) {
    scale = getScale(width, height, shortEdge, maxWidth);
    const pixelsPerSec = width * scale * height * scale * baseFps;
    if ((videoKbps * 1000) / pixelsPerSec >= MIN_BITS_PER_PIXEL) {
      break;
    }
  }

  let outputFps = null;
  const pixelsPerSec = width * scale * height * scale * fps;
  if (fps > REDUCED_FPS && (videoKbps * 1000) / pixelsPerSec < MIN_BITS_PER_PIXEL) {
    outputFps = REDUCED_FPS;
  }

  return {
    videoKbps,
    bufferKbits: Math.max(1, Math.round(videoKbps * getBufferSec(durationSec))),
    audio,
    scale,
    fps: outputFps,
  };
}

module.exports = {
  BYTES_PER_KB,
  TARGET_SIZE_MIN_KB,
  TARGET_SIZE_MAX_KB,
  TARGET_SIZE_FORMAT,
  MIN_TOTAL_KBPS: MIN_VIDEO_KBPS + OVERHEAD_KBPS,
  getMinTargetKB,
  planTargetEncode,
};
