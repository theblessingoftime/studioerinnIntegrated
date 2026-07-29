//後端核心邏輯（上傳、壓縮、轉檔）
const express = require('express');
const fs = require('node:fs');//刪暫存檔（fs.unlink）和讀取處理後的檔案大小（fs.statSync）
const path = require('path');//組合輸出路徑
const crypto = require('crypto');//產生隨機字串，確保每個輸出檔名都是唯一的
const { formidable, errors: formidableErrors } = require('formidable');//formidable：解析 multipart/form-data 的函式、errors: formidableErrors：formidable 定義的錯誤代碼清單，重新命名成 formidableErrors，後面用來判斷是不是「檔案太大」的錯誤
const ffmpeg = require('fluent-ffmpeg');//呼叫 ffmpeg 的 Node 包裝，跟圖片專案的 sharp 是同樣的角色
const ffmpegPath = require('ffmpeg-static');//提供 ffmpeg 執行檔本身，不用另外裝系統套件
const ffprobePath = require('ffprobe-static').path;//提供 ffprobe 執行檔，用來讀取影片的 metadata（時長、解析度）

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

// ─────────────────────────────────────────────────────────────
// 讀取上傳設定（跟圖片專案的 getProcessConfig() 概念一樣）
// ─────────────────────────────────────────────────────────────

function getProcessConfig() {
  const uploadDir = process.env.UPLOAD_DIR || './uploads';
  const outputDir = process.env.OUTPUT_DIR || './output';
  const mbFileSize = Number(process.env.MAX_VIDEO_SIZE_MB) || 2048;
  const maxFileSize = mbFileSize * 1024 * 1024; // 影片比圖片大很多，預設單檔限制 2048MB(2GB)
  return { uploadDir, outputDir, maxFileSize };
}

const config = getProcessConfig();

// 支援輸入格式：MP4、MOV、WebM、AVI、MKV、WMV
const ALLOWED_MIME_TYPES = [
  'video/mp4',
  'video/quicktime',   // .mov
  'video/webm',
  'video/x-msvideo',   // .avi
  'video/x-matroska',  // .mkv
  'video/x-ms-wmv',    // .wmv
];

// mimetype 備援：不同瀏覽器/作業系統對這幾種老格式回報的 mimetype 不太一致
// （例如有些環境會把 .wmv、.avi 都回報成 application/octet-stream），
// 跟音樂/圖片專案同一套做法：mimetype 或副檔名符合其一就放行。
const ALLOWED_EXTENSIONS = ['.mp4', '.mov', '.webm', '.avi', '.mkv', '.wmv'];

function isAllowedVideoFile(file) {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) return true;
  const name = (file.originalFilename || '').toLowerCase();
  return ALLOWED_EXTENSIONS.some((extension) => name.endsWith(extension));
}

// 輸出格式：
//   mp4 / webm ── H.264 / VP9，CRF 品質控制，現代格式，畫質/壓縮效率最好
//   mov        ── 跟 mp4 同一套編碼（H.264 + AAC），只是容器換成 QuickTime 慣用的 mov
//   avi / wmv  ── 刻意選「相容性優先」的老編碼組合，讓老舊播放器/裝置也吃得下，
//                 代價是壓縮效率比 H.264 差，同畫質下檔案會明顯比較大
const ALLOWED_FORMATS = ['mp4', 'webm', 'mov', 'avi', 'wmv'];

// 每個輸出檔案給 10 分鐘逾時保護，避免異常檔案把 server 卡死
// （60 秒對稍長、解析度較高的影片來說太短，實測 60 秒 1080p 轉 MP4 就會被砍斷）
const PROCESS_TIMEOUT_MS = 10 * 60 * 1000;

function cleanupTemp(filePath) {
  fs.unlink(filePath, (err) => {
    if (err) {
      console.warn('[cleanup]', err.message);
    }
  });
}

// 把 1-100 的 quality 轉成 ffmpeg 的 CRF
// 圖片的 quality 是「數字越大畫質越好」，但 ffmpeg 的 CRF 相反：數字越小畫質越好、檔案越大
// 這裡做一層轉換，讓前台操作邏輯跟圖片專案維持一致的體感
// 只適用於 mp4（libx264）、webm（libvpx-vp9）── 這兩顆現代編碼器才支援 CRF 這種「固定品質」模式
function qualityToCrf(quality, format) {
  if (format === 'webm') {
    // libvpx-vp9 建議 CRF 範圍約 15-35
    return Math.round(35 - (quality / 100) * 20);
  }
  // libx264 建議 CRF 範圍約 18-28，是最常拿來當「肉眼看不出差異」的區間
  return Math.round(28 - (quality / 100) * 10);
}

// avi（mpeg4）、wmv（wmv2）這兩顆老編碼器不支援 CRF 固定品質模式，
// 只能用位元率（bitrate）控制畫質。
// ⚠️ 修正：位元率必須跟「輸出解析度」連動，不能是一個固定數字——
// 同樣 8000kbps，給 480p 是浪費（用不到這麼多），給 4K 卻遠遠不夠（會很糊）。
// 這裡改用「每個畫素每一幀分配多少位元」（bits per pixel per frame）的方式換算，
// 這是業界估算 mpeg4 系列編碼器合理位元率的常見做法：
//   位元率(kbps) = 寬 × 高 × fps × 每像素位元數 ÷ 1000
// 0.03（quality=1，低）～0.12（quality=100，高）這個範圍，
// 是 mpeg4/wmv2 這類老編碼器在「看得出壓縮但可接受」到「肉眼幾乎看不出差異」之間的合理區間。
function qualityToVideoBitrateKbps(quality, width, height, fps) {
  const bitsPerPixelPerFrame = 0.03 + (quality / 100) * 0.09;
  const pixelsPerSecond = width * height * fps;
  const bitrateKbps = (pixelsPerSecond * bitsPerPixelPerFrame) / 1000;
  // 上下限保護，避免極端解析度/幀率算出離譜的數字（例如 8K 影片或 fps 讀取異常）
  return Math.round(Math.min(20000, Math.max(300, bitrateKbps)));
}

function qualityToAudioBitrateKbps(quality, maxKbps) {
  // 64k（quality=1）～maxKbps（quality=100）
  const raw = 64 + (quality / 100) * (maxKbps - 64);
  return Math.round(raw);
}

// 讀取來源影片的寬、高、幀率，給 qualityToVideoBitrateKbps 計算用。
// 讀取失敗（極少數異常檔案）時回傳一組保守的預設值，不讓整個轉檔流程掛掉。
function probeVideoInfo(filePath) {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) {
        console.warn('[ffprobe error]', err.message);
        return resolve({ width: 1280, height: 720, fps: 30 });
      }
      const videoStream = metadata.streams?.find((s) => s.codec_type === 'video');
      const width = videoStream?.width || 1280;
      const height = videoStream?.height || 720;
      // r_frame_rate 是類似 "30/1" 或 "30000/1001" 的分數字串，換算成數字
      let fps = 30;
      if (videoStream?.r_frame_rate) {
        const [num, den] = videoStream.r_frame_rate.split('/').map(Number);
        if (den) fps = num / den;
      }
      resolve({ width, height, fps: fps || 30 });
    });
  });
}

// ─────────────────────────────────────────────────────────────
// Router
// ─────────────────────────────────────────────────────────────

const router = express.Router();

// 提供 GET /health，回傳服務是否正常（跟圖片專案的規格一致）
router.get('/health', (req, res) => {
  // maxFileSizeMB 一起回傳，前端可以直接顯示目前的上傳限制，
  // 不用在前端另外寫死一份數字、跟後端 .env 的設定脫節
  res.json({
    status: 'ok',
    service: 'video-converter',
    maxFileSizeMB: Math.round(config.maxFileSize / 1024 / 1024),
  });
});

// 使用 multipart/form-data 接收 video 欄位
// 支援 quality 參數（1-100，預設 80）、maxWidth（過寬時等比例縮小）、format（mp4 / webm）
router.post('/process', (req, res) => {
  // 用 formidable 解析 multipart/form-data，跟圖片專案完全同一套寫法
  const form = formidable({
    uploadDir: config.uploadDir,
    keepExtensions: true,
    maxFileSize: config.maxFileSize,
  });

  // 借鑑圖片專案的雙重保護：
  // form.on('error') 接 formidable 自己發出的錯誤事件
  // form.parse callback 的 err 則接解析過程中的錯誤
  form.on('error', (err) => {
    console.error('[formidable error event]', err.message);
  });

  form.parse(req, async (err, fields, files) => {
    if (err) {
      if (!res.headersSent) {
        const isTooLarge = [
          formidableErrors.biggerThanMaxFileSize,
          formidableErrors.biggerThanTotalMaxFileSize,
        ].includes(err.code);
        if (isTooLarge) {
          return res.status(413).json({ error: '影片太大，請上傳較小的檔案' });
        }
        return res.status(500).json({ error: err.message });
      }
      return;
    }

    // formidable v3 每個欄位是陣列，攤平成單一值
    const body = Object.fromEntries(
      Object.entries(fields).map(([key, values]) => [key, values[0]])
    );
    const file = files.video?.[0];

    // ── 驗證上傳的檔案 ──
    // 沒有上傳影片 → 400「請上傳影片」
    if (!file) {
      return res.status(400).json({ error: '請上傳影片' });
    }
    // 只接受支援的影片格式（mimetype 或副檔名符合其一即可，見 isAllowedVideoFile 說明）
    if (!isAllowedVideoFile(file)) {
      cleanupTemp(file.filepath);
      return res.status(400).json({ error: '只支援影片檔案' });
    }

    const tempPath = file.filepath;
    const originalSize = file.size; // 原始檔案大小，單位 bytes

    // 取出參數並給預設值
    const format = (body.format || 'mp4').toLowerCase();
    const quality = body.quality || '80';
    const maxWidth = body.maxWidth || '';

    // ── 驗證 format ──
    if (!ALLOWED_FORMATS.includes(format)) {
      cleanupTemp(tempPath);
      return res.status(400).json({ error: `不支援的格式 "${format}"，可用格式：${ALLOWED_FORMATS.join(', ')}` });
    }

    // ── 驗證 quality（範圍 1-100，預設 80）──
    const qualityNum = Number(quality);
    if (!Number.isFinite(qualityNum) || qualityNum < 1 || qualityNum > 100) {
      cleanupTemp(tempPath);
      return res.status(400).json({ error: '品質請輸入 1 到 100' });
    }

    // ── 驗證 maxWidth（過寬時等比例縮小）──
    const maxWidthNum = Number(maxWidth) || 0;
    if (maxWidth && (!Number.isFinite(maxWidthNum) || maxWidthNum <= 0)) {
      cleanupTemp(tempPath);
      return res.status(400).json({ error: 'maxWidth 必須是正整數' });
    }

    // ── 用 ffmpeg 處理影片 ──
    // 避免直接信任使用者原始檔名 → 用時間戳記 + 隨機字串產生唯一檔名
    const uniqueId = crypto.randomBytes(4).toString('hex');
    const outputFilename = `${Date.now()}-${uniqueId}.${format}`;
    const outputPath = path.join(config.outputDir, outputFilename);

    const command = ffmpeg(tempPath);
    let qualityNote = '';

    // maxWidth 有值才縮放；用 min(maxWidth, iw) 確保原影片較窄時不會被放大
    // -2 讓 ffmpeg 自動算出符合編碼器要求的偶數高度（跟 sharp 的 withoutEnlargement 是同樣的保護概念）
    if (maxWidthNum) {
      command.videoFilters(`scale='min(${maxWidthNum},iw)':-2`);
    }

    // avi、wmv 用位元率控制畫質，位元率必須跟「輸出解析度」連動才合理，
    // 所以只有這兩種格式才需要探測來源影片的寬高/幀率（mp4/webm 用 CRF，畫質自動適配解析度，不用探測）
    let effectiveWidth = 0;
    let effectiveHeight = 0;
    let sourceFps = 30;
    if (format === 'avi' || format === 'wmv') {
      const sourceInfo = await probeVideoInfo(tempPath);
      sourceFps = sourceInfo.fps;
      effectiveWidth = maxWidthNum ? Math.min(maxWidthNum, sourceInfo.width) : sourceInfo.width;
      // 維持原始長寬比，四捨五入到偶數（大多數編碼器要求寬高是偶數）
      effectiveHeight = Math.round((sourceInfo.height * (effectiveWidth / sourceInfo.width)) / 2) * 2;
    }

    if (format === 'webm') {
      const crf = qualityToCrf(qualityNum, format);
      command
        .videoCodec('libvpx-vp9')
        .audioCodec('libopus')
        .outputOptions([`-crf ${crf}`, '-b:v 0']); // -b:v 0 讓 CRF 全權決定位元率
      qualityNote = `CRF ${crf}（固定品質模式，位元率由 ffmpeg 依畫面內容自動決定）`;
    } else if (format === 'mp4' || format === 'mov') {
      // mov 跟 mp4 同一套編碼（H.264 + AAC），只是容器不同；
      // faststart 對 mov 容器一樣適用（跟音樂專案的 M4A faststart 是同個概念）
      const crf = qualityToCrf(qualityNum, format);
      command
        .videoCodec('libx264')
        .audioCodec('aac')
        .outputOptions([`-crf ${crf}`, '-preset veryfast', '-movflags +faststart']);
      qualityNote = `CRF ${crf}（固定品質模式，位元率由 ffmpeg 依畫面內容自動決定）`;
    } else if (format === 'avi') {
      // 相容性優先：mpeg4（老牌 XviD/DivX 那個世代）+ mp3，
      // 老舊播放器、電視、隨身影音設備幾乎都吃得下這個組合
      const videoBitrate = qualityToVideoBitrateKbps(qualityNum, effectiveWidth, effectiveHeight, sourceFps);
      const audioBitrate = qualityToAudioBitrateKbps(qualityNum, 320);
      qualityNote = `影像位元率約 ${videoBitrate}kbps（依 ${effectiveWidth}x${effectiveHeight} 解析度換算）`;
      command
        .videoCodec('mpeg4')
        .audioCodec('libmp3lame')
        .outputOptions([`-b:v ${videoBitrate}k`, `-b:a ${audioBitrate}k`, '-vtag xvid']);
    } else if (format === 'wmv') {
      // 舊版 WMV（wmv2，約 Windows Media Video 8 世代）：
      // FFmpeg 只有這個舊版本的編碼器，新版 WMV3/VC-1 有專利限制，FFmpeg 只能解碼不能編碼
      const videoBitrate = qualityToVideoBitrateKbps(qualityNum, effectiveWidth, effectiveHeight, sourceFps);
      const audioBitrate = qualityToAudioBitrateKbps(qualityNum, 192);
      qualityNote = `影像位元率約 ${videoBitrate}kbps（依 ${effectiveWidth}x${effectiveHeight} 解析度換算）`;
      command
        .videoCodec('wmv2')
        .audioCodec('wmav2')
        .outputOptions([`-b:v ${videoBitrate}k`, `-b:a ${audioBitrate}k`]);
    }

    // 逾時保護：避免一支超長影片把單一 request 卡住太久
    const timeout = setTimeout(() => {
      command.kill('SIGKILL');
    }, PROCESS_TIMEOUT_MS);

    command
      .on('error', (ffmpegErr) => {
        clearTimeout(timeout);
        // 影片處理失敗 → 500「影片處理失敗，請稍後再試」
        console.error('[ffmpeg error]', ffmpegErr.message);
        cleanupTemp(tempPath);
        if (!res.headersSent) {
          res.status(500).json({ error: '影片處理失敗，請稍後再試' });
        }
      })
      .on('end', () => {
        clearTimeout(timeout);
        try {
          // fs.statSync：讀取處理後的檔案大小，檔案已經寫完了，同步讀取沒有問題
          const outputSize = fs.statSync(outputPath).size;

          // savedPercent 公式：(1 - outputSize / originalSize) * 100
          // 轉檔後反而變大時如實呈現，savedPercent 可能是負數
          const savedPercent = Math.round((1 - outputSize / originalSize) * 1000) / 10;

          if (!res.headersSent) {
            res.status(201).json({
              filename: outputFilename,   // 處理後檔名
              originalSize,               // 原始大小（bytes）
              outputSize,                 // 處理後大小（bytes）
              savedPercent,               // 節省比例
              format,                     // 輸出格式
              qualityNote,                // 這次轉檔實際套用的品質參數說明
              previewUrl: `/downloads/${outputFilename}`,  // 前台預覽用 URL
              downloadUrl: `/downloads/${outputFilename}`, // 下載連結
            });
          }
        } catch (statErr) {
          console.error('[stat error]', statErr.message);
          if (!res.headersSent) {
            res.status(500).json({ error: '影片處理失敗，請稍後再試' });
          }
        } finally {
          // 暫存檔清理 → 不管成功或失敗都要清除 uploads/ 的暫存檔
          cleanupTemp(tempPath);
        }
      })
      .save(outputPath);
  });
});

module.exports = router;
