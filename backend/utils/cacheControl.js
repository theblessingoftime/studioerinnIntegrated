// 瀏覽器快取（Cache-Control）的規則集中在這裡，app.js 和 zipService.js 共用。
//
// 為什麼要分三種：
// - /assets/ 底下是 vite build 產生的檔案，檔名帶 hash（例如 index-DYwyYZsC.js），
//   內容一改檔名就變，所以舊檔名的內容永遠不會變，可以讓瀏覽器存一年、期間不用再問伺服器
// - index.html、favicon 這類檔名固定的檔案：每次都要問伺服器有沒有更新（有 ETag，沒變只回 304，不重傳內容）。
//   index.html 記錄的是「最新的 JS 檔名」，被快取住的話，使用者會一直拿到舊版網站
// - 轉檔結果、ZIP：使用者自己的檔案，不能留在瀏覽器或任何中間伺服器的快取裡
const path = require('path');

const CACHE_IMMUTABLE = 'public, max-age=31536000, immutable';
const CACHE_REVALIDATE = 'no-cache';
const CACHE_PRIVATE_NO_STORE = 'private, no-store';

// 給 express.static(publicDir, { setHeaders }) 用。
// express.static 只有在我們沒設定 Cache-Control 時才會加上預設的 public, max-age=0，
// 所以在這裡設定就會覆蓋預設值
function createPublicCacheHeaders(publicDir) {
  return function setPublicCacheHeaders(res, filePath) {
    // 用「相對於 public/ 的第一層資料夾」判斷，不用 includes('assets')，
    // 避免 public/ 本身所在的路徑剛好有叫 assets 的資料夾時誤判
    const firstSegment = path.relative(publicDir, filePath).split(path.sep)[0];
    if (firstSegment === 'assets') {
      res.setHeader('Cache-Control', CACHE_IMMUTABLE);
      return;
    }
    res.setHeader('Cache-Control', CACHE_REVALIDATE);
  };
}

function setNoStore(res) {
  res.setHeader('Cache-Control', CACHE_PRIVATE_NO_STORE);
}

module.exports = {
  CACHE_IMMUTABLE,
  CACHE_REVALIDATE,
  CACHE_PRIVATE_NO_STORE,
  createPublicCacheHeaders,
  setNoStore,
};
