import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

const BACKEND_URL = "http://localhost:3001";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
    },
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
