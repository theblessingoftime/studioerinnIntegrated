// 組裝 middleware 與路由 —— 單一伺服器版本
// Express 同時做兩件事：
//   1. 用 express.static() 把前端 build 完的靜態檔案（public/，由 vite build 產生後複製過來）serve 出去
//   2. 處理 /images、/audio、/videos 的轉檔 API
// 前端跟 API 是「同一個 origin」，所以完全不需要 CORS、不需要另外跑一個 port，
// 只需要一個 `node bin/www.js` 就能把整個網站（含轉檔功能）跑起來。
const express = require('express');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');

const config = require('./config');
const appError = require('./utils/appError');
const imagesRouter = require('./routes/images');
const audioRouter = require('./routes/audio');
const videosRouter = require('./routes/videos');
const downloadsRouter = require('./routes/downloads');
const convertLimiter = require('./middlewares/convertLimiter');
const concurrencyLimit = require('./middlewares/concurrencyLimit');
const errorHandler = require('./middlewares/errorHandler');
const { CACHE_REVALIDATE, createPublicCacheHeaders, setNoStore } = require('./utils/cacheControl');
const { findPage, renderIndexHtml, seoDataPath } = require('./utils/seoHtml');
const { PRERENDERED_DIR, chooseHtmlFile } = require('./utils/prerendered');

const app = express();
const PUBLIC_DIR = config.get('storage.publicDir');

// 要不要相信 X-Forwarded-For 裡的使用者 IP（rate limit 依 IP 計算次數）。
// 本機：0（不信任，否則可以偽造標頭繞過限流）；EC2 前面有 Nginx：1（見 config 的 TRUST_PROXY 說明）
app.set('trust proxy', config.get('web.trustProxy'));

// 全域 middleware（要在所有路由之前）
// helmet：加上常見的安全性 HTTP 標頭。
// CSP（內容安全政策）告訴瀏覽器「這個網站只能從哪些來源載入程式、樣式、圖片」。
// 萬一出現 XSS 漏洞，攻擊者塞進來的外部程式也會被瀏覽器拒絕執行，是最後一道防線
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // Google Analytics 4（前端 lib/analytics.ts）：放行的網域照 Google 官方的 CSP 說明。
        // scriptSrc 只多放行 gtag.js 的來源，仍然不開 'unsafe-inline'（初始化程式寫在自己的 JS 檔裡）。
        // 用 *. 萬用字元：GA4 會依使用者所在地區改用不同的子網域送資料（例如歐盟用 region1.google-analytics.com）
        // 'wasm-unsafe-eval'（v6.9.0）：圖片頁在瀏覽器解碼 HEIC 用的 libheif-js 是 WebAssembly，
        // 有 CSP 的網站要明確允許才能編譯 WebAssembly。它只開放 WebAssembly，不會開放 JavaScript 的 eval()
        // （那是 'unsafe-eval'，沒有開）；WebAssembly 檔案本身仍受 'self' 限制，只能載入自己網站的檔案。
        // tests/media.test.js 鎖住這一行，並檢查 'unsafe-eval'、'unsafe-inline' 不能出現在 script-src
        scriptSrc: ["'self'", "'wasm-unsafe-eval'", 'https://*.googletagmanager.com'],
        // Google Fonts：CSS 從 fonts.googleapis.com 載入，字型檔從 fonts.gstatic.com 載入。
        // 'unsafe-inline' 只開給「樣式」：前端套件（通知元件等）執行時會動態插入 <style>，
        // 不開的話每頁都會被擋。樣式不能執行程式，風險遠低於腳本；
        // 防 XSS 的關鍵是上面的 scriptSrc，維持只允許自己網站的 JS
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        // blob:：圖片頁在上傳前，用 URL.createObjectURL 顯示使用者選的圖片預覽
        // Google Analytics 的網域：GA4 有時用「圖片請求」送統計資料
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.google-analytics.com', 'https://*.googletagmanager.com'],
        // blob:：影片頁選 WebM 時，上傳前用 URL.createObjectURL 讀取影片長度（lib/mediaApi.ts 的 readVideoDuration）。
        // blob 網址只能由這個頁面自己的 JS、從使用者選的本機檔案產生，跟 imgSrc 的 blob: 是同樣的用途
        mediaSrc: ["'self'", 'blob:'],
        // Google Analytics 的網域：GA4 主要用 fetch／sendBeacon 送統計資料
        connectSrc: [
          "'self'",
          'https://*.google-analytics.com',
          'https://*.analytics.google.com',
          'https://*.googletagmanager.com',
        ],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        // 會把頁面上的 http 請求自動改成 https。現在還沒設定 HTTPS（本機、剛上 EC2 時都是 http），
        // 開了反而會讓網站載不到自己的 JS / CSS，等 Nginx 設好 HTTPS（Certbot）再打開
        upgradeInsecureRequests: null,
      },
    },
  })
);
app.use(express.json());

// ── 轉檔 API 的防濫用限制（只套用在轉檔的 POST，/health 與前端頁面不受影響）──
// 1. 每個 IP 每小時最多轉檔 CONVERT_LIMIT_PER_HOUR 次（middlewares/convertLimiter.js）
// 2. 全站同時最多 MAX_CONCURRENT_JOBS 個轉檔。
//    所有轉檔共用同一個名額，因為它們搶的是同一顆 CPU
const heavyJobLimit = concurrencyLimit(config.get('limits.concurrentJobs'));

// 放在 app.use('/images', ...) 之前；通過檢查後 next() 會繼續交給下面的 router 處理
app.post(
  // /audio/from-video 是影片轉音訊的備援（瀏覽器做不到時才會用），一樣算一次轉檔
  ['/images/process', '/audio/process', '/audio/from-video', '/videos/process'],
  convertLimiter,
  heavyJobLimit
);

// 送出前端頁面的 HTML（SPA fallback 與 /prerendered/ 共用）。
// forceNotFound 為 true：不管網址是什麼，一律送「找不到頁面」（404 + noindex）
function createPageHandler(forceNotFound) {
  return function sendPage(req, res, next) {
    // 只有瀏覽器「開頁面」才回 HTML；POST 等其他方法交給最後的 404
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }

    const indexPath = path.join(PUBLIC_DIR, 'index.html');
    if (!fs.existsSync(indexPath)) {
      // 還沒 build 過前端，public/ 是空的 —— 給一個清楚的提示，而不是莫名其妙的 404
      return res
        .status(503)
        .send('前端尚未 build。請先執行 npm run build（或直接 npm start，會自動 build）。');
    }
    // 跟 express.static 送出的檔案一樣，每次都要確認有沒有新版
    res.setHeader('Cache-Control', CACHE_REVALIDATE);

    // SEO：依網址把這一頁的標題、描述、分享卡片填進 HTML（utils/seoHtml.js）。
    // 沒有 seo-pages.json（例如舊版的 build）時，照舊直接送出 index.html
    const seoPath = seoDataPath(PUBLIC_DIR);
    if (!fs.existsSync(seoPath)) {
      if (forceNotFound) {
        res.status(404);
      }
      return res.sendFile(indexPath);
    }
    const seoData = JSON.parse(fs.readFileSync(seoPath, 'utf8'));
    let page = null;
    if (!forceNotFound) {
      page = findPage(seoData, req.path);
    }
    // SSG：有預先產生的 HTML 就送那份（內容已經在 HTML 裡），沒有就退回 index.html（utils/prerendered.js）
    const htmlPath = chooseHtmlFile(PUBLIC_DIR, page);
    const html = renderIndexHtml(fs.readFileSync(htmlPath, 'utf8'), seoData, page);
    // 不在清單裡的網址回 404：畫面一樣交給前端顯示「找不到頁面」，
    // 但狀態碼要是 404，搜尋引擎才不會把不存在的網址當成正常頁面收錄（soft 404）
    if (!page) {
      res.status(404);
    }
    res.type('html').send(html);
  };
}

// 預先產生的頁面（SSG，aws-v6.14.0）只給下面的 SPA fallback 讀，不直接對外：
// 不然 /prerendered/about.html 跟 /about 會是兩個內容一樣的網址，搜尋引擎可能重複收錄。
// aws-v6.14.1：改送「找不到頁面」的網頁（原本回 API 的 JSON 錯誤，用瀏覽器打開看起來像壞掉）
app.use(`/${PRERENDERED_DIR}`, createPageHandler(true));

// 靜態資源：前端 build 完的 JS、CSS、圖片等
// 快取規則：/assets/ 存一年，其他（favicon）每次都要確認（見 utils/cacheControl.js）
// index: false：打開 / 時不要直接送 index.html（裡面的 root 是空的），
// 交給下面的 SPA fallback 送預先產生的首頁，跟其他頁面走同一條路
app.use(express.static(PUBLIC_DIR, { index: false, setHeaders: createPublicCacheHeaders(PUBLIC_DIR) }));

// 處理完的檔案可透過 /downloads 路徑取得（圖片/音樂/影片共用同一個輸出目錄）。
// 找不到檔案（例如超過 1 小時被自動清掉）時回 404，
// 不能讓它掉到下面的 SPA fallback，否則會回傳首頁 HTML + 200，前端預覽會默默壞掉。
// downloadsRouter（全部下載：POST /downloads/zip、GET /downloads/zip/:token）放在 static 前面；
// 轉檔產生的檔名一定是「數字-亂數.副檔名」，不會叫 zip，兩者不會搶到同一個路徑
app.use(
  '/downloads',
  downloadsRouter,
  // 轉檔結果是使用者自己的檔案：不讓瀏覽器或中間的伺服器存起來
  express.static(config.get('storage.outputDir'), { setHeaders: setNoStore }),
  (req, res, next) => {
    next(appError(404, '檔案不存在或已過期，請重新轉檔'));
  }
);

// 轉檔 API 路由
app.use('/images', imagesRouter);
app.use('/audio', audioRouter);
app.use('/videos', videosRouter);

// 總覽用的健康檢查（各資源自己的 /images/health、/audio/health、/videos/health 仍然保留）
app.get('/health', (req, res) => {
  res.json({
    status: 'success',
    data: {
      service: 'media-converter',
      resources: ['images', 'audio', 'videos'],
    },
  });
});

// SPA fallback：前端用 wouter 做「客戶端路由」（例如 /video），
// 這種路徑在伺服器端根本不存在對應的檔案，使用者直接刷新頁面或輸入網址時，
// 瀏覽器會發出 GET 請求，這裡回傳這一頁的 HTML（有預先產生的就用那份，見 utils/prerendered.js），
// 剩下的互動交給前端 JS 接手。
// ⚠️ Express 5 不接受 app.get('*')（啟動時會丟 PathError）。
// 這裡改用「不寫路徑」的 app.use：所有走到這裡的請求都會進來，再自己判斷是不是 GET / HEAD，
// 不需要萬用路徑語法，也不影響上面任何一支 API 的路徑。
// 放在 API 路由後面，確保上面的靜態檔案、API 路由都優先比對。
app.use(createPageHandler(false));

// 其他方法（POST / PUT / DELETE…）打到不存在的路徑
app.use((req, res, next) => {
  next(appError(404, '無此路由'));
});

// 錯誤處理一定放最後
app.use(errorHandler);

// ⚠️ 這裡不呼叫 app.listen()，啟動交給 bin/www.js 負責（Supertest 才能直接 require app 來測）
module.exports = app;
