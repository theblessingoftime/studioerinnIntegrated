// SEO：送出 index.html 前依網址填入標題、描述與分享卡片（utils/seoHtml.js）。
// 只測純函式，不需要 build 前端：CI 跑測試時沒有 backend/public/
const { escapeHtml, findPage, renderIndexHtml } = require('../utils/seoHtml');

// 跟 frontend/client/index.html 的 <head> 同樣的寫法（後端用這些格式找出要換的地方）
const INDEX_HTML = `<!doctype html>
<html lang="zh-Hant-TW">
  <head>
    <title>首頁標題</title>
    <meta name="description" content="首頁描述" />
    <link rel="canonical" href="https://studioerinn.com/" />
    <meta property="og:title" content="首頁標題" />
    <meta property="og:description" content="首頁描述" />
    <meta property="og:url" content="https://studioerinn.com/" />
  </head>
  <body><div id="root"></div></body>
</html>`;

const SEO_DATA = {
  siteUrl: 'https://studioerinn.com',
  pages: [
    { path: '/', title: '首頁標題', description: '首頁描述' },
    { path: '/compress', title: '線上圖片壓縮｜StudioErinn', description: '免費線上壓縮圖片' },
  ],
  notFound: { title: '找不到頁面｜StudioErinn', description: '找不到這個頁面' },
};

describe('findPage', () => {
  it('應依網址找到對應的頁面，結尾多一個 / 也算同一頁', () => {
    expect(findPage(SEO_DATA, '/compress').title).toBe('線上圖片壓縮｜StudioErinn');
    expect(findPage(SEO_DATA, '/compress/').title).toBe('線上圖片壓縮｜StudioErinn');
    expect(findPage(SEO_DATA, '/').title).toBe('首頁標題');
  });

  it('不在清單裡的網址應回傳 null', () => {
    expect(findPage(SEO_DATA, '/this-page-does-not-exist')).toBeNull();
    expect(findPage(SEO_DATA, '/compress/abc')).toBeNull();
  });
});

describe('renderIndexHtml', () => {
  it('應換成這一頁的標題、描述與正式網址', () => {
    const html = renderIndexHtml(INDEX_HTML, SEO_DATA, findPage(SEO_DATA, '/compress'));
    expect(html).toContain('<title>線上圖片壓縮｜StudioErinn</title>');
    expect(html).toContain('<meta name="description" content="免費線上壓縮圖片" />');
    expect(html).toContain('<meta property="og:title" content="線上圖片壓縮｜StudioErinn" />');
    expect(html).toContain('<meta property="og:description" content="免費線上壓縮圖片" />');
    expect(html).toContain('<link rel="canonical" href="https://studioerinn.com/compress" />');
    expect(html).toContain('<meta property="og:url" content="https://studioerinn.com/compress" />');
    expect(html).not.toContain('首頁標題');
    expect(html).not.toContain('noindex');
  });

  it('不存在的網址應換成 404 標題、拿掉 canonical，並加上 noindex', () => {
    const html = renderIndexHtml(INDEX_HTML, SEO_DATA, null);
    expect(html).toContain('<title>找不到頁面｜StudioErinn</title>');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).not.toContain('rel="canonical"');
    expect(html).not.toContain('og:url');
  });

  it('標題裡的特殊字元應被跳脫，不能弄壞 HTML', () => {
    const data = {
      ...SEO_DATA,
      pages: [{ path: '/x', title: 'A "B" <C> & D', description: 'x' }],
    };
    const html = renderIndexHtml(INDEX_HTML, data, findPage(data, '/x'));
    expect(html).toContain('<title>A &quot;B&quot; &lt;C&gt; &amp; D</title>');
  });
});

describe('escapeHtml', () => {
  it('應跳脫 & < > "', () => {
    expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });
});
