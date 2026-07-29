//後端核心邏輯（上傳、壓縮、轉檔）
const express = require('express');
const fs = require('node:fs');//刪暫存檔（fs.unlink）和讀取處理後的檔案大小（fs.statSync）
const path = require('path');//組合輸出路徑
const crypto = require('crypto');//產生隨機字串，確保每個輸出檔名都是唯一的
const { formidable, errors: formidableErrors } = require('formidable');//formidable：解析 multipart/form-data 的函式、errors: formidableErrors：formidable 定義的錯誤代碼清單，重新命名成 formidableErrors，後面用來判斷是不是「檔案太大」的錯誤
const sharp = require('sharp');//圖片壓縮、縮放、轉檔套件
const convertHeic = require('heic-convert');//HEIC/HEIF 解碼套件，sharp 本身大多數環境不支援直接讀取 HEIC，所以先用這個轉成 JPEG buffer 再交給 sharp

// ─────────────────────────────────────────────────────────────
// 讀取上傳設定（借鑑 Week 2 的 getUploadConfig() 概念）
// ─────────────────────────────────────────────────────────────

function getProcessConfig() {
  const uploadDir = process.env.UPLOAD_DIR || './uploads';
  const outputDir = process.env.OUTPUT_DIR || './output';
  const mbFileSize = Number(process.env.MAX_IMAGE_SIZE_MB) || 5;
  const maxFileSize = mbFileSize * 1024 * 1024; // PRD 十二：單檔限制 5MB
  return { uploadDir, outputDir, maxFileSize };
}

const config = getProcessConfig();

// PRD 十二：支援格式 JPG、PNG、WebP（另外加碼支援 HEIC/HEIF 上傳，會先轉碼再進 sharp pipeline）
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

// 瀏覽器對 HEIC 檔案的 mimetype 判斷很不穩定：Safari 通常會給 image/heic，
// 但 Chrome、部分作業系統常常直接給 application/octet-stream 或空字串，
// 所以除了 mimetype 之外，也用副檔名輔助判斷是不是 HEIC/HEIF 檔案。
const HEIC_EXTENSION_RE = /\.(heic|heif)$/i;

function isHeicFile(file) {
  const mimetype = (file.mimetype || '').toLowerCase();
  if (mimetype === 'image/heic' || mimetype === 'image/heif') return true;
  return HEIC_EXTENSION_RE.test(file.originalFilename || '');
}

// PRD 十二：輸出格式 MVP 固定 WebP，JPEG / PNG 可放加分
const ALLOWED_FORMATS = ['webp', 'jpeg', 'png'];

// PRD 十二：若有產生暫存檔，請思考是否需要清理
// → 成功或失敗都要清除 uploads/ 的暫存檔，避免越堆越多
// fs.unlink(filePath, callback)：刪除指定路徑的檔案，刪完後執行 callback。
function cleanupTemp(filePath) {
  fs.unlink(filePath, (err) => {
    if (err) {
     console.warn('[cleanup]', err.message); 
    }
  });
}

// ─────────────────────────────────────────────────────────────
// Router
// ─────────────────────────────────────────────────────────────

const router = express.Router();

// PRD FR-01：提供 GET /health，回傳服務是否正常
// PRD 十一：回傳 { status: 'ok', service: 'image-optimizer' }
router.get('/health', (req, res) => {
  // maxFileSizeMB 一起回傳，前端可以直接顯示目前的上傳限制，
  // 不用在前端另外寫死一份數字、跟後端 .env 的設定脫節
  res.json({
    status: 'ok',
    service: 'image-optimizer',
    maxFileSizeMB: Math.round(config.maxFileSize / 1024 / 1024),
  });
});

// PRD FR-02：使用 multipart/form-data 接收 image 欄位
// PRD FR-05：支援 quality 參數，範圍 1-100，預設 80
// PRD FR-06：支援 maxWidth，圖片過寬時等比例縮小（Should）
// PRD FR-07：MVP 固定輸出 WebP
// PRD FR-08：回傳原始大小、處理後大小、節省比例、輸出格式
// PRD FR-09：使用者可以取得處理後圖片檔案（downloadUrl）
router.post('/process', (req, res) => {
  // PRD FR-02：用 formidable 解析 multipart/form-data
  // PRD 十六：建議套件為 multer，但 formidable 功能相同，課程教的是 formidable
  const form = formidable({
    uploadDir: config.uploadDir,
    keepExtensions: true,
    maxFileSize: config.maxFileSize, // PRD FR-04：單檔限制 5MB
  });

  // 借鑑 Week 2 的雙重保護：
  // form.on('error') 接 formidable 自己發出的錯誤事件
  // form.parse callback 的 err 則接解析過程中的錯誤
  // 搭配 res.headersSent 避免重複送出 header（Week 2 學過）
  form.on('error', (err) => {
    console.error('[formidable error event]', err.message);
  });
  /*
  err：解析過程有沒有出錯
  fields：文字欄位（format、quality、maxWidth）
  files：上傳的檔案
  async：因為裡面有 await（sharp 寫檔），所以這個 callback 要加 async
  */
  form.parse(req, async (err, fields, files) => {
    if (err) {
      if (!res.headersSent) {
        const isTooLarge = [
          formidableErrors.biggerThanMaxFileSize,
          formidableErrors.biggerThanTotalMaxFileSize,
        ].includes(err.code);
        if (isTooLarge) {
          // PRD 十三：檔案太大 → 413「圖片太大，請上傳較小的檔案」
          return res.status(413).json({ error: '圖片太大，請上傳較小的檔案' });
        }
        return res.status(500).json({ error: err.message });
      }
      return;
    }

    // formidable v3 每個欄位是陣列，攤平成單一值
    //  例如 body = { format: 'webp', quality: '80' }
    const body = Object.fromEntries(
      Object.entries(fields).map(([key, values]) => [key, values[0]])
    );
    console.log(body);
    const file = files.image?.[0];

    // ── 驗證上傳的檔案 ──
    // PRD 十三：沒有上傳圖片 → 400「請上傳圖片」
    // PRD 十四（邊界情境）：使用者沒上傳檔案 → 回傳 400 與明確錯誤訊息
    if (!file) {
      return res.status(400).json({ error: '請上傳圖片' });
    }
    // PRD FR-03：只接受 JPG / PNG / WebP（另外放行 HEIC/HEIF）
    // PRD 十三：檔案格式不是圖片 → 400「只支援圖片檔案」
    // PRD 十四（邊界情境）：使用者上傳 PDF 或文字檔 → 拒絕處理，提醒只支援圖片
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype) && !isHeicFile(file)) {
      cleanupTemp(file.filepath);
      return res.status(400).json({ error: '只支援圖片檔案' });
    }

    const tempPath = file.filepath;
    const originalSize = file.size; // PRD FR-08：原始檔案大小，單位 bytes

    // 取出參數並給預設值（跟 Week 2 的 process.env.UPLOAD_DIR || '/tmp' 一樣的概念）
    const format = body.format || 'webp';
    const quality = body.quality || '80';
    const maxWidth = body.maxWidth || '';

    // ── 驗證 format（PRD FR-07：MVP 固定輸出 WebP，JPEG / PNG 可加分）──
    // jpg 跟 jpeg 是同一種格式，統一成 jpeg
    let normalizedFormat;
    if (format.toLowerCase() === 'jpg') {
      normalizedFormat = 'jpeg';
    } else {
      normalizedFormat = format.toLowerCase();
    }
    if (!ALLOWED_FORMATS.includes(normalizedFormat)) {
      cleanupTemp(tempPath);
      return res.status(400).json({ error: `不支援的格式 "${normalizedFormat}"，可用格式：${ALLOWED_FORMATS.join(', ')}` });
    }

    // ── 驗證 quality（PRD FR-05：支援 quality 參數，範圍 1-100，預設 80）──
    // PRD 十三：quality 超出範圍 → 400「品質請輸入 1 到 100」
    // PRD 十四（邊界情境）：quality 是文字或超出 1-100 → 回傳 400
    const qualityNum = Number(quality);
    if (!Number.isFinite(qualityNum) || qualityNum < 1 || qualityNum > 100) {
      cleanupTemp(tempPath);
      return res.status(400).json({ error: '品質請輸入 1 到 100' });
    }

    // ── 驗證 maxWidth（PRD FR-06：Should，圖片過寬時等比例縮小）──
    // PRD 十四（邊界情境）：maxWidth 比原圖還大 → 可以不縮放，只做壓縮或轉檔
    const maxWidthNum = Number(maxWidth) || 0;
    if (maxWidth && (!Number.isFinite(maxWidthNum) || maxWidthNum <= 0)) {
      cleanupTemp(tempPath);
      return res.status(400).json({ error: 'maxWidth 必須是正整數' });
    }

    // ── 用 sharp 處理圖片 ──
    // PRD 十二：避免直接信任使用者原始檔名
    // → 用時間戳記 + 隨機字串產生唯一檔名，避免同檔名重複上傳互相覆蓋
    // PRD 十四（邊界情境）：同檔名重複上傳 → 避免覆蓋，產生唯一檔名
    try {
      const uniqueId = crypto.randomBytes(4).toString('hex');
      const outputFilename = `${Date.now()}-${uniqueId}.${normalizedFormat}`;
      const outputPath = path.join(config.outputDir, outputFilename);

      let pipeline;
      if (isHeicFile(file)) {
        // HEIC/HEIF：sharp 大多數環境無法直接讀取，所以先用 heic-convert 解碼成
        // JPEG buffer，再把這個 buffer 交給 sharp 做後續的縮放/壓縮/格式轉換。
        // heic-convert 底層是 libheif-js（WebAssembly），沒有原生二進位檔的
        // 平台相容性問題，跨作業系統/CPU 架構都是同一份檔案。
        const heicBuffer = fs.readFileSync(tempPath);
        const jpegBuffer = await convertHeic({ buffer: heicBuffer, format: 'JPEG', quality: 1 });
        pipeline = sharp(jpegBuffer);
      } else {
        pipeline = sharp(tempPath);
      }
      // PRD FR-06：maxWidth 有值才縮放；withoutEnlargement 確保原圖較小時不會被放大
      // PRD 十四（邊界情境）：maxWidth 比原圖還大 → withoutEnlargement: true 保護
      if (maxWidthNum) {
        pipeline = pipeline.resize({ width: maxWidthNum, withoutEnlargement: true });
      }
      /*
      .toFormat(格式, { quality })：設定輸出格式和品質
      .toFile(路徑)：把處理後的圖片寫入硬碟，這是非同步操作所以要 await，await 確保檔案寫完了才繼續執行下一行
      */
      await pipeline.toFormat(normalizedFormat, { quality: qualityNum }).toFile(outputPath);

      // fs.statSync(outputPath).size：讀取處理後的檔案大小，statSync 是同步版本，因為檔案已經寫完了，同步讀取沒有問題。
      const outputSize = fs.statSync(outputPath).size;

      // PRD FR-08：savedPercent 公式 = (1 - outputSize / originalSize) * 100
      // PRD 十四（邊界情境）：
      //   - 圖片已經很小 → 仍回傳結果，節省比例可能很低
      //   - 轉檔後反而變大 → 如實呈現（savedPercent 可能是負數）
      const savedPercent = Math.round((1 - outputSize / originalSize) * 1000) / 10;

      // PRD 十一：JSON 回應至少包含以下七個欄位
      if (!res.headersSent) {
        res.status(201).json({
          filename: outputFilename,   // 處理後檔名
          originalSize,               // 原始大小（bytes）
          outputSize,                 // 處理後大小（bytes）
          savedPercent,               // 節省比例
          format: normalizedFormat,        // 輸出格式
          previewUrl: `/downloads/${outputFilename}`,  // 前台預覽用 URL
          downloadUrl: `/downloads/${outputFilename}`, // 下載連結
        });
      }
    } catch (sharpErr) {
      // PRD 十三：圖片處理失敗 → 500「圖片處理失敗，請稍後再試」
      // PRD 十五：避免把錯誤吞掉 → 一定要回傳可理解的錯誤
      console.error('[sharp error]', sharpErr.message);
      if (!res.headersSent) {
        res.status(500).json({ error: '圖片處理失敗，請稍後再試' });
      }
    } finally {
      // PRD 十二：暫存檔清理 → 不管成功或失敗都要清除 uploads/ 的暫存檔
      cleanupTemp(tempPath);
    }
  });
});

module.exports = router;
