// 圖片轉檔的商業邏輯：支援哪些格式、怎麼用 sharp 壓縮與縮放。
// service 不碰 req / res，也不決定 HTTP 狀態碼，所以可以單獨測試、也能給別的地方重用
const fs = require('node:fs');
const sharp = require('sharp'); // 圖片壓縮、縮放、轉檔
const heicDecode = require('heic-decode'); // HEIC/HEIF 解碼（sharp 大多數環境無法直接讀 HEIC）
const createSerialQueue = require('../utils/serialQueue');

// PRD 十二：支援 JPG、PNG、WebP（另外加碼支援 HEIC/HEIF）
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

// PRD 十二：輸出格式 MVP 固定 WebP，JPEG / PNG 可放加分
const ALLOWED_FORMATS = ['webp', 'jpeg', 'png'];

// 防「圖片炸彈」：檔案很小，解碼後卻是幾億像素，會把記憶體塞爆。
// 5,000 萬像素約等於 8K 照片，一般使用者不會超過
const MAX_INPUT_PIXELS = 50_000_000;

// HEIC 的上限另外訂得比較低：解碼器（WebAssembly）很吃記憶體，
// 實測一張 4,800 萬像素的 HEIC 要約 1GB，容器上限只有 1,280MB。
// iPhone 預設拍的是 1,200 萬或 2,400 萬像素，不受影響
const MAX_HEIC_PIXELS = 30_000_000;

// 超過這個像素數的圖片，以及所有 HEIC，一次只處理一張
const LARGE_IMAGE_PIXELS = 25_000_000;
const runLargeImage = createSerialQueue();

// ---------- 壓到指定大小（目標檔案大小）----------
// 使用者可以指定的範圍（KB）。1 KB 用 1000 bytes 算，不用 1024：
// 有的網站用 1MB = 1,000,000 bytes 判斷，有的用 1,048,576。用比較小的算，兩種網站都不會超過
const BYTES_PER_KB = 1000;
const TARGET_SIZE_MIN_KB = 20;
const TARGET_SIZE_MAX_KB = 20_000;
// 只支援 JPEG：PNG 是無損格式，調品質也壓不到指定大小；
// WebP 編碼太慢，4,800 萬像素試 6 次要 94 秒（JPEG 約 3 秒），會占住主機
const TARGET_SIZE_FORMAT = 'jpeg';
// 長邊先縮到這個範圍內。吃記憶體的是像素不是 MB：
// 兩個人同時處理 4,800 萬像素時，不縮約用 1,250MB（容器上限 1,280MB），縮到 5000 約 730MB
const TARGET_MAX_EDGE = 5000;
// 品質的搜尋範圍。超過 90 檔案變大很多、肉眼幾乎看不出差別；低於 50 會出現明顯的方塊，
// 所以品質 50 還是太大時，改成縮小尺寸
const TARGET_QUALITY_MIN = 50;
const TARGET_QUALITY_MAX = 90;
// 最多縮小幾次、長邊最小縮到多少。再小就看不清楚了，直接請使用者調高目標
const TARGET_MAX_SHRINKS = 6;
const TARGET_MIN_EDGE = 200;

// ⚠️ sharp 是看「檔案內容」判斷格式的，就算 mimetype 寫 image/png，
// 內容是 SVG 或 AVIF 時，sharp 一樣會用 librsvg / libheif 去解析（這兩個函式庫都出過漏洞）。
// 所以在整個程式層級先停用所有圖片解析器，只開放 JPEG、PNG、WebP 三種。
// 即使下面的 detectImageType 被繞過，sharp 也沒辦法解析其他格式（第二道防線）。
// HEIC 不經過這裡：由 heic-decode 解碼成原始像素後才交給 sharp
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({
  operation: [
    'VipsForeignLoadJpegFile',
    'VipsForeignLoadJpegBuffer',
    'VipsForeignLoadPngFile', // libvips 依編譯方式可能用 libpng 或 spng，兩種都開放
    'VipsForeignLoadPngBuffer',
    'VipsForeignLoadSpngFile',
    'VipsForeignLoadSpngBuffer',
    'VipsForeignLoadWebpFile',
    'VipsForeignLoadWebpBuffer',
  ],
});

// 關掉 sharp 的快取：每張圖只會處理一次，留著快取沒有好處，只會多占約 50～100MB 記憶體
sharp.cache(false);

// HEIC 容器（ISO-BMFF）在 ftyp box 裡宣告的品牌。
// avif 也是同一種容器，但不在清單內：我們只接受 HEIC，不接受 AVIF
const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'];

// 瀏覽器對 HEIC 的 mimetype 判斷很不穩定：Safari 給 image/heic，
// Chrome、部分作業系統常常給 application/octet-stream 或空字串，所以用副檔名輔助判斷
const HEIC_EXTENSION_RE = /\.(heic|heif)$/i;

function isHeicFile(file) {
  const mimetype = (file.mimetype || '').toLowerCase();
  if (mimetype === 'image/heic' || mimetype === 'image/heif') {
    return true;
  }
  return HEIC_EXTENSION_RE.test(file.originalFilename || '');
}

// 第一道粗篩：mimetype 或副檔名看起來像圖片（兩者都能偽造，所以還要再看 detectImageType）
function isAllowedImageFile(file) {
  return ALLOWED_MIME_TYPES.includes(file.mimetype) || isHeicFile(file);
}

// 讀檔案開頭的「特徵碼（magic bytes）」判斷實際格式，不相信副檔名和 mimetype。
// 回傳 'jpeg' / 'png' / 'webp' / 'heic'，都不是時回傳 null
function detectImageType(filePath) {
  const header = Buffer.alloc(12);
  const fd = fs.openSync(filePath, 'r');
  let bytesRead;
  try {
    bytesRead = fs.readSync(fd, header, 0, 12, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (bytesRead < 12) {
    return null;
  }

  // JPEG：FF D8 FF
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'jpeg';
  }
  // PNG：89 50 4E 47 0D 0A 1A 0A
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (header.subarray(0, 8).equals(pngSignature)) {
    return 'png';
  }
  // WebP：開頭 "RIFF"，第 8～11 byte 是 "WEBP"
  if (header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') {
    return 'webp';
  }
  // HEIC：第 4～7 byte 是 "ftyp"，第 8～11 byte 是品牌
  if (header.toString('ascii', 4, 8) === 'ftyp' && HEIC_BRANDS.includes(header.toString('ascii', 8, 12))) {
    return 'heic';
  }
  return null;
}

// jpg 跟 jpeg 是同一種格式，統一成 jpeg
function normalizeFormat(format) {
  const lower = format.toLowerCase();
  if (lower === 'jpg') {
    return 'jpeg';
  }
  return lower;
}

// 超過像素上限的錯誤（使用者的圖太大，不是伺服器壞掉）。
// sharp 丟出的訊息含 "pixel limit"；HEIC 由 decodeHeic 自己丟，帶 code: 'PIXEL_LIMIT'
function isPixelLimitError(err) {
  if (!err) {
    return false;
  }
  if (err.code === 'PIXEL_LIMIT') {
    return true;
  }
  return Boolean(err.message && err.message.includes('pixel limit'));
}

// 解碼 HEIC，回傳可以交給 sharp 的原始像素（RGBA）。
// 為什麼不直接解碼：HEIC 解碼會先配置「寬 × 高 × 4 bytes」的記憶體，
// 一張 13KB 的 8000×7000 純色 HEIC 就要 224MB，sharp 的 limitInputPixels 根本來不及擋。
// 所以先用 decode.all 只讀檔頭拿到寬高（還沒真的解碼），超過上限就直接拒絕
async function decodeHeic(filePath) {
  const buffer = fs.readFileSync(filePath);
  const images = await heicDecode.all({ buffer });
  try {
    const mainImage = images[0];
    if (mainImage.width * mainImage.height > MAX_HEIC_PIXELS) {
      const err = new Error('HEIC input image exceeds pixel limit');
      err.code = 'PIXEL_LIMIT';
      throw err;
    }
    const { width, height, data } = await mainImage.decode();
    return { width, height, data: Buffer.from(data.buffer, data.byteOffset, data.byteLength) };
  } finally {
    // decode.all 不會自動釋放 WebAssembly 的記憶體，一定要手動 dispose
    images.dispose();
  }
}

// 開啟圖片，回傳「已經轉正」的 sharp pipeline。
// inputType 是 detectImageType 從檔案內容判斷出的格式（不是 mimetype），決定要走哪一條解碼路線。
//
// 為什麼要 autoOrient：手機直拍的照片，常常存成橫的像素，再附一個「請轉 90 度顯示」的 EXIF 標記。
// sharp 預設不看這個標記，輸出時又會把標記清掉，照片就變成躺著的。
// HEIC 不需要：heic-decode（libheif）解碼時就已經轉正了
async function openImage(inputPath, inputType) {
  if (inputType === 'heic') {
    // 直接把解碼後的原始像素交給 sharp，
    // 不再先轉成一張 JPEG（舊寫法多一次有損壓縮，畫質會變差）
    const { width, height, data } = await decodeHeic(inputPath);
    return sharp(data, {
      raw: { width, height, channels: 4 },
      limitInputPixels: MAX_INPUT_PIXELS,
    });
  }
  return sharp(inputPath, { limitInputPixels: MAX_INPUT_PIXELS }).autoOrient();
}

async function isLargeImage(inputPath, inputType) {
  if (inputType === 'heic') {
    return true;
  }
  // metadata 只讀檔頭，不會解碼整張圖
  const { width, height } = await sharp(inputPath, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  return width * height > LARGE_IMAGE_PIXELS;
}

// 大圖排隊處理，一般圖片直接處理
async function runImageTask(options, task) {
  if (await isLargeImage(options.inputPath, options.inputType)) {
    return runLargeImage(() => task(options));
  }
  return task(options);
}

// 轉檔並寫入 outputPath（由使用者指定品質）
function convertImage(options) {
  return runImageTask(options, convertWithQuality);
}

// 壓到 targetSizeKB 以下，寫入 outputPath，回傳實際用的品質與尺寸
function convertImageToTargetSize(options) {
  return runImageTask(options, convertWithTargetSize);
}

// PNG 的「高畫質」要無損（v6.9.0）：sharp 只要收到 quality 就會自動減色（palette），
// 沒有無損選項；前端畫面寫「高畫質（無損）」，上傳處理時也要做到。
// 90 是前端「高畫質」送出的值（frontend/client/src/lib/qualityLevels.ts）；其他等級照舊交給 sharp 減色
const PNG_LOSSLESS_MIN_QUALITY = 90;

function getOutputOptions(format, quality) {
  if (format === 'png' && quality >= PNG_LOSSLESS_MIN_QUALITY) {
    return { palette: false };
  }
  return { quality };
}

async function convertWithQuality({ inputPath, inputType, outputPath, format, quality, maxWidth }) {
  let pipeline = await openImage(inputPath, inputType);

  // maxWidth 有值才縮放；withoutEnlargement：原圖比 maxWidth 窄時不放大
  if (maxWidth) {
    pipeline = pipeline.resize({ width: maxWidth, withoutEnlargement: true });
  }

  await pipeline.toFormat(format, getOutputOptions(format, quality)).toFile(outputPath);
}

function encodeJpeg(image, quality) {
  return sharp(image.data, {
    raw: { width: image.width, height: image.height, channels: image.channels },
  })
    .jpeg({ quality })
    .toBuffer();
}

// 用二分搜尋找出「不超過 limitBytes 的最高品質」。
// 品質越高檔案越大，所以每試一次就能排除一半的範圍，41 種品質最多試 6 次。
// 找不到時 best 是 null，smallest 是最低品質的檔案大小（用來推算要縮多小）
async function findBestQuality(image, limitBytes) {
  let low = TARGET_QUALITY_MIN;
  let high = TARGET_QUALITY_MAX;
  let best = null;
  let smallest = 0;
  while (low <= high) {
    const quality = Math.floor((low + high) / 2);
    const buffer = await encodeJpeg(image, quality);
    if (buffer.length <= limitBytes) {
      best = { buffer, quality };
      low = quality + 1;
    } else {
      smallest = buffer.length;
      high = quality - 1;
    }
  }
  return { best, smallest };
}

async function toRawImage(pipeline) {
  const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

// 流程：轉正 → 縮到長邊 5000 以內 → 二分搜尋品質 → 最低品質仍太大就縮小尺寸，重新搜尋。
// 只解碼一次，之後都用記憶體裡的像素重複編碼，不用每次重讀原檔
async function convertWithTargetSize({ inputPath, inputType, outputPath, targetSizeKB, maxWidth, originalSize }) {
  const targetBytes = targetSizeKB * BYTES_PER_KB;
  let widthLimit = TARGET_MAX_EDGE;
  if (maxWidth && maxWidth < TARGET_MAX_EDGE) {
    widthLimit = maxWidth;
  }

  const pipeline = await openImage(inputPath, inputType);
  let image = await toRawImage(
    pipeline
      .resize({ width: widthLimit, height: TARGET_MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      // JPEG 沒有透明：透明的地方補白色，不補的話會變成黑色
      .flatten({ background: '#ffffff' })
  );

  let result = null;
  // 原圖已經是 JPEG 而且比目標小：先試著不要超過原本的大小，免得越「壓」越大
  if (inputType === 'jpeg' && originalSize < targetBytes) {
    result = (await findBestQuality(image, originalSize)).best;
  }

  let shrinks = 0;
  while (!result) {
    const { best, smallest } = await findBestQuality(image, targetBytes);
    if (best) {
      result = best;
      break;
    }

    // 檔案大小大約跟「面積」成正比，所以邊長要乘上「大小比例的平方根」；再乘 0.95 留一點餘裕
    const ratio = Math.sqrt(targetBytes / smallest) * 0.95;
    const width = Math.round(image.width * ratio);
    const height = Math.round(image.height * ratio);
    if (shrinks >= TARGET_MAX_SHRINKS || Math.max(width, height) < TARGET_MIN_EDGE) {
      const err = new Error('cannot reach target size');
      err.code = 'TARGET_SIZE_UNREACHABLE';
      throw err;
    }
    image = await toRawImage(
      sharp(image.data, {
        raw: { width: image.width, height: image.height, channels: image.channels },
      }).resize({ width, height, fit: 'fill' })
    );
    shrinks += 1;
  }

  await fs.promises.writeFile(outputPath, result.buffer);
  return { quality: result.quality, width: image.width, height: image.height };
}

function isTargetSizeError(err) {
  return Boolean(err) && err.code === 'TARGET_SIZE_UNREACHABLE';
}

module.exports = {
  ALLOWED_FORMATS,
  TARGET_SIZE_FORMAT,
  TARGET_SIZE_MIN_KB,
  TARGET_SIZE_MAX_KB,
  isAllowedImageFile,
  detectImageType,
  normalizeFormat,
  isPixelLimitError,
  isTargetSizeError,
  convertImage,
  convertImageToTargetSize,
};
