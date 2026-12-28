// 瀏覽器快取標頭（Cache-Control）：
// - /assets/ 底下檔名帶 hash 的檔案存一年
// - index.html、favicon 這類檔名固定的檔案每次都要確認有沒有新版
// - 轉檔結果與 ZIP 是使用者自己的檔案，不能被快取
const fs = require('node:fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const request = require('supertest');
const { createTempDirs, removeTempDirs } = require('./helpers/fixtures');

const dirs = createTempDirs();
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.ZIP_LIMIT_PER_HOUR = '1000';

const app = require('../app');
const {
  CACHE_IMMUTABLE,
  CACHE_REVALIDATE,
  CACHE_PRIVATE_NO_STORE,
  createPublicCacheHeaders,
} = require('../utils/cacheControl');

// 模擬 vite build 的成品。CI 跑測試時不會先 build 前端，backend/public/ 可能不存在，
// 所以前端檔案的規則用自己建的資料夾 + 跟 app.js 同一套 express.static 設定來測
const publicDir = path.join(dirs.root, 'public');
fs.mkdirSync(path.join(publicDir, 'assets'), { recursive: true });
fs.mkdirSync(path.join(publicDir, 'images', 'assets'), { recursive: true });
fs.writeFileSync(path.join(publicDir, 'index.html'), '<html></html>');
fs.writeFileSync(path.join(publicDir, 'assets', 'index-AbC123.js'), 'console.log(1)');
fs.writeFileSync(path.join(publicDir, 'favicon-32.png'), 'png');
fs.writeFileSync(path.join(publicDir, 'images', 'assets', 'logo.png'), 'png');
// aws-v6.18.0：PDF 轉 JPG 的 PDF.js 資料檔放在 assets/pdfjs-<版本>/ 的子資料夾裡（frontend/vite.config.ts 的 pdfjsAssets）
fs.mkdirSync(path.join(publicDir, 'assets', 'pdfjs-6.5.438', 'cmaps'), { recursive: true });
fs.mkdirSync(path.join(publicDir, 'assets', 'pdfjs-6.5.438', 'wasm'), { recursive: true });
fs.writeFileSync(path.join(publicDir, 'assets', 'pdfjs-6.5.438', 'cmaps', 'UniCNS-UCS2-H.bcmap'), 'cmap');
fs.writeFileSync(path.join(publicDir, 'assets', 'pdfjs-6.5.438', 'wasm', 'openjpeg.wasm'), 'wasm');
fs.writeFileSync(path.join(publicDir, 'assets', 'pdf.worker.min-AbC123.mjs'), 'export {}');

const staticApp = express();
staticApp.use(express.static(publicDir, { setHeaders: createPublicCacheHeaders(publicDir) }));

function createOutput(extension, content) {
  const filename = `${Date.now()}-${crypto.randomBytes(16).toString('hex')}.${extension}`;
  fs.writeFileSync(path.join(dirs.outputDir, filename), content);
  return filename;
}

afterAll(() => {
  removeTempDirs(dirs.root);
});

describe('前端靜態檔案', () => {
  it('/assets/ 底下的檔案應快取一年（immutable）', async () => {
    const res = await request(staticApp).get('/assets/index-AbC123.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(CACHE_IMMUTABLE);
  });

  it('/assets/ 底下子資料夾的檔案（PDF.js 的 cmaps）也應快取一年：網址帶版本號，升級時網址會變', async () => {
    const res = await request(staticApp).get('/assets/pdfjs-6.5.438/cmaps/UniCNS-UCS2-H.bcmap');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(CACHE_IMMUTABLE);
  });

  // PDF.js 的 Worker 是 ES module（.mjs）、解碼器是 WebAssembly：
  // 類型不對時瀏覽器會拒絕執行（module Worker 要 JavaScript 類型；用串流編譯 WebAssembly 要 application/wasm）
  it('.mjs 應回 JavaScript 類型、.wasm 應回 application/wasm', async () => {
    const worker = await request(staticApp).get('/assets/pdf.worker.min-AbC123.mjs');
    expect(worker.status).toBe(200);
    expect(worker.headers['content-type']).toMatch(/^(text|application)\/javascript/);
    const wasm = await request(staticApp).get('/assets/pdfjs-6.5.438/wasm/openjpeg.wasm');
    expect(wasm.status).toBe(200);
    expect(wasm.headers['content-type']).toMatch(/^application\/wasm/);
  });

  it('index.html 應每次確認有沒有新版（no-cache），並保留 ETag', async () => {
    const res = await request(staticApp).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(CACHE_REVALIDATE);
    // 有 ETag，內容沒變時瀏覽器才能只拿到 304、不用重新下載
    expect(res.headers.etag).toBeDefined();
  });

  it('favicon 等檔名固定的檔案應 no-cache', async () => {
    const res = await request(staticApp).get('/favicon-32.png');
    expect(res.headers['cache-control']).toBe(CACHE_REVALIDATE);
  });

  it('只有 public/ 第一層的 assets 資料夾才長快取，其他路徑剛好叫 assets 的不算', async () => {
    const res = await request(staticApp).get('/images/assets/logo.png');
    expect(res.headers['cache-control']).toBe(CACHE_REVALIDATE);
  });
});

describe('使用者的檔案不能被快取', () => {
  it('GET /downloads/<檔名> 應回 private, no-store', async () => {
    const filename = createOutput('webp', 'single');
    const res = await request(app).get(`/downloads/${filename}`);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(CACHE_PRIVATE_NO_STORE);
  });

  it('GET /downloads/zip/:token 應回 private, no-store', async () => {
    const filename = createOutput('webp', 'x');
    const ticket = await request(app)
      .post('/downloads/zip')
      .send({ files: [{ filename, name: 'a.webp' }] });
    expect(ticket.status).toBe(201);

    // 用 GET 走完整的打包流程（HEAD 可能在 controller 就先回應，測不到 pipeZip 裡的設定）
    const res = await request(app)
      .get(ticket.body.data.download_url)
      .buffer(true)
      .parse((stream, callback) => {
        stream.on('data', () => {});
        stream.on('end', () => callback(null, null));
      });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(CACHE_PRIVATE_NO_STORE);
  });
});
