// 影片 API 的流程：驗證 → 呼叫 service 轉檔 → 決定狀態碼 → 回應。
// 上傳解析由 middlewares/upload.js 負責，ffmpeg 邏輯由 services/videoService.js 負責
const config = require('../config');
const appError = require('../utils/appError');
const { parseQuality, parseOptionalPositiveInteger, isAllowedFile } = require('../utils/validUtils');
const { createOutputFile, buildConvertResult } = require('../utils/outputFile');
const { cleanupTemp } = require('../utils/fileCleanup');
const abortOnClose = require('../utils/abortOnClose');
const videoService = require('../services/videoService');

// GET /videos/health
// 順便回傳前端需要預先檢查的上限，讓前端顯示的數字永遠跟 .env 同步。
// 前端的檢查只是為了「不要白白上傳」，真正的限制仍在 postProcess 裡由後端判斷
function getHealth(req, res) {
  res.json({
    status: 'success',
    data: {
      service: 'video-converter',
      max_file_size_mb: config.get('limits.videoMaxMB'),
      webm_max_duration_sec: config.get('limits.webmMaxDurationSec'),
    },
  });
}

// POST /videos/process
async function postProcess(req, res, next) {
  const file = req.file;
  if (!file) {
    return next(appError(400, '請上傳影片'));
  }
  const signal = abortOnClose(res);

  // 不管驗證失敗、轉檔失敗或成功，最後都要刪掉 uploads/ 的暫存檔（finally）
  try {
    const { ALLOWED_MIME_TYPES, ALLOWED_EXTENSIONS, ALLOWED_FORMATS } = videoService;
    if (!isAllowedFile(file, ALLOWED_MIME_TYPES, ALLOWED_EXTENSIONS)) {
      return next(appError(400, '只支援影片檔案'));
    }

    const format = (req.body.format || 'mp4').toLowerCase();
    if (!ALLOWED_FORMATS.includes(format)) {
      return next(appError(400, `不支援的格式 "${format}"，可用格式：${ALLOWED_FORMATS.join(', ')}`));
    }

    const quality = parseQuality(req.body.quality);
    if (quality === null) {
      return next(appError(400, '品質請輸入 1 到 100'));
    }

    const maxWidth = parseOptionalPositiveInteger(req.body.maxWidth);
    if (maxWidth === null) {
      return next(appError(400, 'maxWidth 必須是正整數'));
    }

    // 用 ffprobe 檢查「實際內容」，不相信副檔名和 mimetype（擋下偽裝成影片的 HLS 播放清單等）
    const metadata = await videoService.probeVideo(file.filepath);
    if (metadata && metadata.blockedCodec) {
      return next(appError(400, `不支援這個檔案的編碼（${metadata.blockedCodec}），請先用其他軟體轉成常見格式再上傳`));
    }
    if (!videoService.isSupportedVideo(metadata)) {
      return next(appError(400, '無法辨識的影片內容，請確認檔案沒有損壞'));
    }

    // WebM（VP9）編碼很慢，限制影片長度，避免一個人長時間佔住轉檔名額
    const webmMaxDurationSec = config.get('limits.webmMaxDurationSec');
    if (format === 'webm' && videoService.getVideoInfo(metadata).durationSec > webmMaxDurationSec) {
      return next(appError(400, `轉成 WebM 的影片長度請在 ${webmMaxDurationSec} 秒以內，較長的影片建議轉成 MP4`));
    }

    const { outputFilename, outputPath } = createOutputFile(format);
    let result;
    try {
      const { qualityNote } = await videoService.convertVideo({
        inputPath: file.filepath,
        outputPath,
        format,
        quality,
        maxWidth,
        metadata,
        signal,
      });
      result = {
        ...buildConvertResult({
          outputFilename,
          outputPath,
          originalSize: file.size,
          format,
          mediaType: 'video',
        }),
        quality_note: qualityNote, // 這次轉檔實際套用的品質參數說明
      };
    } catch (err) {
      if (signal.aborted) {
        // 使用者已經離開，ffmpeg 是我們主動停掉的，不需要回應也不算錯誤
        console.warn('[video] 使用者中斷連線，已停止轉檔');
        return;
      }
      console.error('[ffmpeg error]', err.message);
      return next(appError(500, '影片處理失敗，請稍後再試'));
    }

    res.status(201).json({ status: 'success', data: result });
  } finally {
    cleanupTemp(file.filepath);
  }
}

module.exports = { getHealth, postProcess };
