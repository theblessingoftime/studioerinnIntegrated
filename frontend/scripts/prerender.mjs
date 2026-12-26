// SSG（aws-v6.14.0）：build 的最後一步，把每一頁先畫成 HTML。
//
// 前面兩步（package.json 的 build 指令）：
//   1. vite build                        → dist/（瀏覽器用的 JS、CSS、index.html）
//   2. vite build --ssr entry-server.tsx → dist-ssr/entry-server.js（只在這裡用，不會進映像檔）
// 這支程式：讀 dist/index.html 當範本，依 lib/seo.ts 的頁面清單呼叫 render()，
// 把結果放進 <div id="root"></div>，存成 dist/prerendered/<網址>.html。
//
// 後端（backend/app.js 的 SPA fallback）送頁面時改讀這些檔案，標題、描述照舊由 utils/seoHtml.js 填入。
// dist/index.html 不改，維持「空的 root」，當作找不到預先產生的檔案時的備援。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST_DIR = path.join(FRONTEND_DIR, "dist");
const SSR_ENTRY = path.join(FRONTEND_DIR, "dist-ssr", "entry-server.js");
const OUTPUT_DIR = path.join(DIST_DIR, "prerendered");
const ROOT_MARKER = '<div id="root"></div>';

// 網址 → 檔名：/ → index.html、/about → about.html、/blog/mp4-to-mp3 → blog/mp4-to-mp3.html
// ⚠️ 後端 backend/utils/prerendered.js 用同一個規則找檔案，改這裡要一起改
function fileNameFor(pagePath) {
  if (pagePath === "/") {
    return "index.html";
  }
  return `${pagePath.slice(1)}.html`;
}

const { render, seoPages } = await import(pathToFileURL(SSR_ENTRY).href);

const template = fs.readFileSync(path.join(DIST_DIR, "index.html"), "utf8");
// 範本裡找不到空的 root 時直接讓 build 失敗：不然每一頁都會悄悄變回沒有內容的 HTML
if (!template.includes(ROOT_MARKER)) {
  throw new Error(`dist/index.html 裡找不到 ${ROOT_MARKER}，無法預先產生頁面`);
}

fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });

// 只產生 seo.ts 清單裡的頁面。不存在的網址不預先產生：後端照舊送空的 index.html，由瀏覽器畫出 404 畫面。
// 原因：/blog/不存在的文章 在前端會進到文章頁、顯示文章頁自己的「找不到」，
// 跟通用的 404 頁內容不同，預先產生反而會對不上（hydration 錯誤）；這些網址也不需要被收錄
const pages = seoPages;
for (const page of pages) {
  const body = render(page.path);
  if (!body) {
    throw new Error(`${page.path} 沒有產生任何內容`);
  }
  const html = template.replace(ROOT_MARKER, `<div id="root">${body}</div>`);
  const outputPath = path.join(OUTPUT_DIR, fileNameFor(page.path));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, html);
}

console.log(`預先產生 ${pages.length} 個頁面 → dist/prerendered/`);
