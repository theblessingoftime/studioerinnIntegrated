// 轉檔結果的「檔名」與「共用回應欄位」。
// 為什麼抽出來：三種轉檔產生檔名、計算 savedPercent、組 downloadUrl 的寫法完全一樣
const fs = require('node:fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

// 不信任使用者的原始檔名（可能含 ../ 或與別人的檔名重複），
// 一律用「時間戳記 + 隨機字串」產生唯一檔名，避免互相覆蓋。
// ⚠️ 下載網址沒有登入保護，「知道檔名」就能下載，所以檔名同時也是下載權限。
// 用 16 bytes（128 位元）亂數，跟 UUID 同等級，猜中別人檔名的機率可以忽略
function createOutputFile(extension) {
  const uniqueId = crypto.randomBytes(16).toString('hex');
  const outputFilename = `${Date.now()}-${uniqueId}.${extension}`;
  const outputPath = path.join(config.get('storage.outputDir'), outputFilename);
  return { outputFilename, outputPath };
}

// 檢查一個字串是不是 createOutputFile 產生的檔名（數字時間戳記-32 位小寫 hex.副檔名）。
// 用在「全部下載」：使用者送來的檔名只要通過這個格式，就不可能含有 /、\ 或 ..，
// 也就無法用 ../../package.json 這種路徑讀到 output/ 以外的檔案（路徑穿越，OWASP A01）
const OUTPUT_FILENAME_RE = /^\d+-[0-9a-f]{32}\.[a-z0-9]+$/;

function isOutputFilename(value) {
  return typeof value === 'string' && OUTPUT_FILENAME_RE.test(value);
}

// savedPercent = (1 - 處理後大小 / 原始大小) × 100，取到小數第一位。
// 轉檔後變大時如實呈現（可能是負數）
function calcSavedPercent(originalSize, outputSize) {
  return Math.round((1 - outputSize / originalSize) * 1000) / 10;
}

// 三種轉檔都有的 7 個欄位（PRD 十一），放在成功回應的 data 裡，欄位一律 snake_case。
// mediaType 決定預覽網址的欄位名稱：image → image_url、audio → audio_url、video → video_url。
// ⚠️ 網址刻意用相對路徑（/downloads/...）：前後端同網域，瀏覽器會自動補上網域。
// 不用 req 的 Host 標頭組完整網址，因為 Host 可以被偽造（Host header injection）
function buildConvertResult({ outputFilename, outputPath, originalSize, format, mediaType }) {
  const outputSize = fs.statSync(outputPath).size;
  const fileUrl = `/downloads/${outputFilename}`;
  return {
    filename: outputFilename, // 處理後檔名
    original_size: originalSize, // 原始大小（bytes）
    output_size: outputSize, // 處理後大小（bytes）
    saved_percent: calcSavedPercent(originalSize, outputSize),
    format, // 輸出格式
    [`${mediaType}_url`]: fileUrl, // 前台預覽用 URL
    download_url: fileUrl, // 下載連結
  };
}

module.exports = { createOutputFile, buildConvertResult, isOutputFilename };
