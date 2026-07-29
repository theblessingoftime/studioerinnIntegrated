# StudioErinn — 圖片 / 音樂 / 影片轉檔工具

使用者上傳圖片、音樂或影片，選擇要壓縮或轉成指定格式，系統處理後回傳新檔案，並顯示原始大小、處理後大小與節省比例，提供預覽與下載連結。前端與轉檔 API 由同一個 Express 伺服器提供，單一 process、單一 port 即可運作。

## 技術棧

- Node.js + Express — API server
- formidable — 接收檔案上傳
- sharp — 圖片壓縮、縮放、轉檔
- heic-convert — HEIC/HEIF 圖片解碼
- fluent-ffmpeg + ffmpeg-static + ffprobe-static — 音樂、影片轉檔
- dotenv — 管理環境變數
- cors — 跨網域請求支援
- Vite + React — 前端介面

## 安裝

```bash
npm run install:all
```

> ⚠️ 請用 `npm run install:all`，不要單純 `npm install`。單純 `npm install` 只會裝到
> 根目錄的後端依賴，不會進到 `frontend/` 裝前端依賴（vite 等），`npm start` 會在
> build 前端那一步失敗（`vite: command not found`）。

## 啟動

```bash
# 一般模式（自動先 build 前端，再啟動伺服器）
npm start

# 開發模式（分頁 1：API，改 routes/ 自動重啟）
npm run dev

# 開發模式（分頁 2：前端 dev server，熱更新）
npm run dev:frontend
```

啟動後開瀏覽器輸入 `http://localhost:3001`。

> ⚠️ 請直接在網址列輸入，不要用「開啟檔案」的方式打開 `index.html`，否則前端會找不到後端 API。

開發模式下前端在 5173、API 在 3001，需要在 `frontend/.env` 打開
`VITE_MEDIA_API_URL=http://localhost:3001`（`.env.example` 已寫好、註解掉了）。

## 專案結構

```
studioerinn/
├── server.js           # 啟動伺服器
├── app.js              # 組裝 middleware 與路由
├── routes/
│   ├── images.js        # 圖片上傳、壓縮、轉檔的路由與邏輯
│   ├── audio.js         # 音樂上傳、轉檔的路由與邏輯
│   └── videos.js        # 影片上傳、壓縮、轉檔的路由與邏輯
├── public/              # 前端 build 完的產物（gitignore，執行 build 才會出現）
├── uploads/             # formidable 暫存區（處理完自動刪除）
├── output/              # 處理完成的檔案
├── frontend/             # 前端原始碼（Vite + React），build 後輸出到 public/
└── .env
```

## 環境變數說明（.env）

```
PORT=3001                  # 伺服器埠號，前端跟 API 都是這個 port
UPLOAD_DIR=./uploads       # 上傳暫存目錄
OUTPUT_DIR=./output        # 處理結果目錄
MAX_IMAGE_SIZE_MB=5        # 圖片單檔上限（MB）
MAX_AUDIO_SIZE_MB=300      # 音樂單檔上限（MB）
MAX_VIDEO_SIZE_MB=2048     # 影片單檔上限（MB）
```

## API

### GET /health

確認整體服務是否正常啟動。

```bash
curl http://localhost:3001/health
```

回應：

```json
{
  "status": "ok",
  "service": "media-converter",
  "resources": ["images", "audio", "videos"]
}
```

各資源也各自提供獨立的健康檢查：`GET /images/health`、`GET /audio/health`、`GET /videos/health`。

---

### POST /images/process

上傳圖片並進行壓縮或轉檔，使用 `multipart/form-data`。

| 欄位 | 類型 | 必填 | 說明 |
|---|---|---|---|
| `image` | file | ✅ | 上傳的圖片（支援 JPG / PNG / WebP / HEIC / HEIF，限 5MB） |
| `format` | string | ❌ | 輸出格式，預設 `webp`，可選 `jpeg` / `png` |
| `quality` | number | ❌ | 壓縮品質 1-100，預設 `80` |
| `maxWidth` | number | ❌ | 最大寬度（px），原圖較小時不會放大 |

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
  "filename": "1719999999999-a1b2c3d4.webp",
  "originalSize": 204800,
  "outputSize": 61440,
  "savedPercent": 70.0,
  "format": "webp",
  "previewUrl": "/downloads/1719999999999-a1b2c3d4.webp",
  "downloadUrl": "/downloads/1719999999999-a1b2c3d4.webp"
}
```

`savedPercent` 公式：`(1 - 處理後大小 / 原始大小) * 100`

**常見錯誤**

| 情境 | 狀態碼 | 錯誤訊息 |
|---|---|---|
| 沒有上傳圖片 | 400 | 請上傳圖片 |
| 上傳非圖片格式 | 400 | 只支援圖片檔案 |
| 檔案超過上限 | 413 | 圖片太大，請上傳較小的檔案 |
| quality 超出 1-100 | 400 | 品質請輸入 1 到 100 |
| maxWidth 非正整數 | 400 | maxWidth 必須是正整數 |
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
  "filename": "1719999999999-a1b2c3d4.mp3",
  "originalSize": 30485760,
  "outputSize": 6291456,
  "savedPercent": 79.4,
  "format": "mp3",
  "appleMusicCompatible": true,
  "qualityNote": "位元率約 272kbps",
  "sampleRateApplied": null,
  "previewUrl": "/downloads/1719999999999-a1b2c3d4.mp3",
  "downloadUrl": "/downloads/1719999999999-a1b2c3d4.mp3"
}
```

`savedPercent` 公式：`(1 - 處理後大小 / 原始大小) * 100`；`alac`/`wav`/`flac` 為無損格式，轉檔後檔案也可能變大（`savedPercent` 為負數）。

**常見錯誤**

| 情境 | 狀態碼 | 錯誤訊息 |
|---|---|---|
| 沒有上傳音樂 | 400 | 請上傳音樂檔案 |
| 上傳非支援格式 | 400 | 只支援音樂檔案（FLAC / MP3 / AAC / ALAC / WAV） |
| 檔案超過上限 | 413 | 音樂檔案太大，請上傳較小的檔案 |
| quality 超出 1-100 | 400 | 品質請輸入 1 到 100 |
| sampleRate 非正整數 | 400 | sampleRate 必須是正整數（例如 44100 或 48000） |
| 音樂處理失敗 | 500 | 音樂轉檔失敗，請稍後再試 |

---

### POST /videos/process

上傳影片並進行壓縮或轉檔，使用 `multipart/form-data`。

| 欄位 | 類型 | 必填 | 說明 |
|---|---|---|---|
| `video` | file | ✅ | 上傳的影片（支援 MP4 / MOV / WebM / AVI / MKV / WMV，限 2GB） |
| `format` | string | ❌ | 輸出格式，預設 `mp4`，可選 `webm` / `mov` / `avi` / `wmv` |
| `quality` | number | ❌ | 壓縮品質 1-100，預設 `80` |
| `maxWidth` | number | ❌ | 最大寬度（px），原影片較窄時不會放大 |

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
  "filename": "1719999999999-a1b2c3d4.mp4",
  "originalSize": 104857600,
  "outputSize": 41943040,
  "savedPercent": 60.0,
  "format": "mp4",
  "qualityNote": "CRF 21（固定品質模式，位元率由 ffmpeg 依畫面內容自動決定）",
  "previewUrl": "/downloads/1719999999999-a1b2c3d4.mp4",
  "downloadUrl": "/downloads/1719999999999-a1b2c3d4.mp4"
}
```

`savedPercent` 公式：`(1 - 處理後大小 / 原始大小) * 100`。`mp4`/`webm`/`mov` 使用 CRF 固定品質模式；`avi`/`wmv` 為相容性優先的舊編碼，改用位元率控制畫質，同畫質下檔案會較大。單次轉檔逾時保護為 10 分鐘。

**常見錯誤**

| 情境 | 狀態碼 | 錯誤訊息 |
|---|---|---|
| 沒有上傳影片 | 400 | 請上傳影片 |
| 上傳非影片格式 | 400 | 只支援影片檔案 |
| 檔案超過上限 | 413 | 影片太大，請上傳較小的檔案 |
| quality 超出 1-100 | 400 | 品質請輸入 1 到 100 |
| maxWidth 非正整數 | 400 | maxWidth 必須是正整數 |
| 影片處理失敗 | 500 | 影片處理失敗，請稍後再試 |

## 部署到正式環境時

1. 伺服器需要能跑長駐 Node process 的平台（Render / Railway / Fly.io 等），
   因為要跑 ffmpeg/sharp，不適合純 Serverless 函式
2. 部署前記得跑過一次 `npm start`（或至少 `npm run build`），確保 `public/` 裡有最新的前端
3. 上傳/輸出目錄（`uploads/`、`output/`）目前是本地檔案系統，正式環境建議改用物件儲存
   （S3/R2 等），因為大部分 PaaS 平台重新部署時會清空本地檔案
