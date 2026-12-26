// SSG（aws-v6.14.0）：在 build 時把每一頁「先畫成 HTML」，只在 Node 執行，不會進瀏覽器的程式。
//
// 為什麼要做：網站是 SPA，伺服器原本送出的 HTML 只有空的 <div id="root"></div>，
// 文章和工具說明要等 JS 跑完才出現。Google 會執行 JS 但比較晚，其他搜尋引擎、分享預覽不一定會。
// 先把內容放進 HTML，大家一打開就看得到文字。
//
// 流程：vite build --ssr 把這個檔案打包成 dist-ssr/entry-server.js →
// scripts/prerender.mjs 依 lib/seo.ts 的頁面清單呼叫 render()，每頁存成一份 HTML。
// 瀏覽器載入後由 main.tsx 的 hydrateRoot 接手，把事件綁到這份 HTML 上（hydration）。
import { renderToString } from "react-dom/server";
import { Router } from "wouter";
import App from "./App";

// ssrPath：告訴 wouter「現在的網址是什麼」，伺服器上沒有 window.location 可以讀
export function render(url: string): string {
  return renderToString(
    <Router ssrPath={url}>
      <App />
    </Router>
  );
}

export { seoPages } from "./lib/seo";
