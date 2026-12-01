// fluent-ffmpeg 的共用設定與 Promise 包裝。
// 為什麼抽出來：audio.js、videos.js 各自設定一次執行檔路徑，
// 「逾時就砍掉、斷線就砍掉、完成或失敗才結束」的寫法也重複兩份
const ffmpeg = require('fluent-ffmpeg');
const config = require('../config');

// 執行檔路徑：有設定 FFMPEG_PATH / FFPROBE_PATH 就用設定的（Docker 裡是同版的 7.0.2），
// 沒設定才用 npm 套件內附的版本（本機開發用）。
// ⚠️ require 寫在 || 後面：有設定路徑時就不會載入 npm 套件，Docker 映像檔裡可以不放這兩個套件
// （ffprobe-static 內附所有作業系統的版本，光它就 336MB，而且是 2018 年的舊版）
const ffmpegPath = config.get('media.ffmpegPath') || require('ffmpeg-static');
const ffprobePath = config.get('media.ffprobePath') || require('ffprobe-static').path;

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

// 執行已經設定好的 ffmpeg command，轉檔完成時 resolve，失敗時 reject。
// timeoutMs：異常檔案卡太久就強制停止
// signal：使用者斷線時強制停止（見 utils/abortOnClose.js）
function runCommand(command, outputPath, { timeoutMs, signal }) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      command.kill('SIGKILL');
    }, timeoutMs);

    const onAbort = () => {
      command.kill('SIGKILL');
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const finish = () => {
      clearTimeout(timer);
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    };

    command
      .on('error', (err) => {
        finish();
        reject(err);
      })
      .on('end', () => {
        finish();
        resolve();
      })
      .save(outputPath);
  });
}

// 讀取檔案的 metadata（串流、解析度、取樣率…）。讀取失敗 resolve null，由呼叫端決定預設值
function probe(filePath) {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) {
        console.warn('[ffprobe error]', err.message);
        return resolve(null);
      }
      resolve(metadata);
    });
  });
}

// 檢查 ffprobe 實際讀出的容器格式是否在白名單內。
// 為什麼：副檔名和 mimetype 都能偽造。曾有人做出「內含 HLS 播放清單」的惡意影片檔，
// ffmpeg 會照著清單去讀主機上的檔案（例如 /etc/passwd），再把內容轉進輸出影片裡。
// format_name 是 ffprobe 判斷出的「實際格式」，例如 "mov,mp4,m4a,3gp,3g2,mj2"、"hls"，
// 只要不在白名單（例如 hls、concat）就拒絕
function hasAllowedContainer(metadata, allowedContainers) {
  if (!metadata || !metadata.format || !metadata.format.format_name) {
    return false;
  }
  const names = metadata.format.format_name.split(',');
  return names.some((name) => allowedContainers.includes(name));
}

// 從 metadata 找出第一條指定類型（'audio' / 'video'）的串流，找不到回傳 null
function findStream(metadata, codecType) {
  if (!metadata || !Array.isArray(metadata.streams)) {
    return null;
  }
  const stream = metadata.streams.find((s) => s.codec_type === codecType);
  return stream || null;
}

module.exports = { ffmpeg, runCommand, probe, hasAllowedContainer, findStream };
