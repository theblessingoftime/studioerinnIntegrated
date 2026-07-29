// 組裝 middleware 與路由 —— 單一伺服器版本
// Express 同時做兩件事：
//   1. 用 express.static() 把前端 build 完的靜態檔案（public/，由 vite build 產生後複製過來）serve 出去
//   2. 處理 /images、/audio、/videos 的轉檔 API
// 前端跟 API 是「同一個 origin」，所以完全不需要 CORS、不需要另外跑一個 port，
// 只需要一個 `node server.js` 就能把整個網站（含轉檔功能）跑起來。
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const imagesRouter = require('./routes/images');
const audioRouter = require('./routes/audio');
const videosRouter = require('./routes/videos');

const app = express();
const PUBLIC_DIR = path.join(__dirname, 'public');

// 全域 middleware（要在所有路由之前）
app.use(cors());
app.use(express.json());

// 靜態資源：前端 build 完的頁面（index.html、JS、CSS、圖片等）
app.use(express.static(PUBLIC_DIR));

// 處理完的檔案可透過 /downloads 路徑取得（圖片/音樂/影片共用同一個輸出目錄）
const OUTPUT_DIR = process.env.OUTPUT_DIR || './output';
app.use('/downloads', express.static(path.join(__dirname, OUTPUT_DIR)));

// 轉檔 API 路由
app.use('/images', imagesRouter);
app.use('/audio', audioRouter);
app.use('/videos', videosRouter);

// 總覽用的健康檢查（各資源自己的 /images/health、/audio/health、/videos/health 仍然保留）
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'media-converter',
    resources: ['images', 'audio', 'videos'],
  });
});

// SPA fallback：前端用 wouter 做「客戶端路由」（例如 /tools/image-compress），
// 這種路徑在伺服器端根本不存在對應的檔案，使用者直接刷新頁面或輸入網址時，
// 瀏覽器會發出 GET 請求，這裡一律回傳 index.html，剩下的路由交給前端 JS 自己處理。
// 放在最後面，確保上面的靜態檔案、API 路由都優先比對。
app.get('*', (req, res, next) => {
  const indexPath = path.join(PUBLIC_DIR, 'index.html');
  if (!fs.existsSync(indexPath)) {
    // 還沒 build 過前端，public/ 是空的 —— 給一個清楚的提示，而不是莫名其妙的 404
    return res
      .status(503)
      .send('前端尚未 build。請先執行 npm run build（或直接 npm start，會自動 build）。');
  }
  res.sendFile(indexPath);
});

// ⚠️ 這裡不呼叫 app.listen()，啟動交給 server.js 負責
module.exports = app;
