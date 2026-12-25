// 音樂 API 的流程：驗證 → 呼叫 service 轉檔 → 決定狀態碼 → 回應。
// 上傳解析由 middlewares/upload.js 負責，ffmpeg 邏輯由 services/audioService.js 負責
const config = require('../config');
const appError = require('../utils/appError');
const { parseQuality, parseOptionalPositiveInteger, isAllowedFile } = require('../utils/validUtils');
const { createOutputFile, buildConvertResult } = require('../utils/outputFile');
const { cleanupTemp } = require('../utils/fileCleanup');
const abortOnClose = require('../utils/abortOnClose');
const audioService = require('../services/audioService');
const videoService = require('../services/videoService');

// GET /audio/health
function getHealth(req, res) {
  res.json({
    status: 'success',
    data: {
      service: 'music-converter',
      max_file_size_mb: config.get('limits.audioMaxMB'),
    },
  });
}

// POST /audio/process
async function postProcess(req, res, next) {
  const file = req.file;
  if (!file) {
    return next(appError(400, '請上傳音樂檔案'));
  }
  const signal = abortOnClose(res);

  // 不管驗證失敗、轉檔失敗或成功，最後都要刪掉 uploads/ 的暫存檔（finally）
  try {
    const { ALLOWED_MIME_TYPES, ALLOWED_EXTENSIONS, ALLOWED_FORMATS } = audioService;
    if (!isAllowedFile(file, ALLOWED_MIME_TYPES, ALLOWED_EXTENSIONS)) {
      return next(appError(400, '只支援音樂檔案（FLAC / MP3 / AAC / ALAC / WAV）'));
    }

    // 預設 aac：使用者最常見的需求是「轉成 Apple Music 可播放的格式」
    const format = (req.body.format || 'aac').toLowerCase();
    if (!ALLOWED_FORMATS.includes(format)) {
      return next(appError(400, `不支援的格式 "${format}"，可用格式：${ALLOWED_FORMATS.join(', ')}`));
    }

    const quality = parseQuality(req.body.quality);
    if (quality === null) {
      return next(appError(400, '品質請輸入 1 到 100'));
    }

    const requestedSampleRate = parseOptionalPositiveInteger(req.body.sampleRate);
    if (requestedSampleRate === null) {
      return next(appError(400, 'sampleRate 必須是正整數（例如 44100 或 48000）'));
    }

    // 用 ffprobe 檢查「實際內容」，不相信副檔名和 mimetype（擋下偽裝成音樂的 HLS 播放清單等）
    const metadata = await audioService.probeAudio(file.filepath);
    if (metadata && metadata.blockedCodec) {
      return next(appError(400, `不支援這個檔案的編碼（${metadata.blockedCodec}），請先用其他軟體轉成常見格式再上傳`));
    }
    if (!audioService.isSupportedAudio(metadata)) {
      return next(appError(400, '無法辨識的音樂內容，請確認檔案沒有損壞'));
    }

    const { outputFilename, outputPath } = createOutputFile(audioService.EXT_MAP[format]);
    let result;
    try {
      const sampleRate = audioService.getEffectiveSampleRate(metadata, requestedSampleRate);
      const { qualityNote } = await audioService.convertAudio({
        inputPath: file.filepath,
        outputPath,
        format,
        quality,
        sampleRate,
        signal,
      });
      result = {
        ...buildConvertResult({
          outputFilename,
          outputPath,
          originalSize: file.size,
          format,
          mediaType: 'audio',
        }),
        apple_music_compatible: audioService.isAppleMusicCompatible(format),
        quality_note: qualityNote, // 這次轉檔實際套用的品質參數說明
        sample_rate_applied: sampleRate, // null 代表沿用原始取樣率
      };
    } catch (err) {
      if (signal.aborted) {
        // 使用者已經離開，ffmpeg 是我們主動停掉的，不需要回應也不算錯誤
        console.warn('[audio] 使用者中斷連線，已停止轉檔');
        return;
      }
      console.error('[ffmpeg error]', err.message);
      return next(appError(500, '音樂轉檔失敗，請稍後再試'));
    }

    res.status(201).json({ status: 'success', data: result });
  } finally {
    cleanupTemp(file.filepath);
  }
}

// POST /audio/from-video
// 影片轉 MP3／M4A 的備援：前端先在瀏覽器處理，做不到時問過使用者才會打這支 API。
// 上傳的是影片，所以格式檢查、大小上限跟 /videos/process 一樣；輸出是音訊，所以放在 /audio 底下
// 把秒數上限寫成使用者看得懂的文字：7200 → 2 小時、600 → 10 分鐘、其他 → N 秒
function formatDurationLimit(seconds) {
  if (seconds % 3600 === 0) {
    return `${seconds / 3600} 小時`;
  }
  if (seconds % 60 === 0) {
    return `${seconds / 60} 分鐘`;
  }
  return `${seconds} 秒`;
}

async function postFromVideo(req, res, next) {
  const file = req.file;
  if (!file) {
    return next(appError(400, '請上傳影片'));
  }
  const signal = abortOnClose(res);

  try {
    if (!isAllowedFile(file, videoService.ALLOWED_MIME_TYPES, videoService.ALLOWED_EXTENSIONS)) {
      return next(appError(400, '只支援影片檔案（MP4 / MOV / WebM / AVI / MKV / WMV）'));
    }

    const format = (req.body.format || 'mp3').toLowerCase();
    const { VIDEO_AUDIO_FORMATS } = audioService;
    if (!VIDEO_AUDIO_FORMATS.includes(format)) {
      return next(appError(400, `不支援的格式 "${format}"，可用格式：${VIDEO_AUDIO_FORMATS.join(', ')}`));
    }

    const quality = parseQuality(req.body.quality);
    if (quality === null) {
      return next(appError(400, '品質請輸入 1 到 100'));
    }

    const metadata = await videoService.probeVideo(file.filepath);
    if (metadata && metadata.blockedCodec) {
      return next(appError(400, `不支援這個檔案的編碼（${metadata.blockedCodec}），請先用其他軟體轉成常見格式再上傳`));
    }
    if (!videoService.isSupportedVideo(metadata)) {
      return next(appError(400, '無法辨識的影片內容，請確認檔案沒有損壞'));
    }
    if (!audioService.hasAudioStream(metadata)) {
      return next(appError(400, '這支影片沒有聲音，無法轉成音訊'));
    }

    // 太長的影片可能在逾時前做不完；轉檔前就用 ffprobe 讀到的長度擋下，不白白佔用 CPU。
    // 讀不到長度（0）時照常轉檔，交給逾時保護
    const maxDurationSec = config.get('limits.videoAudioMaxDurationSec');
    if (videoService.getVideoInfo(metadata).durationSec > maxDurationSec) {
      return next(appError(400, `這支影片太長（上限 ${formatDurationLimit(maxDurationSec)}），請先剪短再上傳`));
    }

    const { outputFilename, outputPath } = createOutputFile(format);
    let result;
    try {
      const { qualityNote, copied } = await audioService.extractAudioFromVideo({
        inputPath: file.filepath,
        outputPath,
        format,
        quality,
        metadata,
        signal,
      });
      result = {
        ...buildConvertResult({
          outputFilename,
          outputPath,
          originalSize: file.size,
          format,
          mediaType: 'audio',
        }),
        quality_note: qualityNote,
        audio_copied: copied, // true 代表直接取出原本的音軌，沒有重新編碼
      };
    } catch (err) {
      if (signal.aborted) {
        console.warn('[audio/from-video] 使用者中斷連線，已停止轉檔');
        return;
      }
      console.error('[ffmpeg error]', err.message);
      return next(appError(500, '影片轉音訊失敗，請稍後再試'));
    }

    res.status(201).json({ status: 'success', data: result });
  } finally {
    cleanupTemp(file.filepath);
  }
}

module.exports = { getHealth, postProcess, postFromVideo };
