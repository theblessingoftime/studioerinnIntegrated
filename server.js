// 啟動伺服器 —— 單一伺服器版本（前端 + API 都在這裡）
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const fs = require('node:fs');
const app = require('./app');

const PORT = Number(process.env.PORT) || 3001;
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
const OUTPUT_DIR = process.env.OUTPUT_DIR || './output';

const MAX_IMAGE_SIZE_MB = Number(process.env.MAX_IMAGE_SIZE_MB) || 5;
const MAX_AUDIO_SIZE_MB = Number(process.env.MAX_AUDIO_SIZE_MB) || 300;
const MAX_VIDEO_SIZE_MB = Number(process.env.MAX_VIDEO_SIZE_MB) || 2048;

// 確保 uploads/ 和 output/ 資料夾存在（三種資源共用同一組目錄）
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// 自動清理機制
// -----------------------------------------------------------------------
// uploads/ 裡的暫存檔案，各支路由（images.js / audio.js / videos.js）處理完
// 都已經會自己刪掉（cleanupTemp），這裡是防呆用的第二道保險（例如伺服器中途
// 當掉，來不及清）。
//
// output/ 裡「轉檔完成的結果檔案」原本完全沒有清理機制 —— 使用者用過就一直
// 留在硬碟上，尤其現在影片上限拉到 2GB，累積起來的速度會比以前快很多，
// 所以這裡加一個定期清理：檔案建立超過 CLEANUP_MAX_AGE_MS 就自動刪除，
// 反正下載連結本來就只是「這次轉檔的暫時結果」，不是要長期保存的東西。
const CLEANUP_MAX_AGE_MS = 60 * 60 * 1000; // 1 小時
const CLEANUP_INTERVAL_MS = 30 * 60 * 1000; // 每 30 分鐘掃一次

function cleanupOldFiles(dir, maxAgeMs) {
  fs.readdir(dir, (err, entries) => {
    if (err) {
      console.warn(`[cleanup] 讀取 ${dir} 失敗：${err.message}`);
      return;
    }
    const now = Date.now();
    entries.forEach((name) => {
      if (name === '.gitkeep') return;
      const filePath = path.join(dir, name);
      fs.stat(filePath, (statErr, stats) => {
        if (statErr || !stats.isFile()) return;
        if (now - stats.mtimeMs > maxAgeMs) {
          fs.unlink(filePath, (unlinkErr) => {
            if (unlinkErr) {
              console.warn(`[cleanup] 刪除 ${filePath} 失敗：${unlinkErr.message}`);
            } else {
              console.log(`[cleanup] 已清除過期檔案：${filePath}`);
            }
          });
        }
      });
    });
  });
}

function runCleanup() {
  cleanupOldFiles(UPLOAD_DIR, CLEANUP_MAX_AGE_MS);
  cleanupOldFiles(OUTPUT_DIR, CLEANUP_MAX_AGE_MS);
}

// 啟動時先跑一次（處理上次伺服器意外關閉、來不及清的殘留檔案），之後每 30 分鐘跑一次
runCleanup();
setInterval(runCleanup, CLEANUP_INTERVAL_MS);

app.listen(PORT, () => {
  console.log('========================================');
  console.log('  媒體轉檔工具（圖片 / 音樂 / 影片 合併版）');
  console.log(`📁 上傳目錄：${UPLOAD_DIR}`);
  console.log(`📁 輸出目錄：${OUTPUT_DIR}`);
  console.log(`📏 圖片單檔上限：${MAX_IMAGE_SIZE_MB} MB`);
  console.log(`📏 音樂單檔上限：${MAX_AUDIO_SIZE_MB} MB`);
  console.log(`📏 影片單檔上限：${MAX_VIDEO_SIZE_MB} MB`);
  console.log(`🧹 自動清理：output/、uploads/ 內超過 ${CLEANUP_MAX_AGE_MS / 60000} 分鐘的檔案，每 ${CLEANUP_INTERVAL_MS / 60000} 分鐘檢查一次`);
  console.log('========================================');
  console.log(`✅ Server listening on http://localhost:${PORT}`);
  console.log('');
  console.log('測試方式：');
  console.log(`  curl -F "image=@your-photo.jpg" http://localhost:${PORT}/images/process`);
  console.log(`  curl -F "audio=@your-track.flac" -F "format=aac" http://localhost:${PORT}/audio/process`);
  console.log(`  curl -F "video=@your-clip.mp4" http://localhost:${PORT}/videos/process`);
  console.log('');
});
