# StudioErinn — 前端 + 圖片/音樂/影片轉檔（單一伺服器版本）

跟你原本 `imageOptimizer` 的做法一樣：Express 同時 serve 前端靜態頁面跟轉檔 API，
**只有一個 process、一個 port、一個終端機**，`app.js`、`server.js` 就放在最外層，
跟 `imageOptimizer` 原本的樣子一致。

## 專案結構

```
studioerinn/
├── package.json      # 依賴 + 指令（install:all / build / start）
├── server.js          # 進入點
├── app.js             # 路由組裝：靜態檔案 + /images /audio /videos API
├── routes/            # 三個轉檔功能的路由邏輯
├── public/            # 前端 build 完的產物會複製到這裡（gitignore，執行 build 才會出現）
├── uploads/            # 上傳暫存
├── output/             # 轉檔輸出
├── .env
└── frontend/           # 前端原始碼（Vite + React），只是「build 的輸入」，不是另一個要啟動的服務
```

`app.js`、`server.js`、`routes/` 都在最外層，跟你原本 `imageOptimizer` 的樣子一樣。
`frontend/` 是前端的**原始碼**，不是一個要另外啟動的服務——它只在 `npm run build`
時被編譯成靜態檔案、複製進 `public/`，之後就跟 `imageOptimizer` 原本的 `public/`
資料夾一樣，被 Express 直接 serve 出去。

## 這次更新：HEIC 支援 + 拿掉瀏覽器處理模式

- **新增 HEIC/HEIF 轉檔**：`routes/images.js` 用 `heic-convert`（底層是 WASM 版的 libheif，沒有原生二進位檔的平台相容性問題）先把 HEIC 解碼成 JPEG buffer，再交給既有的 sharp pipeline 處理成 WebP/JPEG/PNG。判斷是不是 HEIC 檔案時，除了看 mimetype，也用副檔名 `.heic`/`.heif` 輔助判斷（瀏覽器對 HEIC 的 mimetype 標示不穩定，Chrome 常常直接送 `application/octet-stream`）。已實測：用 Python 產生一張真正的 HEIC 測試圖，成功轉成 WebP/JPEG/PNG，下載回來的檔案用 `file` 指令驗證過是合法圖片、尺寸吻合。
- **拿掉圖片壓縮頁的「瀏覽器處理」模式**：`ImageCompress.tsx` 現在只保留伺服器處理，Canvas 相關程式碼已全部移除。頁面上方會即時顯示伺服器連線狀態。

## 版面已換成新設計

前端版面(Header、Footer、首頁、三個轉檔工具頁)已經改成你 Replit 專案裡的版型：白底、slate/indigo 配色、首頁多了即時搜尋功能。網址也跟著改了：

- 圖片壓縮：`/compress`（原本是 `/tools/image-compress`）
- 音樂轉檔：`/music`（原本是 `/tools/music-convert`）
- 影片轉檔：`/video`（原本是 `/tools/video-convert`）

**後端完全沒動**——`server.js`、`app.js`、`routes/` 都是原本實測過能動的那份，只是前端呼叫的網址、參數name 有跟著新版面調整過（例如音樂轉檔原本 Replit 版用 `bitrate`，改回我們後端實際支援的 `quality`）。已經重新整套實測過一次：三個 API 都回應 201、轉檔成功。

## 第一次使用

```bash
# 1. 一次裝好所有依賴（自己的 + frontend/ 的）
npm run install:all

# 2. 啟動（會自動先 build 前端，再啟動伺服器）
npm start
```

打開 http://localhost:3001 就能看到完整網站，圖片/音樂/影片轉檔功能都在同一個網址下運作。

### ⚠️ 常見錯誤：只打 `npm install`（漏了 `run install:all`）

如果你打的是單純的 `npm install`（不是 `npm run install:all`），只會裝到根目錄自己的
依賴（express、sharp 這些後端套件），**不會**進到 `frontend/` 資料夾裡幫你裝 `vite`
等前端依賴。這時候 `npm start` 會在 build 前端那一步失敗：

```
sh: vite: command not found
```

而且因為指令是用 `&&` 串接的，前面 build 失敗，後面的 `node server.js` 根本不會被執行到，
伺服器完全沒啟動，網頁自然打不開。解法就是改跑 `npm run install:all`，把兩邊的依賴都裝好。

### 已經實測驗證過

- ✅ 從完全乾淨的狀態（沒有 `node_modules`、沒有 `public/`、沒有 `dist/`）
  跑 `npm run install:all` → `npm start`，全自動 build + 啟動成功
- ✅ 首頁 `GET /` → 200
- ✅ `POST /images/process` 實測轉檔成功（JPG→WebP，省 88.5%）

## 之後改了程式碼要怎麼重新套用

改了前端程式碼後，**重新執行 `npm start` 就會自動重新 build**（`start` 內建先跑
`npm run build`）。如果只是要重啟伺服器、前端沒有改動，可以直接：

```bash
node server.js
```

## 如果想要即時看到前端改動（開發用，非必要）

正式使用完全不需要這個，但如果你想一邊改前端一邊即時預覽（Vite 的熱更新）：

```bash
npm run dev            # 分頁 1：跑 API（nodemon，改 routes/ 會自動重啟）
npm run dev:frontend   # 分頁 2：跑 Vite dev server（http://localhost:5173，改了馬上看到）
```

這時候前端在 5173、API 在 3001，是不同 origin，要在 `frontend/.env` 打開
`VITE_MEDIA_API_URL=http://localhost:3001` 這行（`.env.example` 裡已經寫好、註解掉了）。
這只是開發模式的方便做法，跟正式使用（`npm start`）互不影響。

## 環境變數（`.env`）

```
PORT=3001                  # 伺服器 port（前端跟 API 都是這個 port）
UPLOAD_DIR=./uploads       # 上傳暫存目錄
OUTPUT_DIR=./output        # 轉檔輸出目錄
MAX_IMAGE_SIZE_MB=5        # 圖片單檔上限
MAX_AUDIO_SIZE_MB=100      # 音樂單檔上限
MAX_VIDEO_SIZE_MB=200      # 影片單檔上限
```

## 部署到正式環境時

1. 伺服器需要能跑長駐 Node process 的平台（Render / Railway / Fly.io 等），
   因為要跑 ffmpeg/sharp，不適合純 Serverless 函式
2. 部署前記得跑過一次 `npm start`（或至少 `npm run build`），確保 `public/` 裡有最新的前端
3. 上傳/輸出目錄（`uploads/`、`output/`）目前是本地檔案系統，正式環境建議改用物件儲存
   （S3/R2 等），因為大部分 PaaS 平台重新部署時會清空本地檔案

## 已知待辦

- 首頁 Logo（`frontend/client/public/images/logo.svg`）與 Banner（`hero-banner.svg`）
  是暫時的 SVG 佔位圖，等你有正式設計稿，直接覆蓋這兩個檔案即可。

## 程式碼清理紀錄

檢查整個專案後，移除了以下確認沒有作用的檔案（架構、功能完全沒動）：

- **前端孤兒頁面/元件**：`ComponentShowcase.tsx`（沒被路由到）、`AIChatBox.tsx`、`ManusDialog.tsx`、`Map.tsx`（都只被上面那個孤兒頁面引用）
- **shadcn ui 元件庫**：52 個沒被實際頁面用到的元件（用 import 依賴關係圖分析確認，只保留真正有用到的 `button`、`slider`、`sonner`、`tooltip` 4 個）
- **3 個沒用到的自訂 hooks**：`useComposition.ts`、`useMobile.tsx`、`usePersistFn.ts`（只被上面刪掉的 ui 元件用到）
- **前端 npm 依賴**：`package.json` 的 `dependencies` 從 48 個降到 12 個、`devDependencies` 從 14 個降到 10 個（例如 `recharts`、`framer-motion`、`react-hook-form`、`date-fns` 等，掃過整個 import 鏈確認完全沒被引用）
- **殘留設定檔**：`todo.md`、`ideas.md`、`template.json`（Manus 平台匯出時留下的舊筆記/範本，內容講的是早就不存在的架構）、`tsconfig.node.json`、`.gitkeep`（都沒有任何地方引用）

清理後端建置產物：CSS 從 118KB 降到 **37.86KB**，前端 `node_modules` 從 467 個套件降到 124 個。

清理後重新完整測試過一輪：`tsc --noEmit`、`vite build` 通過，三個工具（圖片/音樂/影片）的健康檢查與實際轉檔全部正常。
