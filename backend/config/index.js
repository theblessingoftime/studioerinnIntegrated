// 集中讀取所有環境變數。
// 為什麼：原本 images.js、audio.js、videos.js、app.js、server.js 各自讀一次 process.env，
// 預設值散落五個地方，改一個忘了改另一個就會不一致。
// 全部集中到這裡，其他檔案一律用 config.get('xxx.yyy') 取值。
const path = require('path');

// 專案根目錄。相對路徑一律以這裡為基準，不受「從哪個資料夾啟動 node」影響
const PROJECT_ROOT = path.join(__dirname, '..');

// 讀取「正數」型別的環境變數：沒設定就用預設值；設定了但不是正數就直接報錯（fail fast），
// 讓設定錯誤在啟動時就爆出來，而不是上線後才發現上限變成 NaN
function readPositiveNumber(name, defaultValue) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') {
    return defaultValue;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`環境變數 ${name} 必須是正數，目前是「${raw}」`);
  }
  return value;
}

// 讀取「0 或正整數」型別的環境變數（例如 TRUST_PROXY 的 0 代表不信任任何代理）
function readNonNegativeInteger(name, defaultValue) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') {
    return defaultValue;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`環境變數 ${name} 必須是 0 或正整數，目前是「${raw}」`);
  }
  return value;
}

// 路徑一律轉成絕對路徑：
// 絕對路徑（例如 Docker 裡的 /app/output）維持原樣，相對路徑（./output）以專案根目錄為基準
function readDirectory(name, defaultValue) {
  const raw = process.env[name] || defaultValue;
  return path.resolve(PROJECT_ROOT, raw);
}

const settings = {
  web: {
    port: readPositiveNumber('PORT', 3001),
    // 前面有幾層反向代理（Nginx）。決定要不要相信 X-Forwarded-For 標頭裡的使用者 IP。
    // 預設 0（不信任）：本機直接連線時，攻擊者可以自己填 X-Forwarded-For，
    // 每次換一個假 IP 就能繞過 rate limit（實測過）。
    // 部署到 EC2、前面有 Nginx 時設成 1：Nginx 會用真正的連線 IP 覆寫這個標頭（見 deploy/nginx/studioerinn.conf）
    trustProxy: readNonNegativeInteger('TRUST_PROXY', 0),
  },
  storage: {
    uploadDir: readDirectory('UPLOAD_DIR', './uploads'),
    outputDir: readDirectory('OUTPUT_DIR', './output'),
    publicDir: path.join(PROJECT_ROOT, 'public'),
    // 轉檔結果與暫存檔保留多久（分鐘）。保留越短：越省硬碟，使用者的檔案也越少機會外洩
    fileRetentionMinutes: readPositiveNumber('FILE_RETENTION_MINUTES', 60),
    // 多久檢查一次過期檔案（分鐘）
    cleanupIntervalMinutes: readPositiveNumber('CLEANUP_INTERVAL_MINUTES', 30),
  },
  limits: {
    imageMaxMB: readPositiveNumber('MAX_IMAGE_SIZE_MB', 20),
    audioMaxMB: readPositiveNumber('MAX_AUDIO_SIZE_MB', 300),
    videoMaxMB: readPositiveNumber('MAX_VIDEO_SIZE_MB', 200),
    convertPerHour: readPositiveNumber('CONVERT_LIMIT_PER_HOUR', 20),
    concurrentJobs: readPositiveNumber('MAX_CONCURRENT_JOBS', 2),
    // 每個 IP 每小時最多申請幾次「全部下載」打包（見 middlewares/zipLimiter.js）
    zipPerHour: readPositiveNumber('ZIP_LIMIT_PER_HOUR', 30),
    // WebM（VP9 編碼）比 MP4 慢很多：同一段 10 秒 1080p 影片，mp4 約 4 秒、webm 約 67 秒（2 vCPU 實測）。
    // 所以轉 webm 時限制影片長度，並把寬度縮到 720p 等級
    webmMaxDurationSec: readPositiveNumber('WEBM_MAX_DURATION_SEC', 60),
    webmMaxWidth: readPositiveNumber('WEBM_MAX_WIDTH', 1280),
    // 影片轉音訊的備援（/audio/from-video）最長只收 2 小時的影片：更長的影片在 2 vCPU 主機上可能超過轉檔逾時。
    // 在瀏覽器處理的影片不受這個限制（不會上傳）
    videoAudioMaxDurationSec: readPositiveNumber('VIDEO_AUDIO_MAX_DURATION_SEC', 2 * 60 * 60),
  },
  media: {
    // ffmpeg / ffprobe 執行檔的絕對路徑。空字串代表使用 npm 套件內附的版本（見 utils/ffmpeg.js）
    ffmpegPath: process.env.FFMPEG_PATH || '',
    ffprobePath: process.env.FFPROBE_PATH || '',
  },
};

// 用「點」分隔的路徑取值，例如 get('limits.imageMaxMB')。
// 打錯字（例如 get('limit.imageMaxMB')）會直接報錯，而不是默默拿到 undefined
function get(key) {
  const value = key.split('.').reduce((current, part) => {
    if (current === undefined || current === null) {
      return undefined;
    }
    return current[part];
  }, settings);

  if (value === undefined) {
    throw new Error(`找不到設定：${key}`);
  }
  return value;
}

module.exports = { get };
