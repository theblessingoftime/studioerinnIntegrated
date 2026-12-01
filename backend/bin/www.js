// 啟動伺服器：讀設定 → 建立資料夾 → 開始定期清理 → listen。
// 為什麼跟 app.js 分開：測試要 require('../app') 直接打 API，
// 如果 require 的時候就開 port、跑排程，測試會互相干擾、Jest 也無法正常結束
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// ⚠️ config 一定要在 dotenv 之後才 require，否則讀不到 .env 的值
const fs = require('node:fs');
const config = require('../config');
const app = require('../app');
const { startCleanupSchedule } = require('../utils/fileCleanup');

// 收到停止訊號後，最多等多久就強制結束（毫秒）。
// docker stop 預設只等 10 秒就會強制砍掉，所以要比 10 秒短
const SHUTDOWN_TIMEOUT_MS = 5000;

function start() {
  const port = config.get('web.port');
  const uploadDir = config.get('storage.uploadDir');
  const outputDir = config.get('storage.outputDir');

  // 確保 uploads/ 和 output/ 存在（三種轉檔共用同一組目錄）
  [uploadDir, outputDir].forEach((dir) => {
    fs.mkdirSync(dir, { recursive: true });
  });

  const retentionMinutes = config.get('storage.fileRetentionMinutes');
  const intervalMinutes = config.get('storage.cleanupIntervalMinutes');
  startCleanupSchedule({
    dirs: [uploadDir, outputDir],
    maxAgeMs: retentionMinutes * 60 * 1000,
    intervalMs: intervalMinutes * 60 * 1000,
  });

  // 聽 0.0.0.0：放進 Docker 容器後，主機才連得進來
  const server = app.listen(port, '0.0.0.0', () => {
    console.log('========================================');
    console.log('  媒體轉檔工具（圖片 / 音樂 / 影片）');
    console.log(`📁 上傳目錄：${uploadDir}`);
    console.log(`📁 輸出目錄：${outputDir}`);
    console.log(`📏 單檔上限：圖片 ${config.get('limits.imageMaxMB')} MB／音樂 ${config.get('limits.audioMaxMB')} MB／影片 ${config.get('limits.videoMaxMB')} MB`);
    console.log(`🚦 每個 IP 每小時 ${config.get('limits.convertPerHour')} 次，全站同時 ${config.get('limits.concurrentJobs')} 個轉檔`);
    console.log(`🧹 自動清理：超過 ${retentionMinutes} 分鐘的檔案，每 ${intervalMinutes} 分鐘檢查一次`);
    console.log(`🔁 信任的反向代理層數（TRUST_PROXY）：${config.get('web.trustProxy')}`);
    console.log('========================================');
    console.log(`✅ Server listening on http://localhost:${port}`);
  });

  // 優雅關閉：docker stop、部署更新時會送 SIGTERM，Ctrl+C 是 SIGINT。
  // 為什麼一定要自己處理：Node 在容器裡是 PID 1，Linux 對 PID 1 的規則是
  // 「沒有自己處理的訊號一律忽略」，不處理的話 docker stop 會等滿 10 秒才強制砍掉
  const shutdown = (signal) => {
    console.log(`收到 ${signal}，停止接受新的請求，準備關閉伺服器`);
    server.close(() => {
      console.log('進行中的請求都已結束，伺服器已關閉');
      process.exit(0);
    });
    // 轉檔可能還要好幾分鐘，不能無限等：超過時限就直接結束
    // （使用者重新整理頁面再轉一次即可；unref 讓這個計時器不會擋住正常結束）
    setTimeout(() => {
      console.warn(`等待超過 ${SHUTDOWN_TIMEOUT_MS / 1000} 秒，強制結束進行中的轉檔`);
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

try {
  start();
} catch (err) {
  // 例如 .env 的 MAX_VIDEO_SIZE_MB 填錯（config 會 fail fast），直接結束，不要帶著錯的設定上線
  console.error('伺服器啟動失敗：', err.message);
  process.exit(1);
}
