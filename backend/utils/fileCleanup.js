// 暫存檔、過期檔案的清理。
// 為什麼抽出來：原本 images.js、audio.js、videos.js 各有一份一模一樣的 cleanupTemp，
// server.js 裡又有一份定期清理，同樣的事寫在四個地方
const fs = require('node:fs');
const path = require('path');

// 刪除單一暫存檔。刪不掉只記 log，不影響回應
// （例如檔案已經被定期清理先刪掉了，這不是需要讓使用者知道的錯誤）
function cleanupTemp(filePath) {
  if (!filePath) {
    return;
  }
  fs.unlink(filePath, (err) => {
    if (err) {
      console.warn('[cleanup]', err.message);
    }
  });
}

// 刪除資料夾內「最後修改時間超過 maxAgeMs」的檔案（.gitkeep 保留）
function cleanupOldFiles(dir, maxAgeMs) {
  fs.readdir(dir, (err, entries) => {
    if (err) {
      console.warn(`[cleanup] 讀取 ${dir} 失敗：${err.message}`);
      return;
    }
    const now = Date.now();
    entries.forEach((name) => {
      if (name === '.gitkeep') {
        return;
      }
      const filePath = path.join(dir, name);
      fs.stat(filePath, (statErr, stats) => {
        if (statErr || !stats.isFile()) {
          return;
        }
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

// 定期清理 uploads/ 與 output/。
// uploads/：各 controller 處理完都會自己刪暫存檔，這裡是伺服器中途當掉時的第二道保險。
// output/：轉檔結果只是「這次轉檔的暫時結果」，超過時間就刪，避免影片檔把硬碟塞滿。
// 啟動時先跑一次（清掉上次意外關機的殘留），之後每 intervalMs 跑一次
function startCleanupSchedule({ dirs, maxAgeMs, intervalMs }) {
  const run = () => {
    dirs.forEach((dir) => cleanupOldFiles(dir, maxAgeMs));
  };
  run();
  return setInterval(run, intervalMs);
}

module.exports = { cleanupTemp, startCleanupSchedule };
