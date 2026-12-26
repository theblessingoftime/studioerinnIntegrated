// SSG（aws-v6.14.0）：SPA fallback 要送哪一份 HTML（utils/prerendered.js）。
// 用暫存資料夾模擬 build 產物，不需要真的 build 前端：CI 跑測試時沒有 backend/public/
const fs = require('node:fs');
const os = require('node:os');
const path = require('path');
const { prerenderedFileName, chooseHtmlFile } = require('../utils/prerendered');

let publicDir;

beforeEach(() => {
  publicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prerendered-test-'));
  fs.writeFileSync(path.join(publicDir, 'index.html'), '<div id="root"></div>');
});

afterEach(() => {
  fs.rmSync(publicDir, { recursive: true, force: true });
});

function writePrerendered(fileName) {
  const filePath = path.join(publicDir, 'prerendered', fileName);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, '<div id="root"><h1>內容</h1></div>');
  return filePath;
}

describe('prerenderedFileName', () => {
  // 規則要跟 frontend/scripts/prerender.mjs 的 fileNameFor() 一樣，不然後端會找不到檔案
  it('首頁是 index.html，其他頁面是「網址.html」，多層網址保留資料夾', () => {
    expect(prerenderedFileName('/')).toBe('index.html');
    expect(prerenderedFileName('/about')).toBe('about.html');
    expect(prerenderedFileName('/blog/mp4-to-mp3')).toBe('blog/mp4-to-mp3.html');
  });
});

describe('chooseHtmlFile', () => {
  it('有預先產生的檔案時，應送那一頁的檔案', () => {
    const expected = writePrerendered(path.join('blog', 'mp4-to-mp3.html'));
    expect(chooseHtmlFile(publicDir, { path: '/blog/mp4-to-mp3' })).toBe(expected);
  });

  it('首頁應送 prerendered/index.html，不是 public/index.html', () => {
    const expected = writePrerendered('index.html');
    expect(chooseHtmlFile(publicDir, { path: '/' })).toBe(expected);
  });

  it('不存在的網址（page 為 null）應送空的 index.html，不能用預先產生的首頁內容', () => {
    writePrerendered('index.html');
    expect(chooseHtmlFile(publicDir, null)).toBe(path.join(publicDir, 'index.html'));
  });

  it('找不到預先產生的檔案（例如舊版 build）時，應退回 public/index.html', () => {
    expect(chooseHtmlFile(publicDir, { path: '/about' })).toBe(path.join(publicDir, 'index.html'));
  });
});
