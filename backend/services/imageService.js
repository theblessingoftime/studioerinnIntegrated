// 圖片轉檔的商業邏輯：支援哪些格式、怎麼用 sharp 壓縮與縮放。
// service 不碰 req / res，也不決定 HTTP 狀態碼，所以可以單獨測試、也能給別的地方重用
const fs = require('node:fs');
const sharp = require('sharp'); // 圖片壓縮、縮放、轉檔
const heicDecode = require('heic-decode'); // HEIC/HEIF 解碼（sharp 大多數環境無法直接讀 HEIC）

// PRD 十二：支援 JPG、PNG、WebP（另外加碼支援 HEIC/HEIF）
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

// PRD 十二：輸出格式 MVP 固定 WebP，JPEG / PNG 可放加分
const ALLOWED_FORMATS = ['webp', 'jpeg', 'png'];

// 防「圖片炸彈」：檔案很小，解碼後卻是幾億像素，會把記憶體塞爆。
// 5,000 萬像素約等於 8K 照片，一般使用者不會超過
const MAX_INPUT_PIXELS = 50_000_000;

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

// 超過 MAX_INPUT_PIXELS 的錯誤（使用者的圖太大，不是伺服器壞掉）。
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
    if (mainImage.width * mainImage.height > MAX_INPUT_PIXELS) {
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

// 轉檔並寫入 outputPath（由使用者指定品質）
async function convertImage({ inputPath, inputType, outputPath, format, quality, maxWidth }) {
  let pipeline = await openImage(inputPath, inputType);

  // maxWidth 有值才縮放；withoutEnlargement：原圖比 maxWidth 窄時不放大
  if (maxWidth) {
    pipeline = pipeline.resize({ width: maxWidth, withoutEnlargement: true });
  }

  await pipeline.toFormat(format, { quality }).toFile(outputPath);
}

module.exports = {
  ALLOWED_FORMATS,
  isAllowedImageFile,
  detectImageType,
  normalizeFormat,
  isPixelLimitError,
  convertImage,
};
