import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import { SITE_URL, canonicalUrl, notFoundMeta, seoPages } from "./client/src/lib/seo";

const BACKEND_URL = "http://localhost:3001";

// build 時從 client/src/lib/seo.ts 產生兩個檔案，放進 dist/（之後會複製到 backend/public/）：
// - sitemap.xml：告訴搜尋引擎網站有哪些頁面
// - seo-pages.json：給後端在送出 index.html 前填入每一頁的標題與描述（backend/utils/seoHtml.js）
// 兩份都從同一個 seo.ts 產生，新增頁面時只要改 seo.ts，不會有「前端改了、後端忘了改」的問題
function seoFiles(): Plugin {
  return {
    name: "studioerinn-seo-files",
    apply: "build",
    generateBundle() {
      const urls = seoPages
        .map((page) => `  <url>\n    <loc>${canonicalUrl(page.path)}</loc>\n  </url>`)
        .join("\n");
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap });

      // 後端只用中文（預設語言，也是搜尋引擎看到的語言）
      const forBackend = {
        siteUrl: SITE_URL,
        pages: seoPages.map((page) => ({
          path: page.path,
          title: page.title.zh,
          description: page.description.zh,
        })),
        notFound: {
          title: notFoundMeta.title.zh,
          description: notFoundMeta.description.zh,
        },
      };
      this.emitFile({
        type: "asset",
        fileName: "seo-pages.json",
        source: `${JSON.stringify(forBackend, null, 2)}\n`,
      });
    },
  };
}

// PDF 轉 JPG（aws-v6.18.0）用的 PDF.js 資料檔，放到 /assets/pdfjs-<版本>/（lib/pdfToJpg.ts 的 assetUrl）。
// 為什麼自己寫：只是複製幾個資料夾，不為這件事多裝一個套件。
// 為什麼放 /assets/ 底下、網址帶版本號：後端對 /assets/ 設快取一年（utils/cacheControl.js），
// 檔案內容只會跟著 PDF.js 版本改變，升級後網址也會變，不會拿到舊檔。
// 不複製 quickjs-eval（PDF 裡的 JavaScript 執行環境）：我們只畫圖，不執行 PDF 裡的程式
const PDFJS_DIR = path.resolve(import.meta.dirname, "node_modules", "pdfjs-dist");
const PDFJS_ASSET_FOLDERS = ["cmaps", "standard_fonts", "wasm", "iccs"];
const PDFJS_SKIPPED_FILES = /quickjs/i;

function readPdfjsVersion(): string {
  const packageJson = JSON.parse(fs.readFileSync(path.join(PDFJS_DIR, "package.json"), "utf8"));
  return packageJson.version;
}

function listPdfjsAssets(): string[] {
  const files: string[] = [];
  PDFJS_ASSET_FOLDERS.forEach((folder) => {
    fs.readdirSync(path.join(PDFJS_DIR, folder)).forEach((name) => {
      if (!PDFJS_SKIPPED_FILES.test(name)) {
        files.push(`${folder}/${name}`);
      }
    });
  });
  return files;
}

function pdfjsAssets(): Plugin {
  const prefix = `/assets/pdfjs-${readPdfjsVersion()}/`;
  let isSsrBuild = false;
  return {
    name: "studioerinn-pdfjs-assets",
    configResolved(config) {
      isSsrBuild = Boolean(config.build.ssr);
    },
    // 開發模式（npm run dev）：直接從 node_modules 讀。只回應清單裡的檔案，其他網址交給下一個處理
    configureServer(server) {
      const allowed = new Set(listPdfjsAssets());
      server.middlewares.use((req, res, next) => {
        const url = req.url || "";
        if (!url.startsWith(prefix)) {
          next();
          return;
        }
        const relative = decodeURIComponent(url.slice(prefix.length).split("?")[0]);
        if (!allowed.has(relative)) {
          next();
          return;
        }
        if (relative.endsWith(".wasm")) {
          res.setHeader("Content-Type", "application/wasm");
        }
        fs.createReadStream(path.join(PDFJS_DIR, relative)).pipe(res);
      });
    },
    // build：複製到 dist/assets/pdfjs-<版本>/。SSR 的 build 用不到，跳過
    generateBundle() {
      if (isSsrBuild) {
        return;
      }
      listPdfjsAssets().forEach((relative) => {
        this.emitFile({
          type: "asset",
          fileName: `${prefix.slice(1)}${relative}`,
          source: fs.readFileSync(path.join(PDFJS_DIR, relative)),
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), seoFiles(), pdfjsAssets()],
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(import.meta.dirname, "client", "src") },
      // MP3 編碼器的 Worker 檔（lib/videoToAudio.ts 用 "mp3-encoder-worker?url" 載入）。
      // 套件的 package.json 只開放主程式，不能直接 import 這個路徑，所以用別名指到檔案本身；
      // build 時會輸出到 assets/ 並加上內容雜湊，跟其他 JS 一樣快取一年
      {
        find: /^mp3-encoder-worker\?url$/,
        replacement: `${path.resolve(
          import.meta.dirname,
          "node_modules",
          "@mediabunny",
          "mp3-encoder",
          "dist",
          "bundles",
          "mediabunny-mp3-encoder.worker.js"
        )}?url`,
      },
    ],
  },
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist"),
    emptyOutDir: true,
  },
  server: {
    host: true,
    // 開發模式（npm run dev:frontend，port 5173）把 API 請求轉給後端（port 3001）。
    // 為什麼用 proxy 而不是讓後端開 CORS：對瀏覽器來說請求都送到 5173，屬於同一個網域，
    // 後端完全不用開放跨網域，正式環境的安全設定不會因為開發方便而被放寬。
    // ⚠️ 寫完整路徑，不寫 "/images"：前端自己的 public/images/logo.svg 也是 /images 開頭
    proxy: {
      "/images/process": BACKEND_URL,
      "/images/health": BACKEND_URL,
      "/audio/": BACKEND_URL,
      "/videos/": BACKEND_URL,
      "/downloads/": BACKEND_URL,
      "/health": BACKEND_URL,
    },
  },
});
