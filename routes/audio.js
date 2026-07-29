//後端核心邏輯（上傳、壓縮、轉檔）
const express = require('express');
const fs = require('node:fs');//刪暫存檔（fs.unlink）和讀取處理後的檔案大小（fs.statSync）
const path = require('path');//組合輸出路徑
const crypto = require('crypto');//產生隨機字串，確保每個輸出檔名都是唯一的
const { formidable, errors: formidableErrors } = require('formidable');//解析 multipart/form-data，跟圖片/影片專案完全同一套寫法
const ffmpeg = require('fluent-ffmpeg');//呼叫 ffmpeg 的 Node 包裝，跟圖片專案的 sharp、影片專案的 fluent-ffmpeg 是同樣的角色
const ffmpegPath = require('ffmpeg-static');//提供 ffmpeg 執行檔本身，不用另外裝系統套件
const ffprobePath = require('ffprobe-static').path;//提供 ffprobe 執行檔，這裡會實際拿來讀取原始取樣率（影片專案有裝但沒真正用到）

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

// ─────────────────────────────────────────────────────────────
// 讀取上傳設定（跟圖片/影片專案的 getProcessConfig() 概念一樣）
// ─────────────────────────────────────────────────────────────

function getProcessConfig() {
  const uploadDir = process.env.UPLOAD_DIR || './uploads';
  const outputDir = process.env.OUTPUT_DIR || './output';
  const mbFileSize = Number(process.env.MAX_AUDIO_SIZE_MB) || 300;
  const maxFileSize = mbFileSize * 1024 * 1024; // 無損音樂單檔可能較大，預設單檔限制 300MB
  return { uploadDir, outputDir, maxFileSize };
}

const config = getProcessConfig();

// 支援輸入格式：FLAC、MP3、AAC/M4A、ALAC（容器同樣是 m4a）、WAV
// 不同瀏覽器/作業系統回報的 mimetype 不太一致，這裡盡量涵蓋常見情況
const ALLOWED_MIME_TYPES = [
  'audio/flac',
  'audio/x-flac',
  'audio/mpeg',       // mp3
  'audio/mp3',
  'audio/aac',
  'audio/x-aac',
  'audio/mp4',        // aac / alac 都是包在 m4a(mp4) 容器裡，光靠 mimetype 分不出來
  'audio/x-m4a',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/vnd.wave',
];

// mimetype 備援：有些上傳工具（例如 curl、部分瀏覽器）對 flac / m4a 這類副檔名
// 會回報成通用的 application/octet-stream，光看 mimetype 會誤判為不支援格式
// → 加一層副檔名檢查當備援，兩者符合其一就放行
const ALLOWED_EXTENSIONS = ['.flac', '.mp3', '.aac', '.m4a', '.wav'];

function isAllowedAudioFile(file) {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) return true;
  const name = (file.originalFilename || '').toLowerCase();
  return ALLOWED_EXTENSIONS.some((extension) => name.endsWith(extension));
}

// 輸出格式：mp3 / aac / alac / wav / flac
// aac、alac 都是輸出成 m4a 容器（用 -f ipod muxer，這是 ffmpeg 產生 iTunes/Apple Music 相容 m4a 的慣用寫法）
const ALLOWED_FORMATS = ['mp3', 'aac', 'alac', 'wav', 'flac'];

// 輸出格式對應的副檔名（aac / alac 共用 m4a 容器）
const EXT_MAP = { mp3: 'mp3', aac: 'm4a', alac: 'm4a', wav: 'wav', flac: 'flac' };

// flac 是唯一 Apple Music 不原生支援的格式，其餘都能直接匯入播放
function isAppleMusicCompatible(format) {
  return format !== 'flac';
}

// 每個輸出檔案給 90 秒逾時保護（音樂檔案通常比影片小，但無損格式檔案仍可能偏大）
const PROCESS_TIMEOUT_MS = 90 * 1000;

function cleanupTemp(filePath) {
  fs.unlink(filePath, (err) => {
    if (err) {
      console.warn('[cleanup]', err.message);
    }
  });
}

// 把 1-100 的 quality 轉成 mp3 / aac 的 bitrate（單位 kbps）
// 概念跟影片專案的 qualityToCrf 一樣：quality 是使用者體感的品質滑桿，實際套用到 ffmpeg 時要換算
// 64k（quality=1）～320k（quality=100），四捨五入到最近的 16k，避免出現奇怪的數字
function qualityToBitrate(quality) {
  const raw = 64 + (quality / 100) * 256;
  const rounded = Math.round(raw / 16) * 16;
  return Math.min(320, Math.max(64, rounded));
}

// 把 1-100 的 quality 轉成 flac 的 compression level（0-8）
// ⚠️ 跟 mp3/aac 不同：flac 是無損格式，compression level 只影響「壓縮花多久、檔案多小」，不影響音質
// quality 越高 → compression level 越低（壓縮少一點、處理快一點，音質本來就不會變）
function qualityToFlacCompression(quality) {
  const level = Math.round(8 - (quality / 100) * 8);
  return Math.min(8, Math.max(0, level));
}

// 讀取原始檔案的取樣率（Hz），讀不到就回傳 null，呼叫端要自行處理
function probeSampleRate(filePath) {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) {
        console.warn('[ffprobe error]', err.message);
        return resolve(null);
      }
      const audioStream = metadata.streams?.find((s) => s.codec_type === 'audio');
      resolve(audioStream?.sample_rate ? Number(audioStream.sample_rate) : null);
    });
  });
}

// ─────────────────────────────────────────────────────────────
// Router
// ─────────────────────────────────────────────────────────────

const router = express.Router();

// 提供 GET /health，回傳服務是否正常（跟圖片/影片專案的規格一致）
router.get('/health', (req, res) => {
  // maxFileSizeMB 一起回傳，前端可以直接顯示目前的上傳限制，
  // 不用在前端另外寫死一份數字、跟後端 .env 的設定脫節
  res.json({
    status: 'ok',
    service: 'music-converter',
    maxFileSizeMB: Math.round(config.maxFileSize / 1024 / 1024),
  });
});

// 使用 multipart/form-data 接收 audio 欄位
// 支援 format（mp3 / aac / alac / wav / flac，預設 aac）
// 支援 quality（1-100，預設 80，只對 mp3/aac/flac 有實際效果）
// 支援 sampleRate（選填，只會「降低」取樣率，概念上對應圖片專案的 maxWidth：不會做無意義的升頻）
router.post('/process', (req, res) => {
  const form = formidable({
    uploadDir: config.uploadDir,
    keepExtensions: true,
    maxFileSize: config.maxFileSize,
  });

  // 雙重保護：form.on('error') 接 formidable 自己發出的錯誤事件，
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
          return res.status(413).json({ error: '音樂檔案太大，請上傳較小的檔案' });
        }
        return res.status(500).json({ error: err.message });
      }
      return;
    }

    // formidable v3 每個欄位是陣列，攤平成單一值
    const body = Object.fromEntries(
      Object.entries(fields).map(([key, values]) => [key, values[0]])
    );
    const file = files.audio?.[0];

    // ── 驗證上傳的檔案 ──
    // 沒有上傳音樂 → 400「請上傳音樂檔案」
    if (!file) {
      return res.status(400).json({ error: '請上傳音樂檔案' });
    }
    // 只接受支援的音樂格式（mimetype 或副檔名符合其一即可，見 isAllowedAudioFile 說明）
    if (!isAllowedAudioFile(file)) {
      cleanupTemp(file.filepath);
      return res.status(400).json({ error: '只支援音樂檔案（FLAC / MP3 / AAC / ALAC / WAV）' });
    }

    const tempPath = file.filepath;
    const originalSize = file.size; // 原始檔案大小，單位 bytes

    // 取出參數並給預設值
    // format 預設 aac：對應使用者最常見的需求「轉成 Apple Music 可播放的格式」
    const format = (body.format || 'aac').toLowerCase();
    const quality = body.quality || '80';
    const sampleRate = body.sampleRate || '';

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

    // ── 驗證 sampleRate（選填，必須是正整數）──
    const sampleRateNum = Number(sampleRate) || 0;
    if (sampleRate && (!Number.isFinite(sampleRateNum) || sampleRateNum <= 0)) {
      cleanupTemp(tempPath);
      return res.status(400).json({ error: 'sampleRate 必須是正整數（例如 44100 或 48000）' });
    }

    // ── 用 ffmpeg 處理音樂 ──
    // 避免直接信任使用者原始檔名 → 用時間戳記 + 隨機字串產生唯一檔名
    const uniqueId = crypto.randomBytes(4).toString('hex');
    const ext = EXT_MAP[format];
    const outputFilename = `${Date.now()}-${uniqueId}.${ext}`;
    const outputPath = path.join(config.outputDir, outputFilename);

    // sampleRate 只做「降頻」：讀取原始取樣率，使用者指定的值 >= 原始值時就不套用
    // （升頻不會提升音質，這裡刻意不做，跟圖片專案 maxWidth 的 withoutEnlargement 是同一個保護概念）
    let effectiveSampleRate = null;
    if (sampleRateNum) {
      const originalSampleRate = await probeSampleRate(tempPath);
      if (!originalSampleRate || sampleRateNum < originalSampleRate) {
        effectiveSampleRate = sampleRateNum;
      }
    }

    const command = ffmpeg(tempPath);
    let qualityNote = '';

    // 很多音樂檔（尤其是 CD rip）會內嵌封面圖，格式上其實是多一條 video/image stream
    // 這個工具只處理音訊，不特別去編碼封面圖，直接用 -vn 排除，
    // 否則 ffmpeg 嘗試把封面圖塞進輸出容器（尤其是 m4a）時容易失敗，導致整首轉檔失敗
    command.noVideo();

    if (effectiveSampleRate) {
      command.audioFrequency(effectiveSampleRate);
    }

    switch (format) {
      case 'mp3': {
        const bitrate = qualityToBitrate(qualityNum);
        command.audioCodec('libmp3lame').audioBitrate(`${bitrate}k`);
        qualityNote = `位元率約 ${bitrate}kbps`;
        break;
      }
      case 'aac': {
        const bitrate = qualityToBitrate(qualityNum);
        // -movflags +faststart：把 moov atom(檔案索引)搬到檔案最前面。
        // FFmpeg 預設寫在檔案最後面，這是 M4A 檔案在部分版本的 Apple Music/
        // iTunes 上「匯入後無法播放、時間長度顯示異常」最常見的原因之一。
        command
          .audioCodec('aac')
          .audioBitrate(`${bitrate}k`)
          .toFormat('ipod') // -f ipod：ffmpeg 產生 m4a 的慣用 muxer，相容 iTunes / Apple Music
          .outputOptions(['-movflags +faststart']);
        qualityNote = `位元率約 ${bitrate}kbps`;
        break;
      }
      case 'alac': {
        command
          .audioCodec('alac')
          .toFormat('ipod') // 無損格式，不套用 bitrate
          .outputOptions(['-movflags +faststart']);
        qualityNote = '無損格式，音質不受 quality 參數影響';
        break;
      }
      case 'wav': {
        command.audioCodec('pcm_s16le'); // CD 規格 16-bit PCM
        qualityNote = '無損格式，音質不受 quality 參數影響';
        break;
      }
      case 'flac': {
        const level = qualityToFlacCompression(qualityNum);
        command.audioCodec('flac').outputOptions([`-compression_level ${level}`]);
        qualityNote = `無損格式，quality 只影響壓縮率（compression level ${level}），不影響音質`;
        break;
      }
    }

    // 逾時保護：避免異常檔案把單一 request 卡住太久
    const timeout = setTimeout(() => {
      command.kill('SIGKILL');
    }, PROCESS_TIMEOUT_MS);

    command
      .on('error', (ffmpegErr) => {
        clearTimeout(timeout);
        // 音樂處理失敗 → 500「音樂轉檔失敗，請稍後再試」
        console.error('[ffmpeg error]', ffmpegErr.message);
        cleanupTemp(tempPath);
        if (!res.headersSent) {
          res.status(500).json({ error: '音樂轉檔失敗，請稍後再試' });
        }
      })
      .on('end', () => {
        clearTimeout(timeout);
        try {
          const outputSize = fs.statSync(outputPath).size;

          // savedPercent 公式：(1 - outputSize / originalSize) * 100
          // 無損轉無損（例如 wav → flac）常常會是負數（檔案變大），如實呈現即可
          const savedPercent = Math.round((1 - outputSize / originalSize) * 1000) / 10;

          if (!res.headersSent) {
            res.status(201).json({
              filename: outputFilename,                     // 處理後檔名
              originalSize,                                 // 原始大小（bytes）
              outputSize,                                   // 處理後大小（bytes）
              savedPercent,                                 // 節省比例
              format,                                        // 輸出格式
              appleMusicCompatible: isAppleMusicCompatible(format), // 是否為 Apple Music 原生相容格式
              qualityNote,                                  // 這次轉檔實際套用的品質參數說明
              sampleRateApplied: effectiveSampleRate || null, // 實際套用的取樣率（null 代表沿用原始取樣率）
              previewUrl: `/downloads/${outputFilename}`,   // 前台試聽用 URL
              downloadUrl: `/downloads/${outputFilename}`,  // 下載連結
            });
          }
        } catch (statErr) {
          console.error('[stat error]', statErr.message);
          if (!res.headersSent) {
            res.status(500).json({ error: '音樂轉檔失敗，請稍後再試' });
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
