// 影片 API 的流程：驗證 → 呼叫 service 轉檔 → 決定狀態碼 → 回應。
// 上傳解析由 middlewares/upload.js 負責，ffmpeg 邏輯由 services/videoService.js 負責
const config = require('../config');
const appError = require('../utils/appError');
const {
  parseQuality,
  parseOptionalPositiveInteger,
  parseOptionalSeconds,
  isAllowedFile,
} = require('../utils/validUtils');
const { createOutputFile, buildConvertResult } = require('../utils/outputFile');
const { cleanupTemp } = require('../utils/fileCleanup');
const abortOnClose = require('../utils/abortOnClose');
const videoService = require('../services/videoService');
const {
  TARGET_SIZE_MIN_KB,
  TARGET_SIZE_MAX_KB,
  TARGET_SIZE_FORMAT,
  MIN_TOTAL_KBPS,
} = require('../services/videoTargetPlan');

// 1500 KB → 「1.5 MB」，無條件進位：寧可請使用者多填一點，也不要填了還是做不到
function formatMB(sizeKB) {
  return `${Math.ceil(sizeKB / 100) / 10} MB`;
}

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
      // 壓到指定大小時，影片每秒最少需要的位元率：前端用來先擋下明顯做不到的目標
      target_min_kbps: MIN_TOTAL_KBPS,
      // 轉成 GIF 時最多幾秒、最寬幾 px
      gif_max_duration_sec: videoService.GIF_MAX_DURATION_SEC,
      gif_max_width: videoService.GIF_MAX_WIDTH,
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

    // 選填。有填就改成「壓到指定大小」：品質與解析度由程式決定，忽略 quality 欄位
    const targetSizeKB = parseOptionalPositiveInteger(req.body.targetSizeKB);
    if (
      targetSizeKB === null ||
      (targetSizeKB && targetSizeKB < TARGET_SIZE_MIN_KB) ||
      targetSizeKB > TARGET_SIZE_MAX_KB
    ) {
      return next(appError(400, '目標檔案大小請輸入 0.5 MB 到 200 MB 之間'));
    }
    if (targetSizeKB && format !== TARGET_SIZE_FORMAT) {
      return next(appError(400, '指定目標檔案大小時，輸出格式只支援 MP4'));
    }

    // GIF 只取一小段：startSec 從第幾秒開始（預設 0）、durationSec 取幾秒（預設 5、最多 10）
    let gifStartSec = 0;
    let gifDurationSec = videoService.GIF_DEFAULT_DURATION_SEC;
    if (format === 'gif') {
      gifStartSec = parseOptionalSeconds(req.body.startSec);
      if (gifStartSec === null) {
        return next(appError(400, '開始時間請輸入 0 以上的秒數'));
      }
      if (req.body.durationSec) {
        gifDurationSec = Number(req.body.durationSec);
      }
      const maxGifSec = videoService.GIF_MAX_DURATION_SEC;
      if (!Number.isFinite(gifDurationSec) || gifDurationSec < 1 || gifDurationSec > maxGifSec) {
        return next(appError(400, `GIF 長度請輸入 1 到 ${maxGifSec} 秒`));
      }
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

    // 開始時間超過影片長度就做不出任何畫面；超過結尾的部分直接截掉，不用讓使用者重填
    if (format === 'gif') {
      const videoDurationSec = videoService.getVideoInfo(metadata).durationSec;
      if (videoDurationSec) {
        if (gifStartSec >= videoDurationSec) {
          const shownSec = Math.floor(videoDurationSec * 10) / 10;
          return next(appError(400, `開始時間超過影片長度（這支影片約 ${shownSec} 秒），請改小一點`));
        }
        gifDurationSec = Math.min(gifDurationSec, videoDurationSec - gifStartSec);
      }
    }

    // 先算做不做得到，做不到就直接告訴使用者最少要填多少，不用等轉檔
    if (targetSizeKB) {
      const minTargetKB = videoService.getMinTargetKB(metadata);
      if (minTargetKB === null) {
        return next(appError(400, '讀不到這支影片的長度，沒辦法壓到指定大小，請改用「壓縮品質」'));
      }
      if (targetSizeKB < minTargetKB) {
        return next(appError(400, `這支影片太長，至少要 ${formatMB(minTargetKB)} 才看得清楚，請把目標檔案大小調高，或先把影片剪短`));
      }
    }

    const { outputFilename, outputPath } = createOutputFile(format);
    let result;
    try {
      let converted;
      if (format === 'gif') {
        converted = await videoService.convertVideoToGif({
          inputPath: file.filepath,
          outputPath,
          startSec: gifStartSec,
          durationSec: gifDurationSec,
          maxWidth,
          signal,
        });
      } else if (targetSizeKB) {
        converted = await videoService.convertVideoToTargetSize({
          inputPath: file.filepath,
          outputPath,
          targetSizeKB,
          maxWidth,
          metadata,
          originalSize: file.size,
          signal,
        });
      } else {
        converted = await videoService.convertVideo({
          inputPath: file.filepath,
          outputPath,
          format,
          quality,
          maxWidth,
          metadata,
          signal,
        });
      }
      result = {
        ...buildConvertResult({
          outputFilename,
          outputPath,
          originalSize: file.size,
          format,
          mediaType: 'video',
        }),
        quality_note: converted.qualityNote, // 這次轉檔實際套用的品質參數說明
      };
      // 解析度是程式決定的，要告訴使用者有沒有被縮小
      if (targetSizeKB) {
        result.output_width = converted.width;
        result.output_height = converted.height;
        const source = videoService.getDisplaySize(metadata);
        result.source_width = source.width;
        result.source_height = source.height;
      }
    } catch (err) {
      if (signal.aborted) {
        // 使用者已經離開，ffmpeg 是我們主動停掉的，不需要回應也不算錯誤
        console.warn('[video] 使用者中斷連線，已停止轉檔');
        return;
      }
      console.error('[ffmpeg error]', err.message);
      if (videoService.isTargetSizeError(err)) {
        return next(appError(400, '這支影片壓不到指定的大小，請把目標檔案大小調高一點'));
      }
      return next(appError(500, '影片處理失敗，請稍後再試'));
    }

    res.status(201).json({ status: 'success', data: result });
  } finally {
    cleanupTemp(file.filepath);
  }
}

module.exports = { getHealth, postProcess };
