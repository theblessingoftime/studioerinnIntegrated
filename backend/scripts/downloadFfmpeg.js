// 下載 ffmpeg / ffprobe 7.0.2（Docker build 時使用，見 backend/Dockerfile 的 media-tools 階段）
//
// 用法：node scripts/downloadFfmpeg.js <輸出資料夾>
//
// 為什麼不用 Dockerfile 的 ADD 直接下載：
//   ADD 下載單一檔案有 60 秒時限，ffmpeg 約 25～30MB，網路速度不到約 420KB/秒就一定會失敗
//   （實際在台灣的家用網路連 GitHub 遇過，連續兩次都剛好在 60 秒失敗）。
//   這支程式：單次最多等 10 分鐘、失敗自動重試、一樣驗證 SHA256。
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

// 跟本機開發用的 ffmpeg-static 套件同一個來源、同一個版本
const RELEASE_URL = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1';

// 每個檔案的 SHA256。下載的內容只要被改過一個 byte，雜湊值就會完全不同，
// 用來確認檔案沒有被竄改、也沒有下載不完整（OWASP A08 軟體完整性）
const CHECKSUMS = {
  x64: {
    ffmpeg: 'bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa',
    ffprobe: '25d9b6ccb05e3d9de9e04e31e2506d8dd7f9f0418981965ac6df12e8d3afd067',
  },
  arm64: {
    ffmpeg: '754a678672298bc68156adff58aa7385a592c2b30b1d0ae8750c45c915c4bac0',
    ffprobe: '2ab6aba60ee84412dff9188720703376cb4e7aaf7e0b5e43aa8249f2acae5bf8',
  },
};

const MAX_ATTEMPTS = 3;
const ATTEMPT_TIMEOUT_MS = 10 * 60 * 1000;

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// 下載一次：HTTP 狀態不是 2xx、或超過 10 分鐘都算失敗
async function fetchOnce(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS) });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

// 下載並驗證 SHA256，失敗時重試。
// 重試前等待的時間逐次拉長（2 秒、4 秒），給網路一點恢復的時間
async function downloadVerified(url, expectedSha256) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const startedAt = Date.now();
      const buffer = await fetchOnce(url);
      const actual = sha256(buffer);
      if (actual !== expectedSha256) {
        throw new Error(`SHA256 不符：預期 ${expectedSha256}，實際 ${actual}`);
      }
      const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
      console.log(`下載完成並通過 SHA256 驗證：${url}（${buffer.length} bytes，${seconds} 秒）`);
      return buffer;
    } catch (err) {
      // fetch 失敗時 err.message 只有「fetch failed」，真正原因（DNS、連線逾時、憑證…）在 err.cause
      let reason = err.message;
      if (err.cause) {
        reason += `（${err.cause.code || ''} ${err.cause.message || ''}）`;
      }
      console.warn(`第 ${attempt}/${MAX_ATTEMPTS} 次下載失敗：${url}，原因：${reason}`);
      if (attempt === MAX_ATTEMPTS) {
        throw err;
      }
      await wait(2000 * attempt);
    }
  }
  throw new Error('不應該執行到這裡');
}

async function main() {
  const outputDir = process.argv[2];
  if (!outputDir) {
    throw new Error('請指定輸出資料夾，例如：node scripts/downloadFfmpeg.js /tools');
  }

  // process.arch：EC2 t3 系列是 x64，Apple Silicon 的 Mac 是 arm64
  const checksums = CHECKSUMS[process.arch];
  if (!checksums) {
    throw new Error(`不支援的 CPU 架構：${process.arch}（只支援 x64、arm64）`);
  }

  fs.mkdirSync(outputDir, { recursive: true });
  for (const name of ['ffmpeg', 'ffprobe']) {
    const url = `${RELEASE_URL}/${name}-linux-${process.arch}.gz`;
    const gzipped = await downloadVerified(url, checksums[name]);
    const target = path.join(outputDir, name);
    fs.writeFileSync(target, zlib.gunzipSync(gzipped));
    fs.chmodSync(target, 0o755);
  }
}

main().catch((err) => {
  console.error(`ffmpeg / ffprobe 下載失敗：${err.message}`);
  process.exit(1);
});
