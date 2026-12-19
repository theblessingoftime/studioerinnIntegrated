// 圖片 API 的流程：驗證 → 呼叫 service 轉檔 → 決定狀態碼 → 回應。
// 上傳解析由 middlewares/upload.js 負責，壓縮邏輯由 services/imageService.js 負責
const config = require('../config');
const appError = require('../utils/appError');
const { parseQuality, parseOptionalPositiveInteger } = require('../utils/validUtils');
const { createOutputFile, buildConvertResult } = require('../utils/outputFile');
const { cleanupTemp } = require('../utils/fileCleanup');
const imageService = require('../services/imageService');

// GET /images/health
// max_file_size_mb 一起回傳，前端直接顯示目前的上傳限制，不用在前端另外寫死一份數字
function getHealth(req, res) {
  res.json({
    status: 'success',
    data: {
      service: 'image-optimizer',
      max_file_size_mb: config.get('limits.imageMaxMB'),
    },
  });
}

// POST /images/process
async function postProcess(req, res, next) {
  const file = req.file;
  if (!file) {
    return next(appError(400, '請上傳圖片'));
  }

  // 不管驗證失敗、轉檔失敗或成功，最後都要刪掉 uploads/ 的暫存檔（finally）
  try {
    if (!imageService.isAllowedImageFile(file)) {
      return next(appError(400, '只支援圖片檔案'));
    }

    // 選填。有填就改成「壓到指定大小」：品質由程式決定，忽略 quality 欄位
    const targetSizeKB = parseOptionalPositiveInteger(req.body.targetSizeKB);
    if (
      targetSizeKB === null ||
      (targetSizeKB && targetSizeKB < imageService.TARGET_SIZE_MIN_KB) ||
      targetSizeKB > imageService.TARGET_SIZE_MAX_KB
    ) {
      return next(appError(400, '目標檔案大小請輸入 20 KB 到 20 MB（20000 KB）之間的整數'));
    }

    let defaultFormat = 'webp';
    if (targetSizeKB) {
      defaultFormat = imageService.TARGET_SIZE_FORMAT;
    }
    const format = imageService.normalizeFormat(req.body.format || defaultFormat);
    if (!imageService.ALLOWED_FORMATS.includes(format)) {
      const allowed = imageService.ALLOWED_FORMATS.join(', ');
      return next(appError(400, `不支援的格式 "${format}"，可用格式：${allowed}`));
    }

    if (targetSizeKB && format !== imageService.TARGET_SIZE_FORMAT) {
      return next(appError(400, '指定目標檔案大小時，輸出格式只支援 JPEG'));
    }

    const quality = parseQuality(req.body.quality);
    if (quality === null) {
      return next(appError(400, '品質請輸入 1 到 100'));
    }

    const maxWidth = parseOptionalPositiveInteger(req.body.maxWidth);
    if (maxWidth === null) {
      return next(appError(400, 'maxWidth 必須是正整數'));
    }

    // 看檔案開頭的特徵碼判斷「實際格式」，不相信 mimetype 和副檔名
    // （擋下偽裝成 PNG 的 SVG、AVIF 等，避免觸發 librsvg / libheif 的漏洞）
    const inputType = imageService.detectImageType(file.filepath);
    if (!inputType) {
      return next(appError(400, '無法辨識的圖片內容，請確認檔案沒有損壞'));
    }

    const { outputFilename, outputPath } = createOutputFile(format);
    let result;
    try {
      let targetInfo = null;
      if (targetSizeKB) {
        targetInfo = await imageService.convertImageToTargetSize({
          inputPath: file.filepath,
          inputType,
          outputPath,
          targetSizeKB,
          maxWidth,
          originalSize: file.size,
        });
      } else {
        await imageService.convertImage({
          inputPath: file.filepath,
          inputType,
          outputPath,
          format,
          quality,
          maxWidth,
        });
      }
      result = buildConvertResult({
        outputFilename,
        outputPath,
        originalSize: file.size,
        format,
        mediaType: 'image',
      });
      // 品質和尺寸是程式決定的，要告訴使用者實際用了多少
      // （例如護照照片不能小於 413×531，使用者要看得到有沒有被縮太小）
      if (targetInfo) {
        result.quality_used = targetInfo.quality;
        result.output_width = targetInfo.width;
        result.output_height = targetInfo.height;
      }
    } catch (err) {
      // 轉檔失敗要轉成使用者看得懂的狀態碼與訊息，所以這裡需要 try/catch
      console.error('[sharp error]', err.message);
      if (imageService.isPixelLimitError(err)) {
        return next(appError(413, '圖片解析度太大，請上傳較小的圖片'));
      }
      if (imageService.isTargetSizeError(err)) {
        return next(appError(400, '這張圖片壓不到指定的大小，請把目標檔案大小調高一點'));
      }
      return next(appError(500, '圖片處理失敗，請稍後再試'));
    }

    res.status(201).json({ status: 'success', data: result });
  } finally {
    cleanupTemp(file.filepath);
  }
}

module.exports = { getHealth, postProcess };
