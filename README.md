# StudioErinn 愛爾琳冒險者工坊 — 圖片 / PDF / 音樂 / 影片 / 影片轉 MP3 工具
🔗 **線上網站：<https://studioerinn.com>**

使用者上傳圖片、音樂或影片，選擇要壓縮或轉成指定格式，系統處理後回傳新檔案，並顯示原始大小、處理後大小與節省比例，提供預覽與下載連結。前端與轉檔 API 由同一個 Express 伺服器提供，單一 process、單一 port 即可運作。

## 技術棧

- Node.js 24 + Express 5 — API server
- formidable — 接收檔案上傳
- sharp — 圖片壓縮、縮放、轉檔
- heic-decode — HEIC/HEIF 圖片解碼（先讀寬高再解碼，防圖片炸彈）
- fluent-ffmpeg + ffmpeg / ffprobe — 音樂、影片轉檔（正式環境用 Debian 官方套件，本機開發用 ffmpeg-static、ffprobe-static）
- dotenv — 管理環境變數
- helmet — 安全性 HTTP 標頭
- express-rate-limit — 限制每個 IP 的轉檔次數
- Vite + React — 前端介面
- libheif-js（LGPL-3.0）— 前端在瀏覽器解碼 HEIC（遇到 HEIC 才載入，見「圖片在哪裡處理」與「第三方授權」）
- upng-js（MIT）— 前端把 PNG 減色（遇到要減色的 PNG 才載入，在 Web Worker 執行）
- pdf-lib（MIT，1.17.1）— 前端把多張圖片組成 PDF（按「產生 PDF」才載入，在 Web Worker 執行）
- pdfjs-dist（Mozilla 的 PDF.js，Apache-2.0，6.5.438，legacy build）— 前端把 PDF 每一頁畫成 JPG（進到 PDF 轉 JPG 頁、選了 PDF 才載入，見「PDF 轉 JPG」與「第三方授權」）
- mediabunny（MPL-2.0，1.66.8）— 前端在瀏覽器把影片的聲音存成 MP3／M4A（進到影片轉 MP3 頁、按轉換才載入）
- @mediabunny/mp3-encoder（含 LAME，LGPL，1.66.8）— 瀏覽器本身不會編 MP3 時才載入，在 Web Worker 執行（見「第三方授權」）

## 安裝

```bash
npm run install:all
```

> ⚠️ 請在**根目錄**用 `npm run install:all`。根目錄本身沒有套件，
> 這個指令會分別進到 `backend/` 和 `frontend/` 安裝各自的依賴。

第一次使用時，把 `backend/.env.example` 複製成 `backend/.env`：

```bash
cp backend/.env.example backend/.env
```

## 啟動

```bash
# 一般模式（自動先 build 前端，再啟動伺服器）
npm start

# 開發模式（分頁 1：API，改 backend/ 的程式自動重啟）
npm run dev

# 開發模式（分頁 2：前端 dev server，熱更新）
npm run dev:frontend
```

啟動後開瀏覽器輸入 `http://localhost:3001`。

> ⚠️ 請直接在網址列輸入，不要用「開啟檔案」的方式打開 `index.html`，否則前端會找不到後端 API。

開發模式下前端在 5173、API 在 3001，兩個分頁都要開。打開 `http://localhost:5173` 即可，
`frontend/vite.config.ts` 的 proxy 會把 API 請求轉給 3001。對瀏覽器來說是同一個網域，
所以後端不需要開放 CORS，也不需要設定任何前端環境變數。

## 專案結構

根目錄的 `package.json` 只負責「指揮」（`npm --prefix backend start` 這類指令），
真正的程式與套件分別在 `backend/`、`frontend/` 裡，各自有自己的 `package.json`。

```
studioerinn/
├── package.json             # 只有 scripts：install:all、build、start、dev、test
├── .nvmrc                   # Node 版本（24）
├── docker-compose.yml       # 用 Docker 啟動（見「用 Docker 執行」）
├── Dockerfile               # 多階段建置：前端打包 → 執行環境（含 ffmpeg）
├── .dockerignore            # 不送進 Docker 建置環境的檔案
├── .github/workflows/       # GitHub Actions：推 aws-v* tag 時測試、建置映像、推送到 ECR
├── deploy/                  # AWS 部署：步驟（README.md）、compose.aws.yml、IAM 政策範本
│   └── nginx/               # Nginx 反向代理設定（EC2 主機與本機測試共用）
├── frontend/                # 前端原始碼（Vite + React），build 後複製到 backend/public/
│   └── client/src/
│       ├── pages/           # 每一頁一個元件（ImageCompress、JpgToPdf、PdfMerge、PdfToJpg、PdfCompress、MusicConverter、VideoConverter、VideoToMp3…）
│       ├── workers/         # Web Worker：PNG 減色、組合 PDF、檢查與合併 PDF（在背景執行緒跑，畫面不會卡住）
│       ├── components/      # 共用元件（上傳框、情境卡片、品質選擇器…）
│       ├── hooks/           # 共用的頁面邏輯：useProcessAll（全部處理）、useDownloadAll／useImageDownloadAll（全部下載）
│       └── lib/             # 網站內容的資料檔（見「要改網站內容時」）與工具函式：
│           ├── localImage.ts    # 在瀏覽器處理圖片（canvas）
│           ├── heicDecoder.ts   # 在瀏覽器解碼 HEIC（libheif-js，WebAssembly）
│           ├── pngQuantize.ts   # PNG 減色（upng-js，交給 workers/pngQuantize.worker.ts）
│           ├── imagesToPdf.ts   # JPG 轉 PDF 的主流程（原檔或轉 JPEG → 組 PDF → 壓到指定大小）
│           ├── imageHeader.ts   # 只讀 JPG／PNG 檔頭：寬高、EXIF 方向（原畫質用）
│           ├── pdfLayout.ts     # PDF 每一頁的紙張大小、圖片位置與旋轉（A4／跟圖片一樣大、邊界）
│           ├── pdfAssemble.ts   # 用 pdf-lib 把 JPEG／PNG 組成 PDF（Worker 與主執行緒共用）
│           ├── pdfEmbedError.ts # 「某一頁放不進 PDF」的錯誤（不 import pdf-lib）
│           ├── pdfToJpg.ts      # PDF 轉 JPG：用 PDF.js 打開 PDF（含密碼）、每一頁畫成 JPG
│           ├── pageRange.ts     # 解析頁碼範圍（1-3, 8），PDF 轉 JPG 用、之後 PDF 分割可共用
│           ├── workerTask.ts    # 把一件工作交給 Web Worker、做完就關掉
│           ├── videoToAudio.ts  # 影片轉 MP3／M4A 的入口：先判斷這台瀏覽器能不能做，能做才載入下一個檔案
│           ├── videoToAudioCore.ts # 用 Mediabunny 在瀏覽器取出影片的聲音（只在需要時載入）
│           ├── audioBitrates.ts # 音質（kbps）選項，音樂頁和影片轉 MP3 頁共用
│           ├── mediaApi.ts      # 呼叫後端轉檔 API、把錯誤代碼換成中文訊息、檔案大小格式化
│           ├── numberInput.ts   # 檢查數字輸入框：只接受 20、0.5 這種寫法，全形數字會先轉成半形
│           ├── qualityLevels.ts # 品質的 4 個等級，換算成送給後端的 quality（見「品質選項怎麼換算」）
│           ├── sizeGrowth.ts    # 轉完比原檔大時的提示文字
│           └── analytics.ts     # GA4 事件（見「流量統計事件」）
└── backend/
    ├── package.json         # 後端套件與 scripts
    ├── .env                 # 後端環境變數（不進版控）
    ├── bin/www.js           # 啟動：建立資料夾、開始定期清理、listen
    ├── app.js               # 組裝 middleware 與路由（只 export app，不 listen，方便測試）
    ├── config/index.js      # 集中讀取環境變數，設定錯誤時啟動就報錯
    ├── routes/              # 只做分派：路徑 + middleware + controller
    │   ├── images.js
    │   ├── audio.js         # 含 /audio/from-video（影片轉音訊的備援）
    │   ├── videos.js
    │   └── downloads.js     # 全部下載（ZIP）
    ├── controllers/         # 單支 API 的流程：驗證 → 呼叫 service → 決定狀態碼 → 回應
    │   ├── imagesController.js
    │   ├── audioController.js
    │   ├── videosController.js
    │   └── downloadsController.js
    ├── services/            # 轉檔商業邏輯（sharp / ffmpeg），不碰 req、res
    │   ├── imageService.js
    │   ├── audioService.js
    │   ├── videoService.js
    │   ├── videoTargetPlan.js # 影片壓到指定大小的計算（位元率、解析度）
    │   └── zipService.js    # 打包 ZIP（yazl，邊讀邊傳、不壓縮）、下載票
    ├── middlewares/
    │   ├── upload.js            # 解析 multipart 上傳（formidable），放到 req.file、req.body
    │   ├── convertLimiter.js    # 每個 IP 每小時轉檔次數上限（429）
    │   ├── concurrencyLimit.js  # 全站同時轉檔數上限（503）
    │   ├── zipLimiter.js        # 每個 IP 每小時全部下載次數上限（429）
    │   └── errorHandler.js      # 統一錯誤格式 { status: "failed", message }
    ├── utils/
    │   ├── appError.js      # 產生可預期的錯誤（狀態碼, 訊息）
    │   ├── validUtils.js    # quality、maxWidth、檔案類型驗證
    │   ├── outputFile.js    # 產生唯一檔名、組共用回應欄位
    │   ├── fileCleanup.js   # 刪暫存檔、定期清理過期檔案
    │   ├── serialQueue.js   # 讓吃記憶體的圖片排隊，一次只處理一張
    │   ├── seoHtml.js       # 送出 index.html 前，依網址填入該頁的標題與描述
    │   ├── cacheControl.js  # 集中管理瀏覽器快取規則
    │   ├── ffmpeg.js        # ffmpeg 設定與 Promise 包裝（逾時、斷線時停止）
    │   ├── mediaWhitelist.js # 允許 ffmpeg 讀取的格式與編碼，名單以外一律不讀
    │   └── abortOnClose.js  # 使用者斷線時發出取消訊號
    ├── tests/               # Jest + Supertest
    ├── public/              # 前端 build 完的產物（gitignore，執行 build 才會出現）
    ├── uploads/             # formidable 暫存區（處理完自動刪除）
    └── output/              # 處理完成的檔案
```

### 圖片在哪裡處理

圖片頁先在**使用者的瀏覽器**處理（`frontend/client/src/lib/localImage.ts`，用 canvas），照片不會上傳，也不占用主機。
「全部下載」的 ZIP 也在瀏覽器打包（`lib/zip.ts`）。
App 內建的瀏覽器（Threads、Instagram…）不能下載瀏覽器產生的檔案，改用系統的分享選單存圖（`lib/saveImage.ts`）。

HEIC（iPhone 照片）：Safari 的 `<img>` 打得開；其他瀏覽器改用 libheif-js 解碼（`lib/heicDecoder.ts`，v6.9.0 起）。
解碼程式只有遇到 HEIC 才下載（JS 約 90KB、wasm 約 1.4MB，Nginx 開 gzip 後合計約 600KB），
HEIC 超過 3,000 萬像素時不解碼（跟後端 `MAX_HEIC_PIXELS` 相同）。執行 WebAssembly 需要 CSP 的 `'wasm-unsafe-eval'`（見「安全性設計」）。

PNG：瀏覽器內建只能輸出無損 PNG。「高畫質（無損）」維持無損；其他等級用 upng-js 減色（`lib/pngQuantize.ts`，v6.9.0 起），
截圖實測小 66～73%（2026/12/22）。減色版比無損版大時，自動用無損版。
v6.11.0 起減色在 Web Worker 執行（`workers/pngQuantize.worker.ts`）；開不了 Worker 的瀏覽器改回主執行緒，結果相同。

瀏覽器處理不了時（HEIC 解碼失敗、Safari 不能輸出 WebP、圖片超過裝置的畫布上限），
列表會顯示原因與「上傳處理」按鈕，**使用者按下去才會呼叫 `POST /images/process`**，不能自動改用伺服器。

品質範圍、縮小方式、像素上限這些規則，前端 `localImage.ts` 和後端 `imageService.js` 要一致，改其中一邊時要一起改。

### JPG 轉 PDF（v6.11.0；v6.11.1 加上原畫質、旋轉、貼上）

`/jpg-to-pdf` **完全在瀏覽器處理，沒有後端 API**，處理不了的圖片只顯示失敗，不會詢問上傳。流程（`lib/imagesToPdf.ts`）：

1. 準備每一頁的圖片，有兩條路：
   - **原畫質**（品質第一級，PDF 頁顯示「原畫質」；只有沒填目標大小時才有）：用 `lib/imageHeader.ts` 讀檔頭（看檔案開頭的特徵碼，不看副檔名），JPG、PNG 的原檔直接放進 PDF。EXIF 方向 3／6／8 改成「在 PDF 裡轉正」，不用重新壓縮。PNG 先讓瀏覽器解一次確認沒壞（pdf-lib 遇到壓縮資料壞掉的 PNG 會卡住不結束，2026/12/24 實測），超過 2,500 萬像素的 PNG 不放原檔
   - **重新轉成 JPEG**：其他等級、填了目標大小，以及原畫質放不了原檔的圖片（EXIF 鏡像方向 2／4／5／7、HEIC、WebP、讀不懂檔頭的檔案）。走圖片頁同一套程式（`localImage.ts`）：依 EXIF 轉正、透明補白色
2. 交給 Web Worker（`workers/pdf.worker.ts`）用 pdf-lib 組成 PDF：JPEG 原封不動放進去（`embedJpg`），PNG 無損放進去（`embedPng`，保留透明度）。原檔 pdf-lib 讀不懂時丟 `PdfEmbedError`（`lib/pdfEmbedError.ts`，訊息帶頁碼），那一頁改成重新轉 JPEG 再組一次，每頁最多換一次
3. 有填整份 PDF 的目標大小時，把目標平均分給每一頁（先扣掉 PDF 本身約 2KB＋每頁 600 bytes 的估計值），沿用「壓到指定大小」；組完還超過就把每頁額度降一點重做，最多 3 次；平均每頁不到 15KB 時直接請使用者調高目標
4. **第二輪**（v6.11.2，`refineSqueezedPages`）：第一輪用不完的空間，平均分給「畫質被額度限制住」的頁面（`localImage.ts` 回傳的 `limitedByTarget`：品質低於 90，或為了塞進目標而縮小），只重做這些頁面；新額度要比第一輪多一成以上才重做。文件、截圖這類簡單頁面不重做。按鈕顯示「調整畫質中 n／k」。實測：8 張（4 張簡單＋4 張雜訊照片）壓到 2MB，從 1.15MB 變成 1.94MB，照片從 701×935 變成 908×1210；全是照片時沒有變化（照片被縮小時，`localImage.ts` 的縮小估算本身留了較多空間，這部分沒改）

旋轉鈕：每按一次順時針 90°，只在 PDF 裡轉（`lib/pdfLayout.ts` 的 `placeImage`），不重新壓縮；頁面方向跟著轉完的圖片決定。
貼上：在頁面任何地方按 Ctrl+V（⌘+V）貼上剪貼簿裡的圖片，檔名改成 `pasted-image-編號`；剪貼簿裡是文字時不攔截，輸入框照常貼上。
`pdfEmbedError.ts` 不 import pdf-lib：主程式要用 `readEmbedFailure`，從 `pdfAssemble.ts` 匯入會把 pdf-lib（約 400KB）打進主程式。

紙張：A4（橫的圖用橫式，其他用直式，圖片等比例放進頁面並置中）或「跟圖片一樣大」（1 像素 = 0.75 pt，即 96 dpi）；邊界：無或窄（10 mm）。
一次最多 50 張（每張圖片都要留在記憶體裡）。
拆檔提醒（v6.22.0，`lib/pdfSplitHint.ts`）：填了目標大小、平均每頁分到不到 170 KB 時（目標 5MB 約 30 張以上），檔案清單上方顯示提醒，並算好建議分成幾份、每份最多幾張（平均分配：35 張 → 2 份、每份 18 張）；目標本身不到 170 KB 時改成建議調高目標。只提醒，不擋產生 PDF。
170 KB 來自 2027/1/1 實測（50 張模擬手機拍的租約照片壓到 5MB，看 9pt 小字 OCR 與肉眼比對，決策紀錄 SE-LOG-171）；租屋補助文章與 `rent-subsidy-documents` 情境卡的說法跟這個數字綁在一起。
重新轉成 JPEG 時長邊最多 3508 像素（`PDF_MAX_EDGE`，A4 用 300 dpi 列印的大小，v6.16.1）；原畫質不縮。
iPhone 16e（2400 萬像素）19 張選「標準」原本是 72.31 MB，跟原檔差不多大（2026/12/27 實測）。
`lib/localImage.ts` 的解碼與 `toBlob` 最多等 60 秒（`STEP_TIMEOUT_MS`），超過回 `TIMEOUT`：
iPhone Safari 畫布記憶體不夠時 `toBlob` 可能一直不回覆，畫面會停在「處理中」（同一個分頁先做完 166MB 的 PDF 後實測卡住 15 分鐘）。
圖片壓縮頁遇到 `TIMEOUT` 跟 `TOO_LARGE` 一樣，先問使用者要不要上傳處理。
下載：iPhone／iPad 與 App 內建瀏覽器改用系統的分享選單（iPhone 的 Safari 用一般下載會先打開 PDF 預覽，2026/12/24 實測）；
分享選單只有 https 網站才有，用 `http://192.168…` 在區域網路測試時會退回一般下載，並顯示「按分享 → 儲存到檔案」的提示。
iPhone、iPad 超過 50MB 的 PDF 用 `lib/saveImage.ts` 的 `downloadWithoutPreview`（v6.16.1，PDF 合併也是）：
Blob 類型改成 `application/octet-stream`，Safari 才會跳出「要下載…嗎？」而不是打開 PDF 預覽（165.91 MB 預覽打不開，顯示 WebKitBlobResource 錯誤 1）；
網址等 60 秒才釋放，太早釋放 iOS 也會出現同樣的錯誤。只「寫」PDF、不讀使用者的 PDF，所以用不到 pdf-lib 的 PDF 解析功能。
音樂與影片仍然由後端處理。

### PDF 合併（v6.16.0）

`/pdf-merge` **完全在瀏覽器處理，沒有後端 API**，打不開的檔案只顯示原因，不會上傳。用 **@cantoo/pdf-lib 2.11.1**（pdf-lib 有在維護的 fork，MIT），不用 JPG 轉 PDF 的 pdf-lib 1.17.1：
1.17.1 是 2021/11 的版本，而且打不開任何加密的 PDF，連「不用密碼就能打開、只限制編輯」的也不行（硬開會輸出壞檔，2026/12/27 實測）。JPG 轉 PDF 這版先不換。

流程（主執行緒 `lib/pdfMerge.ts`，Worker 裡的實際工作 `lib/pdfMergeCore.ts`、`workers/pdfMerge.worker.ts`）：

1. 加入清單時一個一個檢查：先看檔案前 1024 bytes 有沒有 `%PDF-`（不看副檔名），再送到 Worker 讀加密設定與頁數，每個檔案最多等 30 秒
2. 加密檔的規則（Robert 2026/12/27 決定）：要密碼才能打開的先不支援；只限制編輯的照檔案的權限（`/P` 第 4 位元可修改，或 R ≥ 3 時第 11 位元可組合頁面）才合併
3. 按「合併 PDF」時照清單順序用 `copyPages` 複製所有頁面，最多等 2 分鐘。頁面原封不動、不重新壓縮；書籤不保留，表單填好的內容看得到但欄位不能再改

上限：一次最多 20 個檔、合計 200MB（`MAX_MERGE_FILES`、`MAX_MERGE_TOTAL_BYTES`，照顧 iPhone 的記憶體：143MB 的 PDF 在電腦上合併就用了約 350MB）。
`lib/pdfMergeCore.ts` 會 import @cantoo/pdf-lib（約 250KB），主執行緒只能用 `import type`，否則套件會被打進主程式。
`runWorkerTask`（`lib/workerTask.ts`）v6.16.0 起可以設逾時：時間到就關掉 Worker、回 `WorkerTimeoutError`，避免壞檔讓畫面一直轉。
下載跟 JPG 轉 PDF 一樣（iPhone、App 內建瀏覽器用分享選單；超過 50MB 改一般下載）。

### PDF 轉 JPG（v6.18.0）

`/pdf-to-jpg` **完全在瀏覽器處理，沒有後端 API**，打不開的檔案只顯示原因，不會上傳。用 **pdfjs-dist 6.5.438**（Mozilla 的 PDF.js，Apache-2.0）的 **legacy build**：
一般版直接呼叫 `Map.prototype.getOrInsertComputed`、`Math.sumPrecise` 這類很新的 JavaScript 功能，舊版 iPhone 沒有就會壞掉；legacy 版自己補上，只多約 20KB（2026/12/28 評估）。

流程（`lib/pdfToJpg.ts`，頁面 `pages/PdfToJpg.tsx`）：

1. 選檔後先看前 1024 bytes 有沒有 `%PDF-`（跟 PDF 合併共用 `lib/pdfMerge.ts` 的 `looksLikePdf`），再交給 PDF.js 打開，最多等 30 秒。PDF.js 在第一次選檔時才下載（主程式約 156KB、Worker 約 395KB，gzip 後）
2. 要密碼時（`PasswordException`）顯示密碼框，使用者輸入後重新打開；密碼錯誤再顯示一次。密碼只交給瀏覽器裡的 PDF.js，不送出、不保存。只限制編輯、不用密碼就能打開的 PDF 直接轉
3. 按「轉成 JPG」時一頁一頁畫到同一個畫布、`toBlob` 存成 JPG（品質 0.9），每頁最多等 60 秒；做完一頁才檢查「停止」

規則（Robert 2026/12/28 決定）：解析度 150 dpi（預設）／300 dpi；PDF 最大 200MB（跟 PDF 合併一樣）；一次最多 200 頁。
v6.19.0 起可以選「全部」或「指定頁碼」（`lib/pageRange.ts`，例如 `1-3, 8, 201-250`）：全部 = 第 1～200 頁；
超過 200 頁的 PDF 用指定頁碼分次轉（一次選超過 200 頁會擋下並說明）。頁碼接受全形數字與符號、頓號、`~`，`5-3` 視為 `3-5`，
結果由小到大、不重複；檔名用原本的頁碼，補零到跟總頁數一樣的位數（最少 3 位）。
另外兩個保護：單張圖片最多 4096 × 4096 像素（`MAX_PAGE_PIXELS`，iOS 18 以前的 Safari 畫布上限，A3 以上的大頁面自動降低解析度）；
轉出來的圖片合計超過 500MB 就停止（`MAX_OUTPUT_BYTES`，圖片都要放在記憶體裡才能打包，300 dpi 的照片 PDF 每頁約 5MB）。

PDF.js 的資料檔由 `vite.config.ts` 的 `pdfjsAssets` 外掛在 build 時從 node_modules 複製到 `dist/assets/pdfjs-<版本>/`（開發模式直接讀 node_modules）：
`cmaps/`（沒有內嵌字型的中文 PDF 要靠它排字，2026/12/28 實測沒有它中文整段消失）、`standard_fonts/`、`wasm/`（JPEG 2000、JBIG2 解碼，含沒有 WebAssembly 時的備援 JS）、`iccs/`。
不複製 `quickjs-eval`（執行 PDF 裡的 JavaScript 用，我們只畫圖）；也不用 PDF.js 的檢視器（viewer），所以跟 `enableScripting` 有關的 CVE-2026-16633 不適用，而且 6.5.438 已經是修正後的版本。
放在 `/assets/` 底下、網址帶版本號，後端會設快取一年（`utils/cacheControl.js`）；升級 PDF.js 時網址自動改變。CSP 不用改（v6.9.0 的 `'wasm-unsafe-eval'` 已經夠用）。

下載：一頁直接下載 JPG，多頁用 `lib/zip.ts` 在瀏覽器裡打包成 ZIP（`原檔名-p001.jpg`…）。
iPhone、iPad 與 App 內建瀏覽器多一個「儲存圖片」按鈕，用分享選單一次存到照片（合計超過 50MB 時分享選單打不開，只留下載 ZIP；App 內建瀏覽器不能下載 ZIP，只留分享）。

`npm ci` 會一起裝 pdfjs-dist 的選用套件 `@napi-rs/canvas`（給 Node 用的畫布），只在前端 build 階段的映像裡，不會進最後的映像檔，網頁也不會用到。

### PDF 壓縮（v6.21.0）

`/pdf-compress` **完全在瀏覽器處理，沒有後端 API**，跟 PDF 合併一樣用 **@cantoo/pdf-lib**，不新增套件。
做法（2026/12/29 評估，Robert 選做法 A）：**只重新壓縮 PDF 裡的圖片**（縮小尺寸、重新存成 JPG），文字、線條、字型、表單、書籤、連結都不動，
壓縮後還能選取文字。不做「整頁重畫成圖片」：文字會不能選取，純文字檔反而變大（實測 40KB → 13MB）；也不在伺服器跑 Ghostscript（AGPL、要上傳）。

流程（主執行緒 `lib/pdfCompress.ts`，Worker 裡的實際工作 `lib/pdfCompressCore.ts`、`workers/pdfCompress.worker.ts`）：

1. 選檔後檢查：`%PDF-` 檔頭 → Worker 讀加密設定、頁數、可以壓縮的圖片數、有沒有數位簽章（最多等 30 秒）
2. 加密檔：要密碼才能打開的不支援；只限制編輯的要允許「修改內容」（`/P` 第 4 位元）才壓縮，
   存檔前用**同樣的權限重新加密**（開啟密碼空白、管理密碼隨機產生不保存），不然 pdf-lib 存出來會變成沒有加密、把作者的限制拿掉（2026/12/29 雲端測試發現）
3. 有數位簽章（`/FT /Sig` 有值或 `/Type /Sig`）：提醒「壓縮後簽章會失效」，勾選確認後才能壓縮（Robert 決定讓使用者自己決定）
4. 壓縮：每張圖片解碼 → OffscreenCanvas 縮小（每次最多縮一半）→ `convertToBlob` 存成 JPG；新的圖片至少小 10% 才換。
   JPG 先拿掉 EXIF（PDF 不看 EXIF 方向，瀏覽器解碼會照 EXIF 轉，留著照片會躺下來）；沒壓縮的像素支援 PNG 預測（Predictor 10～15）
5. 跳過、照原樣保留：JPEG 2000、JBIG2、CCITT、CMYK／索引色／Lab、每個顏色不是 8 位元、SMask／ImageMask／Mask／Decode、小於 20KB 的圖片、寫在頁面內容裡的小圖
6. 存檔用 `useObjectStreams: true`；壓縮後沒有變小就不給下載，請使用者用原檔

| 程度 | 圖片長邊上限 | JPG 品質 | 整頁圖換算 A4 |
|---|---|---|---|
| 高畫質（`high`） | 2400 px | 0.82 | 約 205 dpi |
| 標準（`standard`，預設） | 1800 px | 0.72 | 約 154 dpi |
| 最小（`small`） | 1300 px | 0.60 | 約 111 dpi |

上限：一次 1 個檔、最大 200MB（`MAX_COMPRESS_BYTES`）；沒壓縮的像素最多 4096 × 4096（iPhone 畫布上限）。

**壓到指定大小**（v6.24.0，`compressPdf` 傳 `targetBytes`；決策紀錄 SE-LOG-175）：頁面的「目標檔案大小」跟 JPG 轉 PDF 同一套格式（`lib/targetSize.ts`，1 KB = 1000 bytes、20KB～20MB），填了之後壓縮程度變成畫質上限。

1. 壓不到的部分（文字、字型、跳過的圖片）＝原檔大小 − 可以壓縮的圖片（`inspectPdfForCompress` 的 `fixedBytes`）；超過目標的 95% 就在按下前顯示壓不到、不讓按
2. 圖片預算＝（目標 − 壓不到的部分）× 0.95，照每張圖片縮到上限後的面積分
3. 每張圖片先用上限的設定壓；超過自己的預算就依大小比例一次推算：品質先降 0.12（最低 0.5，`TARGET_MIN_QUALITY`），還不夠再縮長邊（最少 1000 像素，`TARGET_MIN_EDGE`）。一張一輪最多編碼 2 次
4. 存檔後還超過目標，就照超出的比例降預算、只重做超過新預算的圖片，最多 3 輪（`TARGET_MAX_ROUNDS`）；每張都到底線就停
5. 最後還超過目標：`reachable = false`，頁面顯示「壓不到」、不給下載（Robert 選的，跟 JPG 轉 PDF 一樣）

原圖本來就在預算內時，新圖要小一成才換；原圖超過預算時，有變小就換。每頁分到不到 170 KB 時顯示拆檔提醒（跟 JPG 轉 PDF 共用 `lib/pdfSplitHint.ts`）。
順序是「先降品質、再縮小」：2027/1/1 雲端實測模擬租約照片 50 頁壓到 5MB，小字 OCR 76%；反過來先縮小只有 57%。
實測（Node＋sharp）：掃描 10 頁 35.9MB → 2MB 得到 1.89MB（2 輪）、→ 1MB 到底線 1.11MB 壓不到；租約照片 23／30／50 頁 → 5MB 得到 4.99／4.52／4.80MB。
`runWorkerTask` v6.21.0 起可以接收 `{ progress }`：每張圖片回報一次進度，逾時改成「多久沒有進度就放棄」（2 分鐘）。
OffscreenCanvas 在 iPhone 是 iOS 16.4 起才有，沒有的瀏覽器會顯示請更新。

### 影片轉 MP3 在哪裡處理（v6.12.0）

`/video-to-mp3` 先在**使用者的瀏覽器**處理（`lib/videoToAudio.ts` → `lib/videoToAudioCore.ts`，用 Mediabunny），影片不會上傳：

1. 讀影片的第一條音軌。沒有音軌就直接顯示「這支影片沒有聲音」
2. **M4A**：原本就是 AAC 的音軌直接取出、不重新編碼（幾乎不花時間，音質跟影片一樣）；其他編碼才重新編成 AAC
3. **MP3**：瀏覽器本身會編 MP3 就用瀏覽器的；不會的話才載入 `@mediabunny/mp3-encoder`（LAME，在 Web Worker 執行）
4. 做不到的情況：AVI、WMV、瀏覽器沒有 WebCodecs 的 `AudioDecoder`（例如 Android 的 Firefox、iOS 26 以前的 Safari），或 Mediabunny 解不開這個編碼。這時**不會自動上傳**，畫面先說明原因，使用者按下「上傳處理」才呼叫 `POST /audio/from-video`

MP3 編碼器的 Worker 檔案放在自己的網站（`vite.config.ts` 用 `mp3-encoder-worker?url` 這個別名指到套件裡的 worker 檔案），
因為 CSP 不允許 `blob:` 的 Worker。Mediabunny 放在 `videoToAudioCore.ts` 裡用一般的 `import`，再由 `videoToAudio.ts` 動態載入，
這樣打包時只會留下用得到的部分（約 131KB gzip）；MP3 編碼器另外一個檔案（約 120KB，Worker 約 113KB），用不到就不下載。

實測（雲端主機上的 Chrome，不是手機）：10 分鐘的 MP4（AAC）轉 MP3 192kbps 約 7 秒、14.4MB；轉 M4A（直接取出）不到 1 秒、9.7MB。

### 品質選項怎麼換算

圖片和影片頁的品質是 4 個等級（高畫質／標準／較小／最小），預設「標準」。
後端 API 不變，仍然收 1～100 的 `quality`，由前端 `lib/qualityLevels.ts` 換算：

| 等級 | 圖片（JPEG／WebP 品質） | MP4／MOV（H.264 CRF） | WebM（VP9 CRF） | AVI／WMV（quality） |
|---|---|---|---|---|
| 高畫質 | 90 | 19 | 24 | 90 |
| 標準 | 80 | 23（ffmpeg 預設值） | 31（Google 建議的 1080p 值） | 50 |
| 較小 | 60 | 26 | 33 | 20 |
| 最小 | 40 | 28 | 35 | 1 |

PNG 在瀏覽器處理時沒有「品質」，改成顏色數量（`getPngColors`）：高畫質＝無損（畫面顯示「高畫質（無損）」）、標準 256 色、較小 128 色、最小 64 色。
JPG 轉 PDF 頁的第一級顯示「原畫質」（`PDF_LEVEL_LABELS`），意思是放原檔，見上一節。
需要上傳處理時，後端也一樣：`format=png` 且 `quality` 90 以上輸出無損 PNG，其他交給 sharp 減色（`services/imageService.js` 的 `getOutputOptions`，`tests/imageService.test.js` 鎖住）。
⚠️ sharp 只要收到 `quality` 就會自動減色，所以無損時不能傳 `quality`。

影片的 CRF 是後端 `videoService.js` 的公式算出來的；`backend/tests/qualityLevels.test.js` 鎖住這張表，
任何一邊改了數字或公式，測試就會失敗。

### 流量統計事件（GA4）

只在 `studioerinn.com` 上送出（`lib/analytics.ts`），不送檔名或檔案內容：

| 事件 | 什麼時候送 | 參數 |
|---|---|---|
| `page_view` | 換頁（GA4 加強型評估自動送） | — |
| `scenario_apply` | 套用情境卡片的設定 | `tool`、`scenario_id`、`source`（`card` 按「套用」／`link` 從文章連結點進來） |
| `download_click` | 按下下載按鈕（不代表檔案已存好） | `tool`、`method`（`single` 單檔／`all` 全部下載／`share` 分享選單：iPhone、iPad 與 App 內建瀏覽器；超過 50MB 改一般下載，記成 `single`） |
| `convert_start` | 開始處理一個檔案 | `tool`、`output_format` |
| `convert_success` | 一個檔案處理成功 | `tool`、`output_format` |
| `convert_fail` | 一個檔案處理失敗 | `tool`、`output_format`、`fail_reason`（程式代碼，例如 `http_413`） |
| （影片轉 MP3） | 同上三個事件，`tool` = `mp3`，另有 `source`（`browser` 在瀏覽器處理／`server` 使用者同意後上傳） | `tool`、`output_format`（`mp3`／`m4a`）、`source` |
| （JPG 轉 PDF） | 一份 PDF 算一次 `convert_start`／`success`／`fail`，不是每張各一次 | `tool` = `pdf`、`output_format` = `pdf`、另有 `page_count` |
| （PDF 合併） | 一次合併算一次 `convert_start`／`success`／`fail` | `tool` = `pdf_merge`、`output_format` = `pdf`、另有 `page_count`、`file_count` |
| （PDF 轉 JPG） | 一份 PDF 算一次 `convert_start`／`success`／`fail`，不是每頁各一次；按「停止」不送 `convert_fail` | `tool` = `pdf_to_jpg`、`output_format` = `jpg`、另有 `page_count`、`dpi`、`page_selection`（`all`／`range`，v6.19.0） |
| （PDF 壓縮） | 一份 PDF 算一次 `convert_start`／`success`／`fail`（v6.21.0） | `tool` = `pdf_compress`、`output_format` = `pdf`、另有 `page_count`、`level`（`high`／`standard`／`small`）、`target_kb`（v6.24.0，目標大小，0 = 沒填）；`convert_success` 多 `reduced`（1 有變小／0 沒有）；壓不到目標時 `convert_fail` 的 `fail_reason` = `TARGET_UNREACHABLE` |
| `upload_needed` | 圖片或影片在瀏覽器處理不了，詢問要不要上傳 | `tool`、`fail_reason` |

從文章連到工具頁可以帶設定（`lib/toolLinks.ts`）：`/compress?scenario=情境id` 套用情境卡片，
`/compress?target=500KB` 填入目標檔案大小；`/video?scenario=情境id` 套用影片的情境卡片、
`/video-to-mp3?format=m4a`（或 `mp3`）選好輸出格式（v6.13.0）；`/pdf-compress?scenario=情境id`、`/pdf-compress?target=5MB`（v6.24.0）。參數不合格就忽略；SEO 只看網址路徑，不受影響。

GA4 後台已登記的自訂維度（事件範圍）：`tool`、`scenario_id`、`output_format`、`source`、`method`、`fail_reason`。
其他參數（`level`、`reduced`、`dpi`、`page_selection`）有送，但還沒登記，報表看不到；登記後才開始算、不會回補。

#### 排除自己的測試（內部人員標記，v6.21.1）

GA4 內建的「內部流量」只能用 IP 判斷，但管理者的 IP 不固定，所以改用瀏覽器標記：

1. 在自己的每個瀏覽器（電腦、手機、常用的 App 內建瀏覽器）各打開一次 `https://studioerinn.com/?internal=1`。
   網站會在這個瀏覽器的 localStorage 存 `studioerinn-internal`，並把 `internal` 從網址拿掉
2. 之後這個瀏覽器送 GA4 時多帶 `traffic_type=internal`（`lib/analytics.ts` 的 `readInternalFlag`）。
   寫法是 `gtag("set", { traffic_type: "internal" })`，**一定要排在 `gtag("js")` 前面**；
   放在 `config` 的參數裡 gtag.js 不會送出（aws-v6.21.1 的寫法，2026/12/30 實測 collect 沒有 `tt`，v6.21.2 修正）
3. GA4「資料篩選器 → Internal Traffic」比對 `traffic_type` = `internal`，狀態維持**測試中**：資料照收，
   看報表時用「測試資料篩選器名稱」維度把自己濾掉。改成「有效」後被排除的資料救不回來，不要隨便改
4. `?internal=0` 拿掉標記；無痕視窗、清除網站資料後標記就不在了，要再開一次

確認有沒有生效：電腦版開發者工具 Network 搜尋 `collect`，網址裡有 `tt=internal`；或隔天在 GA4 探索加「測試資料篩選器名稱」維度。
一般訪客的網址不會帶這個參數，對他們沒有任何改變（所以隱私權政策不需要另外寫）。

### 要改網站內容時

內容都放在 `frontend/client/src/lib/` 的資料檔，通常只要加一筆資料，不用動元件：

| 想做的事 | 改哪個檔案 |
|---|---|
| 寫一篇部落格文章 | `blog.ts`（路由與 sitemap 會自動跟上） |
| 新增或修改常見情境、常見問題 | `scenarios.ts` |
| 頁面的標題與描述（SEO） | `seo.ts`；新增頁面時一定要加，否則正式環境會回 404 |
| 導覽列與頁尾連結 | `content.ts` |
| 更新日誌（只寫使用者看得到的改變） | `changelog.ts`（頁面直接顯示最新 5 筆，較早的依大版號收在「查看較早的更新」裡，v6.11.2 起） |

## 環境變數說明（backend/.env）

```
PORT=3001                  # 伺服器埠號，前端跟 API 都是這個 port
UPLOAD_DIR=./uploads       # 上傳暫存目錄
OUTPUT_DIR=./output        # 處理結果目錄
MAX_IMAGE_SIZE_MB=20       # 圖片單檔上限（MB）
MAX_AUDIO_SIZE_MB=300      # 音樂單檔上限（MB）
MAX_VIDEO_SIZE_MB=200      # 影片單檔上限（MB）
CONVERT_LIMIT_PER_HOUR=20  # 每個 IP 每小時最多轉檔次數
MAX_CONCURRENT_JOBS=2      # 全站同時最多幾個轉檔
ZIP_LIMIT_PER_HOUR=30      # 每個 IP 每小時最多按幾次「全部下載」（跟轉檔次數分開計算）
WEBM_MAX_DURATION_SEC=60   # 轉成 WebM 的影片長度上限（秒），VP9 編碼很慢
WEBM_MAX_WIDTH=1280        # 轉成 WebM 時的輸出寬度上限（px）
VIDEO_AUDIO_MAX_DURATION_SEC=7200 # 影片轉音訊備援（/audio/from-video）的影片長度上限（秒），預設 2 小時
TRUST_PROXY=0              # 前面有幾層反向代理；本機 0，EC2 前面有 Nginx 時改 1
FILE_RETENTION_MINUTES=60  # 轉檔結果與暫存檔保留多久（分鐘）
CLEANUP_INTERVAL_MINUTES=30 # 多久檢查一次過期檔案（分鐘）
```

這個專案**沒有任何密碼或金鑰**，`.env` 裡全部都是設定值。
`TRUST_PROXY` 設成 1 時，port 3001 絕對不能讓外部直接連到，否則可以偽造 `X-Forwarded-For` 繞過限流。

寫在程式碼裡、刻意**不**放進 `.env` 的設定：

| 設定 | 位置 | 為什麼不放 .env |
|---|---|---|
| 圖片像素上限 5,000 萬、HEIC 3,000 萬 | `services/imageService.js` | 防圖片炸彈的安全底線，不應該被隨手調高；HEIC 解碼特別吃記憶體，所以更低 |
| HEIC 與超過 2,500 萬像素的圖片一次只處理一張 | `services/imageService.js` | 同時處理兩張會超過容器的記憶體上限 |
| 目標檔案大小：20 KB～20 MB、長邊 5000、品質 50～90 | `services/imageService.js` | 跟搜尋品質的演算法綁在一起，調整時要重新量測時間與記憶體 |
| 允許的圖片解析器（JPEG / PNG / WebP） | `services/imageService.js` | 同上，開放其他格式要改程式並補測試 |
| 轉檔逾時（音樂 90 秒、影片 10 分鐘、影片轉音訊 5 分鐘） | `services/*Service.js` | 跟 ffmpeg 參數綁在一起，調整時要一起檢查編碼設定 |
| rate limit 時間窗 1 小時 | `middlewares/convertLimiter.js`、`zipLimiter.js` | 錯誤訊息寫的就是「一小時後再試」 |
| 全部下載：一次最多 50 個檔案、下載票 5 分鐘有效、最多 500 張 | `services/zipService.js` | 防濫用的安全底線 |

## API

### 成功回應格式

所有成功回應都使用 `{ status: "success", data: {...} }`，`data` 內的欄位一律 snake_case。
三種轉檔的預覽網址欄位名稱不同：`image_url`、`audio_url`、`video_url`，另外都有 `download_url`。
網址是相對路徑（`/downloads/...`）：前後端同網域，瀏覽器會自動補上網域；
不用 Host 標頭組完整網址，因為 Host 可以被偽造。

### 錯誤回應格式

所有錯誤（400、404、413、429、500、503）都使用相同格式：

```json
{
  "status": "failed",
  "message": "品質請輸入 1 到 100"
}
```

下方各 API 的「常見錯誤」表格列的就是 `message` 的內容。

| 情境 | 狀態碼 | 錯誤訊息 |
|---|---|---|
| 同一個 IP 超過每小時轉檔次數 | 429 | 轉檔次數太多，請一小時後再試 |
| 同時轉檔數已滿 | 503 | 目前轉檔人數較多，請稍後再試 |
| 下載的檔案不存在或已被清理 | 404 | 檔案不存在或已過期，請重新轉檔 |
| 呼叫不存在的 API | 404 | 無此路由 |

## 測試

```bash
npm test
```

使用 Jest + Supertest，測試素材會在執行時自動產生，不需要額外準備檔案。

### GET /health

確認整體服務是否正常啟動。

```bash
curl http://localhost:3001/health
```

回應：

```json
{
  "status": "success",
  "data": {
    "service": "media-converter",
    "resources": ["images", "audio", "videos"]
  }
}
```

各資源也各自提供獨立的健康檢查：`GET /images/health`、`GET /audio/health`、`GET /videos/health`，
回應 `{ "status": "success", "data": { "service": "...", "max_file_size_mb": 5 } }`。

---

### POST /images/process

上傳圖片並進行壓縮或轉檔，使用 `multipart/form-data`。

| 欄位 | 類型 | 必填 | 說明 |
|---|---|---|---|
| `image` | file | ✅ | 上傳的圖片（支援 JPG / PNG / WebP / HEIC / HEIF，限 20MB） |
| `format` | string | ❌ | 輸出格式，預設 `webp`，可選 `jpeg` / `png` |
| `quality` | number | ❌ | 壓縮品質 1-100，預設 `80`。`png` 時 90 以上輸出無損，其他會減色 |
| `maxWidth` | number | ❌ | 最大寬度（px），原圖較小時不會放大 |
| `targetSizeKB` | number | ❌ | 目標檔案大小（KB，20～20000 的整數，1 KB = 1000 bytes）。有填時輸出固定為 JPEG，忽略 `quality` |

手機直拍的照片會依 EXIF 方向自動轉正。

**壓到指定大小（`targetSizeKB`）怎麼運作：** 長邊先縮到 5000 像素以內 → 用二分搜尋找出不超過目標的最高品質（50～90，最多試 6 次）
→ 品質 50 仍太大時，等比例縮小尺寸再重新搜尋。成功時 `data` 會多三個欄位：
`quality_used`（實際品質）、`output_width`、`output_height`（輸出尺寸）。

```bash
curl -X POST http://localhost:3001/images/process \
  -F "image=@你的圖片.jpg" \
  -F "targetSizeKB=5000"
```

**測試一條主流程（curl）：**

```bash
curl -X POST http://localhost:3001/images/process \
  -F "image=@你的圖片.jpg" \
  -F "format=webp" \
  -F "quality=70"
```

成功回應範例：

```json
{
  "status": "success",
  "data": {
    "filename": "1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.webp",
    "original_size": 204800,
    "output_size": 61440,
    "saved_percent": 70.0,
    "format": "webp",
    "image_url": "/downloads/1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.webp",
    "download_url": "/downloads/1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.webp"
  }
}
```

`saved_percent` 公式：`(1 - 處理後大小 / 原始大小) * 100`

**常見錯誤**

| 情境 | 狀態碼 | 錯誤訊息 |
|---|---|---|
| 沒有上傳圖片 | 400 | 請上傳圖片 |
| 上傳非圖片格式 | 400 | 只支援圖片檔案 |
| 實際內容不是 JPEG / PNG / WebP / HEIC（例如偽裝成 PNG 的 SVG、AVIF） | 400 | 無法辨識的圖片內容，請確認檔案沒有損壞 |
| 檔案超過上限 | 413 | 圖片太大，請上傳較小的檔案 |
| quality 超出 1-100 | 400 | 品質請輸入 1 到 100 |
| maxWidth 非正整數（含小數） | 400 | maxWidth 必須是正整數 |
| targetSizeKB 不是 20～20000 的整數 | 400 | 目標檔案大小請輸入 20 KB 到 20 MB（20000 KB）之間的整數 |
| 指定 targetSizeKB，format 卻不是 jpeg | 400 | 指定目標檔案大小時，輸出格式只支援 JPEG |
| 怎麼縮都壓不到指定大小 | 400 | 這張圖片壓不到指定的大小，請把目標檔案大小調高一點 |
| 圖片解析度超過 5,000 萬像素（HEIC 是 3,000 萬） | 413 | 圖片解析度太大，請上傳較小的圖片 |
| 圖片處理失敗 | 500 | 圖片處理失敗，請稍後再試 |

---

### POST /audio/process

上傳音樂並進行轉檔，使用 `multipart/form-data`。

| 欄位 | 類型 | 必填 | 說明 |
|---|---|---|---|
| `audio` | file | ✅ | 上傳的音樂（支援 FLAC / MP3 / AAC / M4A / ALAC / WAV，限 300MB） |
| `format` | string | ❌ | 輸出格式，預設 `aac`，可選 `mp3` / `alac` / `wav` / `flac` |
| `quality` | number | ❌ | 品質 1-100，預設 `80`；只影響 `mp3`/`aac`（位元率）與 `flac`（壓縮率） |
| `sampleRate` | number | ❌ | 取樣率（Hz），只能降頻，不會做無意義的升頻 |

**測試一條主流程（curl）：**

```bash
curl -X POST http://localhost:3001/audio/process \
  -F "audio=@你的音樂.flac" \
  -F "format=mp3" \
  -F "quality=80"
```

成功回應範例：

```json
{
  "status": "success",
  "data": {
    "filename": "1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.mp3",
    "original_size": 30485760,
    "output_size": 6291456,
    "saved_percent": 79.4,
    "format": "mp3",
    "audio_url": "/downloads/1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.mp3",
    "download_url": "/downloads/1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.mp3",
    "apple_music_compatible": true,
    "quality_note": "位元率約 272kbps",
    "sample_rate_applied": null
  }
}
```

`saved_percent` 公式：`(1 - 處理後大小 / 原始大小) * 100`；`alac`/`wav`/`flac` 為無損格式，轉檔後檔案也可能變大（`saved_percent` 為負數）。

**常見錯誤**

| 情境 | 狀態碼 | 錯誤訊息 |
|---|---|---|
| 沒有上傳音樂 | 400 | 請上傳音樂檔案 |
| 上傳非支援格式 | 400 | 只支援音樂檔案（FLAC / MP3 / AAC / ALAC / WAV） |
| 檔案超過上限 | 413 | 音樂檔案太大，請上傳較小的檔案 |
| quality 超出 1-100 | 400 | 品質請輸入 1 到 100 |
| sampleRate 非正整數 | 400 | sampleRate 必須是正整數（例如 44100 或 48000） |
| 實際內容不是支援的音樂（ffprobe 白名單，例如偽裝的 HLS 播放清單） | 400 | 無法辨識的音樂內容，請確認檔案沒有損壞 |
| 音樂處理失敗 | 500 | 音樂轉檔失敗，請稍後再試 |

---

### POST /audio/from-video（影片轉音訊，備援）

網站的「影片轉 MP3」平常在瀏覽器處理，只有瀏覽器做不到、使用者也同意上傳時才會呼叫這支 API。
上傳的是影片，所以格式與大小上限跟 `/videos/process` 一樣；每次呼叫跟其他轉檔一樣，算進每小時次數與同時轉檔數。

| 欄位 | 類型 | 必填 | 說明 |
|---|---|---|---|
| `video` | file | ✅ | 上傳的影片（支援 MP4 / MOV / WebM / AVI / MKV / WMV，大小上限同影片） |
| `format` | string | ❌ | 輸出格式，預設 `mp3`，可選 `m4a` |
| `quality` | number | ❌ | 品質 1-100，預設 `80`，換算成位元率的方式跟 `/audio/process` 的 mp3／aac 一樣 |

只取影片的第一條音軌。輸出 `m4a` 而且原本就是 AAC 時，直接取出、不重新編碼，`quality` 不會用到。

影片長度上限 2 小時（`VIDEO_AUDIO_MAX_DURATION_SEC`）：轉檔前先用 ffprobe 讀到的長度檢查，超過就直接回 400，不佔用 CPU；
讀不到長度時照常轉檔，交給逾時保護（每支 5 分鐘）。2 小時是依 10 分鐘影片轉 MP3 約 6 秒（雲端 Intel 主機實測）推算、
再留給 t4g（ARM）的餘裕，部署後要在 EC2 上實測一支約 2 小時的影片。

```bash
curl -X POST http://localhost:3001/audio/from-video \
  -F "video=@你的影片.mp4" \
  -F "format=mp3" \
  -F "quality=80"
```

成功回應跟 `/audio/process` 相同，另外多一個 `audio_copied`（`true` 代表直接取出原本的音軌，沒有重新編碼）。

**常見錯誤**

| 情境 | 狀態碼 | 錯誤訊息 |
|---|---|---|
| 沒有上傳影片 | 400 | 請上傳影片 |
| 上傳非影片格式 | 400 | 只支援影片檔案（MP4 / MOV / WebM / AVI / MKV / WMV） |
| format 不是 mp3／m4a | 400 | 不支援的格式 "…"，可用格式：mp3, m4a |
| quality 超出 1-100 | 400 | 品質請輸入 1 到 100 |
| 實際內容不是支援的影片 | 400 | 無法辨識的影片內容，請確認檔案沒有損壞 |
| 影片沒有聲音 | 400 | 這支影片沒有聲音，無法轉成音訊 |
| 影片超過長度上限 | 400 | 這支影片太長（上限 2 小時），請先剪短再上傳 |
| 轉檔失敗 | 500 | 影片轉音訊失敗，請稍後再試 |

---

### POST /videos/process

上傳影片並進行壓縮或轉檔，使用 `multipart/form-data`。

| 欄位 | 類型 | 必填 | 說明 |
|---|---|---|---|
| `video` | file | ✅ | 上傳的影片（支援 MP4 / MOV / WebM / AVI / MKV / WMV，限 200MB） |
| `format` | string | ❌ | 輸出格式，預設 `mp4`，可選 `webm` / `mov` / `avi` / `wmv` / `gif` |
| `quality` | number | ❌ | 壓縮品質 1-100，預設 `80`。網站上的 4 個等級會換算成這個數字（見「品質選項怎麼換算」） |
| `maxWidth` | number | ❌ | 最大寬度（px），原影片較窄時不會放大 |
| `targetSizeKB` | number | ❌ | 壓到多少 KB 以下（500～200000，1 KB = 1000 bytes），只支援 `mp4`。有填時忽略 `quality` |
| `startSec` | number | ❌ | 只用於 `gif`：從第幾秒開始，預設 `0`，可以有小數 |
| `durationSec` | number | ❌ | 只用於 `gif`：取幾秒，預設 `5`，1～10 秒 |

**測試一條主流程（curl）：**

```bash
curl -X POST http://localhost:3001/videos/process \
  -F "video=@你的影片.mov" \
  -F "format=mp4" \
  -F "quality=75"
```

成功回應範例：

```json
{
  "status": "success",
  "data": {
    "filename": "1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.mp4",
    "original_size": 104857600,
    "output_size": 41943040,
    "saved_percent": 60.0,
    "format": "mp4",
    "video_url": "/downloads/1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.mp4",
    "download_url": "/downloads/1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.mp4",
    "quality_note": "CRF 21（固定品質模式，位元率依畫面內容自動調整）"
  }
}
```

`saved_percent` 公式：`(1 - 處理後大小 / 原始大小) * 100`。`mp4`/`webm`/`mov` 使用 CRF 固定品質模式；`avi`/`wmv` 為相容性優先的舊編碼，改用位元率控制畫質，同畫質下檔案會較大。單次轉檔逾時保護為 10 分鐘。

**壓到指定大小（`targetSizeKB`）**：計算在 `services/videoTargetPlan.js`，由目標大小和影片長度倒推位元率，
位元率不夠時依序縮小解析度，超過 30fps 的影片降到 30fps。編碼用 CRF 加上位元率上限（`-maxrate`），只做一次就會小於目標；
少數超過時調低重做，最多 3 次。成功回應會多 `output_width`、`output_height`、`source_width`、`source_height`。

**WebM 的額外限制**：VP9 編碼很慢（2 vCPU 實測，同一段 10 秒 1080p 影片：MP4 約 4 秒、WebM 原本約 67 秒）。
因此轉 WebM 時：影片長度上限 60 秒（`WEBM_MAX_DURATION_SEC`），輸出寬度自動縮到 1280px 以內（`WEBM_MAX_WIDTH`），
並開啟 VP9 的快速模式與多執行緒（`-deadline good -cpu-used 5 -row-mt 1`），同一段影片降到約 20 秒。

**轉成 GIF（v6.12.0）**：GIF 檔案很大，所以只取影片的一小段：從 `startSec` 開始取 `durationSec` 秒（超過影片結尾時取到結尾為止），
每秒 12 張、寬度最多 480px（`maxWidth` 較小時用 `maxWidth`），沒有聲音、無限循環播放。
用 ffmpeg 的 `palettegen` 先找出這一段最適合的 256 色，再用 `paletteuse`（bayer 抖色）上色。
`GET /videos/health` 會多回 `gif_max_duration_sec`（10）與 `gif_max_width`（480）。

**常見錯誤**

| 情境 | 狀態碼 | 錯誤訊息 |
|---|---|---|
| 沒有上傳影片 | 400 | 請上傳影片 |
| 上傳非影片格式 | 400 | 只支援影片檔案 |
| 檔案超過上限 | 413 | 影片太大，請上傳較小的檔案 |
| quality 超出 1-100 | 400 | 品質請輸入 1 到 100 |
| maxWidth 非正整數（含小數） | 400 | maxWidth 必須是正整數 |
| 實際內容不是支援的影片（ffprobe 白名單，例如偽裝的 HLS 播放清單、只有音軌的檔案） | 400 | 無法辨識的影片內容，請確認檔案沒有損壞 |
| 轉成 WebM 但影片超過長度上限 | 400 | 轉成 WebM 的影片長度請在 60 秒以內，較長的影片建議轉成 MP4 |
| targetSizeKB 不是 500～200000 的整數 | 400 | 目標檔案大小請輸入 0.5 MB 到 200 MB 之間 |
| 指定目標大小但格式不是 mp4 | 400 | 指定目標檔案大小時，輸出格式只支援 MP4 |
| 影片太長，壓不到指定大小 | 400 | 這支影片太長，至少要 … MB 才看得清楚，請把目標檔案大小調高，或先把影片剪短 |
| 讀不到影片長度 | 400 | 讀不到這支影片的長度，沒辦法壓到指定大小，請改用「壓縮品質」 |
| 轉成 GIF，startSec 不是 0 以上的數字 | 400 | 開始時間請輸入 0 以上的秒數 |
| 轉成 GIF，durationSec 不是 1～10 | 400 | GIF 長度請輸入 1 到 10 秒 |
| 轉成 GIF，startSec 超過影片長度 | 400 | 開始時間超過影片長度（這支影片約 … 秒），請改小一點 |
| 影片處理失敗 | 500 | 影片處理失敗，請稍後再試 |

### POST /downloads/zip、GET /downloads/zip/:token（全部下載）

把多個轉檔結果打包成一個 ZIP。分成兩步：

```
① POST /downloads/zip   前端送出清單 → 後端檢查檔案都還在 → 回傳 5 分鐘有效的下載網址
② GET  /downloads/zip/… 瀏覽器用一般的下載方式取得 ZIP（邊打包邊傳送）
```

為什麼不用一支 GET 把清單放在網址上：中文檔名編碼後一個字變 9 個字元，Nginx 預設網址上限 8KB，十幾個長檔名就會被擋；
而且瀏覽器「下載」失敗時前端拿不到錯誤訊息。先 POST 檢查，錯誤可以用 toast 顯示中文訊息。

**Request body（① POST）**

```json
{
  "files": [
    { "filename": "1719999999999-3f7a9c2e5b1d4f6a8c0e2b4d6f8a1c3e.webp", "name": "旅行照片-compressed.webp" },
    { "filename": "1719999999999-8b2d4f6a8c0e2b4d6f8a1c3e3f7a9c2e.webp", "name": "貓咪-compressed.webp" }
  ]
}
```

`filename` 是轉檔 API 回傳的 `filename`；`name` 是 ZIP 裡要顯示的檔名。

**成功回應（201）**

```json
{
  "status": "success",
  "data": {
    "download_url": "/downloads/zip/9f1c3e5a7b2d4f6a8c0e2b4d6f8a1c3e",
    "file_count": 2,
    "total_size": 123456
  }
}
```

② GET 回傳 `application/zip`，檔名例如 `studioerinn-20261127-153045.zip`（台灣時間），附 `Content-Length`，瀏覽器會顯示下載進度。

| 設計 | 為什麼 |
|---|---|
| 只裝箱不壓縮（store） | webp、mp3、mp4 本身已壓縮，再壓幾乎不會變小，只會吃掉轉檔要用的 CPU |
| 邊讀邊傳（串流） | 不在硬碟或記憶體先組出完整 ZIP，幾 GB 的 ZIP 也只用很少記憶體 |
| `filename` 只接受轉檔產生的格式 | 不可能含 `/`、`..`，無法讀到 output/ 以外的檔案（路徑穿越） |
| `name` 過濾 `/ \ : * ? " < > \|` 與開頭的 `.` | ZIP 裡的 `/` 代表資料夾，不過濾的話解壓縮時可能寫到別的資料夾（Zip Slip） |
| 副檔名一定跟實際內容一致 | 取名 `virus.exe` 會變成 `virus.exe.webp` |
| 重複檔名自動編號 | `photo.webp`、`photo (2).webp`，不分大小寫比對，解壓縮時不會互相覆蓋 |
| 同一個檔案不能出現兩次 | 防止用一個檔案重複 50 次放大流量 |
| 中途讀檔失敗就切斷連線 | 不能讓瀏覽器存下一個看起來完整、其實壞掉的 ZIP |

**常見錯誤**

| 情境 | 狀態碼 | 錯誤訊息 |
|---|---|---|
| 沒有清單或是空清單 | 400 | 請選擇要下載的檔案 |
| 超過 50 個檔案 | 400 | 一次最多打包 50 個檔案 |
| 檔名格式不對（例如 `../package.json`）、同一個檔案出現兩次 | 400 | 下載清單格式不正確 |
| 檔案已過期被清掉 | 404 | 檔案不存在或已過期，請重新轉檔 |
| 下載網址不存在或超過 5 分鐘 | 404 | 下載連結已失效，請重新點選全部下載 |
| 同一個 IP 一小時超過 `ZIP_LIMIT_PER_HOUR` 次 | 429 | 打包下載次數太多，請一小時後再試 |
| 同時未過期的下載票超過 500 張 | 503 | 目前下載人數較多，請稍後再試 |

## 用 Docker 執行

在**專案根目錄**執行（Dockerfile 在根目錄，建置時會同時讀到 `frontend/` 和 `backend/`）：

```bash
docker compose up --build -d   # 建置映像檔並在背景啟動
docker compose ps              # STATUS 出現 (healthy) 代表健康檢查通過
docker compose logs -f app     # 看 log
docker compose down            # 停止
```

啟動後開 `http://localhost:3001`。環境變數會讀 `backend/.env`（沒有也能啟動，使用預設值）。

映像檔的設計：

| 項目 | 做法 | 為什麼 |
|---|---|---|
| 基礎映像檔 | `node:24-trixie-slim` | 與開發、CI 同為 Node 24；sharp 在 glibc 環境最穩定；Debian 13 的 ffmpeg 有安全團隊持續修補 |
| 多階段建置 | 前端打包、執行環境分開 | vite 等開發工具不進最後的映像檔 |
| ffmpeg / ffprobe | Debian 官方套件，`backend/scripts/installFfmpeg.sh` 安裝並檢查最低版本（7.1.6） | 每次發版都重新安裝，自動拿到最新的安全性修正；版本太舊會建置失敗 |
| 執行身分 | 非 root 的 `node`（uid 1000） | 程式碼由 root 擁有，node 只能讀，被入侵也改不了程式 |
| 唯讀檔案系統 | `read_only: true`，只有 uploads、output、/tmp 可寫 | 被入侵時無法在容器裡寫入惡意檔案 |
| 權限 | `cap_drop: ALL`、`no-new-privileges` | 轉檔不需要任何 Linux 特殊權限 |
| port | `127.0.0.1:3001` | 只有本機能連，外部一律經過 Nginx |
| 資源限制 | 記憶體 1.5GB、2 CPU | t3.small 留空間給系統與 Nginx |
| 優雅關閉 | `init: true` + `bin/www.js` 處理 SIGTERM | Node 是 PID 1 時會忽略 SIGTERM，docker stop 要等 10 秒被強制砍掉 |
| log | 每檔 10MB、保留 3 個 | 避免 log 塞滿硬碟 |

## Nginx 反向代理

設定檔：`deploy/nginx/studioerinn.conf`（以 aws-livefit-final 的 `livefit.conf` 為基礎）。
EC2 上的 Nginx 直接裝在主機上（方便用 Certbot 申請 HTTPS），本機用 compose 的 `nginx` 服務測試，**兩邊用同一份設定**。

```
使用者 ──▶ Nginx（80 / 443）──▶ 容器（127.0.0.1:3001）
```

本機測試：

```bash
docker compose --profile nginx up --build -d --force-recreate   # 開 http://localhost:8080
docker compose --profile nginx down
```

> ⚠️ 一定要加 `--force-recreate`：本機的 nginx 容器借用 app 容器的網路（設定檔才能跟 EC2 共用），
> app 單獨被重新建立時，nginx 會連不上。

| 設定 | 值 | 為什麼 |
|---|---|---|
| `client_max_body_size` | 300m | 參考專案只傳照片設 3m；這裡要容納最大的音樂檔。超過時 Nginx 直接回 413 |
| `proxy_read_timeout` | 660s | Nginx 預設 60 秒，實測 55 秒影片轉 WebM 要 115 秒，預設值會在第 60 秒回 504 |
| `X-Forwarded-For` | 覆寫成 `$remote_addr` | 丟掉使用者自己填的值，搭配後端 `TRUST_PROXY=1`，偽造 IP 繞不過限流 |
| `limit_req` / `limit_conn` | 每 IP 每秒 20 個、同時 10 條連線 | 大量請求在 Nginx 就擋掉，不會進到 Node |
| `/downloads/` 的 `proxy_max_temp_file_size 0` | 不寫硬碟暫存 | Nginx 預設會把回應先寫進暫存檔（每個請求最多 1GB），實測一條慢速連線 4 秒寫了 26MB；設 0 後實測 0MB |
| `/downloads/` 的 `limit_rate_after` / `limit_rate` | 前 20MB 全速，之後每條連線 3MB/s | 一個人狂下載不會佔滿 EC2 頻寬。實測 50MB 的 ZIP 約 9 秒。⚠️ 不能用 `proxy_buffering off`，實測會讓限速失效 |
| `/downloads/` 的 `limit_conn` | 每 IP 同時 4 個下載 | 第 5 個回 429 |
| `error_page` | 413 / 429 / 502～504 回傳 JSON | 跟後端相同的 `{ status, message }`，前端才能顯示中文錯誤訊息 |
| `server_tokens off` | — | 回應標頭不顯示 Nginx 版本 |
| `gzip` | JS、CSS、JSON、SVG、WebAssembly | 實測首頁 JS 從 354KB 降到 126KB；HEIC 解碼用的 wasm 從 1.4MB 降到約 570KB（v6.9.0 加 `application/wasm`，2026/12/22 線上實測 569KB） |

## 安全性設計

- **CSP**：腳本只允許自己網站與 Google Analytics（`script-src 'self' 'wasm-unsafe-eval' https://*.googletagmanager.com`），不開放行內腳本；樣式額外允許 Google Fonts 與前端套件動態插入的行內樣式。
  `'wasm-unsafe-eval'`（v6.9.0）只開放 WebAssembly 編譯，給瀏覽器解碼 HEIC 用，不會開放 JavaScript 的 `eval()`（`'unsafe-eval'` 沒有開）。
  `tests/media.test.js` 一字不差鎖住 `script-src`，並反向檢查 `'unsafe-eval'`、`'unsafe-inline'` 不能出現在腳本來源
- **檔案內容檢查**：圖片看檔頭特徵碼、音樂與影片用 ffprobe，不相信副檔名和 mimetype；
  sharp 在程式層級停用 JPEG / PNG / WebP 以外的解析器（`sharp.block`）
- **影音編碼白名單**：ffmpeg 與 ffprobe 只能啟動常見的解碼器（`utils/mediaWhitelist.js`），
  冷門解碼器即使有漏洞也不會被執行；同時限制只能讀本機檔案，不能連到外部網址
- **下載網址**：檔名含 16 bytes 亂數，知道網址才能下載，無法猜到別人的檔案；全部下載的下載票同樣是 16 bytes 亂數
- **全部下載**：檔名白名單防路徑穿越、ZIP 內檔名過濾防 Zip Slip（見上方 API 說明）
- **防濫用**：單檔上限、每 IP 每小時次數、全站同時轉檔數、斷線即停止 ffmpeg、圖片炸彈防護

## 第三方授權

前端的 libheif-js（包含 libheif、libde265）是 **LGPL-3.0**。網站會把它傳到使用者的瀏覽器執行，所以：

- 保持獨立檔案、遇到 HEIC 才動態載入，沒有修改它的程式（使用者可以換掉這個元件）
- 授權全文與原始碼位置放在 `frontend/client/public/licenses/libheif-js.txt`（網址 `/licenses/libheif-js.txt`），免責聲明頁有連結
- 升級 libheif-js 時，要同步更新這個檔案裡的版本號

影片轉 MP3 用的 mediabunny 是 **MPL-2.0**，`@mediabunny/mp3-encoder` 裡的 LAME 是 **LGPL**。做法跟 libheif-js 一樣：

- 沒有修改這兩個套件；MP3 編碼器是獨立的檔案（Worker），瀏覽器本身不會編 MP3 時才載入
- 授權全文與原始碼位置放在 `frontend/client/public/licenses/mediabunny-lame.txt`（網址 `/licenses/mediabunny-lame.txt`），免責聲明頁有連結
- 升級這兩個套件時，要同步更新這個檔案裡的版本號

PDF 轉 JPG 用的 PDF.js 是 **Apache-2.0**，要附上授權全文；它附帶的 cmaps（Adobe，BSD-3-Clause）、標準字型（Foxit：BSD 類；Liberation：GPL-2.0 加字型例外）、
JBIG2／JPEG 2000 解碼器（BSD）、qcms（MIT）各自的授權檔，build 時跟著複製到 `/assets/pdfjs-<版本>/` 底下：

- 授權全文與每個元件的授權檔位置放在 `frontend/client/public/licenses/pdfjs.txt`（網址 `/licenses/pdfjs.txt`），免責聲明頁有連結
- 升級 pdfjs-dist 時，要同步更新這個檔案裡的版本號與 `/assets/pdfjs-<版本>/` 路徑

其他前端套件（upng-js、pdf-lib、@cantoo/pdf-lib〔PDF 合併 v6.16.0、PDF 壓縮 v6.21.0〕、pako 等）是 MIT 授權。後端的 heic-decode 也用 libheif-js，但只在伺服器執行、不會傳給使用者。

## 部署到正式環境時

1. 伺服器需要能跑長駐 Node process 的平台（AWS EC2、Render、Railway、Fly.io 等），
   因為要跑 ffmpeg/sharp，不適合純 Serverless 函式
2. 部署前記得跑過一次 `npm start`（或至少 `npm run build`），確保 `backend/public/` 裡有最新的前端
3. 上傳/輸出目錄（`backend/uploads/`、`backend/output/`）目前是本地檔案系統，正式環境建議改用物件儲存
   （S3/R2 等），因為大部分 PaaS 平台重新部署時會清空本地檔案
