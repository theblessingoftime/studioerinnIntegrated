// 送出 index.html 前，依網址填入這一頁的標題、描述與分享卡片（SEO）。
//
// 為什麼後端也要做：網站是 SPA，所有頁面都是同一份 index.html，畫面由 JS 產生。
// Google 會執行 JS，但 LINE、Facebook 產生分享預覽時不會，只看伺服器送出的原始 HTML。
// 不在這裡換掉的話，分享 /compress 看到的永遠是首頁的標題。
//
// 每頁的文字來自前端 build 產生的 public/seo-pages.json（來源是 frontend/client/src/lib/seo.ts）。
// 這裡的函式都不讀檔、不碰 req/res，方便直接測試
const path = require('path');

// 放進 HTML 屬性或標籤內容前先跳脫，標題裡出現 " 或 < 也不會弄壞 HTML
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// /about/ 跟 /about 視為同一頁；找不到回傳 null
function findPage(seoData, pathname) {
  let normalized = pathname;
  if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }
  const found = seoData.pages.find((page) => page.path === normalized);
  if (found) {
    return found;
  }
  return null;
}

function canonicalUrl(siteUrl, pagePath) {
  if (pagePath === '/') {
    return `${siteUrl}/`;
  }
  return `${siteUrl}${pagePath}`;
}

// 把 index.html 裡首頁的值換成這一頁的值。
// page 為 null 代表不存在的網址：換成 404 的標題，拿掉 canonical，並加上 noindex
function renderIndexHtml(html, seoData, page) {
  let meta = page;
  if (!meta) {
    meta = seoData.notFound;
  }
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);

  let result = html
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${description}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${description}$2`);

  if (!page) {
    return result
      .replace(/\s*<link rel="canonical" href="[^"]*" \/>/, '')
      .replace(/\s*<meta property="og:url" content="[^"]*" \/>/, '')
      .replace('</head>', '  <meta name="robots" content="noindex" />\n  </head>');
  }

  const url = escapeHtml(canonicalUrl(seoData.siteUrl, page.path));
  result = result
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`);
  return result;
}

function seoDataPath(publicDir) {
  return path.join(publicDir, 'seo-pages.json');
}

module.exports = { escapeHtml, findPage, renderIndexHtml, seoDataPath };
