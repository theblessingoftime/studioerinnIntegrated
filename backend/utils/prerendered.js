// SSG（aws-v6.14.0）：決定 SPA fallback 要送哪一份 HTML。
//
// 前端 build 時（frontend/scripts/prerender.mjs）會把每一頁先畫好，存在 public/prerendered/：
//   /                 → prerendered/index.html
//   /about            → prerendered/about.html
//   /blog/mp4-to-mp3  → prerendered/blog/mp4-to-mp3.html
//   不存在的網址       → 不預先產生，送空的 index.html，由瀏覽器畫 404 畫面
//                       （/blog/不存在的文章 在前端會顯示文章頁自己的「找不到」，預先產生會對不上）
// ⚠️ 檔名規則跟 prerender.mjs 的 fileNameFor() 相同，改一邊要改另一邊。
//
// 檔名只用 seo-pages.json 裡的 path（前端 build 產生的白名單），不用使用者輸入的網址，
// 所以不會有 ../ 這類路徑穿越的問題。
// 找不到檔案（例如舊版 build 沒有 prerendered/）時退回 index.html，網站照舊能用，只是沒有預先產生的內容。
const fs = require('fs');
const path = require('path');

const PRERENDERED_DIR = 'prerendered';

function prerenderedFileName(pagePath) {
  if (pagePath === '/') {
    return 'index.html';
  }
  return `${pagePath.slice(1)}.html`;
}

// page 是 seoHtml.findPage() 的結果；null 代表不存在的網址
function chooseHtmlFile(publicDir, page) {
  const indexPath = path.join(publicDir, 'index.html');
  if (!page) {
    return indexPath;
  }
  const prerenderedPath = path.join(publicDir, PRERENDERED_DIR, prerenderedFileName(page.path));
  if (fs.existsSync(prerenderedPath)) {
    return prerenderedPath;
  }
  return indexPath;
}

module.exports = { PRERENDERED_DIR, prerenderedFileName, chooseHtmlFile };
