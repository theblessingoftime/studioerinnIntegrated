// 測試用的素材檔，大多在測試開始時即時產生，不把二進位檔放進 git（HEIC 例外，見下方）
const fs = require('node:fs');
const os = require('node:os');
const path = require('path');
const { execFileSync } = require('node:child_process');
const sharp = require('sharp');
// 規則跟 utils/ffmpeg.js 一樣：有設定 FFMPEG_PATH 就用（CI 裡跟正式環境一樣是 Debian 的套件），沒設定才用 npm 套件內附的版本。
// CI 用 npm ci --ignore-scripts 安裝，ffmpeg-static 不會下載執行檔，寫死 require 會找不到檔案（ENOENT）。
// 直接讀 process.env、不透過 config：config 在 require 時就讀取環境變數，
// 這裡先載入會留下一份快取，影響之後自己設定環境變數再載入 app 的測試
const ffmpegPath = process.env.FFMPEG_PATH || require('ffmpeg-static');

// 預先做好、放進 git 的測試素材（目前只有 HEIC）
const STATIC_FIXTURE_DIR = path.join(__dirname, '..', 'fixtures');

// 每個測試檔建立自己的暫存資料夾，測試結束後刪掉
function createTempDirs() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studioerinn-test-'));
  const uploadDir = path.join(root, 'uploads');
  const outputDir = path.join(root, 'output');
  const fixtureDir = path.join(root, 'fixtures');
  fs.mkdirSync(uploadDir);
  fs.mkdirSync(outputDir);
  fs.mkdirSync(fixtureDir);
  return { root, uploadDir, outputDir, fixtureDir };
}

function runFfmpeg(args) {
  execFileSync(ffmpegPath, ['-loglevel', 'error', '-y', ...args]);
}

async function createFixtures(fixtureDir) {
  const files = {
    photo: path.join(fixtureDir, 'photo.jpg'),
    portrait: path.join(fixtureDir, 'portrait.jpg'),
    bomb: path.join(fixtureDir, 'bomb.png'),
    text: path.join(fixtureDir, 'note.txt'),
    bigImage: path.join(fixtureDir, 'big.jpg'),
    tone: path.join(fixtureDir, 'tone.wav'),
    clip: path.join(fixtureDir, 'clip.mp4'),
    bigVideo: path.join(fixtureDir, 'big.mp4'),
    longClip: path.join(fixtureDir, 'long.mp4'),
    svgAsPng: path.join(fixtureDir, 'svg-content.png'),
    avifAsPng: path.join(fixtureDir, 'avif-content.png'),
    secretSegment: path.join(fixtureDir, 'secret.ts'),
    hlsPlaylist: path.join(fixtureDir, 'evil.mp4'),
    magicYuv: path.join(fixtureDir, 'magicyuv.avi'),
    // HEIC 是例外：Node 這邊沒有 HEIC 編碼器，無法在測試時產生，
    // 所以預先做好放在 tests/fixtures/（用 Python 的 pillow-heif 產生，兩個檔案合計約 14KB）
    heic: path.join(STATIC_FIXTURE_DIR, 'small.heic'), // 400x300
    heicBomb: path.join(STATIC_FIXTURE_DIR, 'bomb.heic'), // 8000x7000，5,600 萬像素，檔案只有 13KB
  };

  // 一般照片：640x480
  await sharp({ create: { width: 640, height: 480, channels: 3, background: '#4a90d9' } })
    .jpeg()
    .toFile(files.photo);

  // 模擬手機直拍：像素存成橫的 400x200，EXIF 標記 6 = 顯示時要順時針轉 90 度。
  // 左半邊紅、右半邊藍；轉正後應該是 200x400，上半邊紅、下半邊藍
  await sharp({ create: { width: 400, height: 200, channels: 3, background: '#0000ff' } })
    .composite([
      {
        input: { create: { width: 200, height: 200, channels: 3, background: '#ff0000' } },
        left: 0,
        top: 0,
      },
    ])
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 95 })
    .toFile(files.portrait);

  // 圖片炸彈：1 億像素，但純色 PNG 壓縮後只有幾百 KB
  await sharp({
    create: { width: 10000, height: 10000, channels: 3, background: '#ffffff' },
    limitInputPixels: false,
  })
    .png({ compressionLevel: 9 })
    .toFile(files.bomb);

  fs.writeFileSync(files.text, '這不是圖片');

  // 「超過上限」的大檔：測試時把上限設成 1MB，內容不必是真的媒體檔。
  // 只比上限多 32KB：伺服器一超過上限就回 413 並關閉連線，
  // 如果檔案大很多，測試端還在送的資料會撞上已關閉的連線（EPIPE），測試就會時好時壞
  const justOverLimit = 1024 * 1024 + 32 * 1024;
  fs.writeFileSync(files.bigImage, Buffer.alloc(justOverLimit, 1));
  fs.writeFileSync(files.bigVideo, Buffer.alloc(justOverLimit, 1));

  // 1 秒的 440Hz 音訊
  runFfmpeg(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', files.tone]);

  // 1 秒、320x240 的影片（含音軌）
  runFfmpeg([
    '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=15',
    '-f', 'lavfi', '-i', 'sine=duration=1',
    '-t', '1', '-pix_fmt', 'yuv420p', files.clip,
  ]);

  // 正常內容、但編碼是很少人用的 MagicYUV：測試「編碼白名單」有沒有擋下來。
  // 這個解碼器出過嚴重漏洞（CVE-2026-8461）；這裡只是一般影片，不含攻擊內容
  runFfmpeg([
    '-f', 'lavfi', '-i', 'testsrc=size=64x48:rate=5',
    '-t', '1', '-c:v', 'magicyuv', '-pix_fmt', 'yuv420p', files.magicYuv,
  ]);

  // 3 秒的影片：測試「WebM 長度上限」用
  runFfmpeg([
    '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=15',
    '-t', '3', '-pix_fmt', 'yuv420p', files.longClip,
  ]);

  // 副檔名是 .png、內容卻是 SVG / AVIF：sharp 會用 librsvg / libheif 解析（兩者都出過漏洞），
  // 用來測試「看檔案內容判斷格式」有沒有擋下來
  fs.writeFileSync(
    files.svgAsPng,
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10"/></svg>'
  );
  await sharp({ create: { width: 16, height: 16, channels: 3, background: '#0af' } })
    .avif()
    .toFile(files.avifAsPng);

  // 模擬「主機上的私人檔案」：一段真的影音檔
  runFfmpeg([
    '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=15',
    '-f', 'lavfi', '-i', 'sine=duration=1',
    '-t', '1', '-pix_fmt', 'yuv420p', files.secretSegment,
  ]);

  // 惡意 HLS 播放清單：上傳時檔名會取成 .m3u8、mimetype 宣稱 video/mp4 或 audio/mpeg，
  // 內容卻是叫 ffmpeg 去讀主機上的 secret.ts（絕對路徑）。
  // 沒有 ffprobe 格式白名單時，ffmpeg 真的會打開這個檔案
  const playlist = `#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1.0,\n${files.secretSegment}\n#EXT-X-ENDLIST\n`;
  fs.writeFileSync(files.hlsPlaylist, playlist);

  return files;
}

function removeTempDirs(root) {
  fs.rmSync(root, { recursive: true, force: true });
}

module.exports = { createTempDirs, createFixtures, runFfmpeg, removeTempDirs };
