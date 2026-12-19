# StudioErinn 的 Docker 映像檔：前端打包好的檔案 + 後端轉檔 API，一個容器就能跑
#
# 放在專案根目錄（跟 aws-livefit-final 相同），因為建置時需要同時讀到 frontend/ 和 backend/。
# 在專案根目錄執行：
#     docker build -t studioerinn .
#   或用 docker-compose.yml：
#     docker compose up --build
#
# 分成 3 個階段（multi-stage build），最後的映像檔只留執行需要的東西：
#   1. frontend-build：安裝前端套件、npm run build（vite、tailwind 等開發工具不會進最後的映像檔）
#   2. media-tools：下載同版本的 ffmpeg 與 ffprobe，並驗證檔案沒有被竄改
#   3. runtime：Node 24 + 後端程式 + 前端打包結果 + ffmpeg/ffprobe，用非 root 使用者執行

# 三個階段用同一個基礎映像檔。用 bookworm-slim（Debian）而不是 alpine：
# sharp 在 glibc 環境的預編譯版本最常見、最穩定
ARG NODE_IMAGE=node:24-bookworm-slim


# ============================================================
# 階段 1：打包前端
# ============================================================
FROM ${NODE_IMAGE} AS frontend-build
WORKDIR /build/frontend

# 先只複製 package*.json 再安裝：套件沒變時，這一層會直接用快取，不用每次重新安裝
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --legacy-peer-deps

COPY frontend/ ./
RUN npm run build
# 產物在 /build/frontend/dist


# ============================================================
# 階段 2：下載 ffmpeg / ffprobe（同為 7.0.2）
# ============================================================
# 為什麼不用 npm 的 ffprobe-static：它是 2018 年的 4.0.2 版，而且內附所有作業系統的版本（336MB）。
# ffprobe 負責檢查上傳檔案的實際格式（格式白名單），解析不受信任檔案的元件更要用新版。
#
# 下載由 scripts/downloadFfmpeg.js 負責（來源、版本、SHA256 都寫在那支程式裡）：
# - 依 CPU 架構自動選檔案：EC2 t3 系列是 x64，Apple Silicon 的 Mac 是 arm64
# - 驗證 SHA256：檔案被竄改或下載不完整，建置會直接失敗（OWASP A08 軟體完整性）
# - 失敗自動重試。不用 ADD 直接下載，是因為 ADD 單一檔案有 60 秒時限，網路慢一點就一定失敗
FROM ${NODE_IMAGE} AS media-tools
WORKDIR /download
# 讓 Node 的 fetch 也走 HTTPS_PROXY（公司或學校網路有 proxy 時才會用到，沒有 proxy 不影響）
ENV NODE_USE_ENV_PROXY=1
COPY backend/scripts/downloadFfmpeg.js ./
RUN node downloadFfmpeg.js /tools \
    && /tools/ffmpeg -hide_banner -version \
    && /tools/ffprobe -hide_banner -version


# ============================================================
# 階段 3：執行環境（最後的映像檔）
# ============================================================
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
# 限制 glibc 的記憶體區塊（arena）數量。預設會依 CPU 數開很多塊，用完也不太還給系統，
# 連續處理大圖時記憶體會一路累積：實測混合處理 12 張大圖，最高用量從約 1,340MB 降到約 1,000MB，
# 才不會碰到 compose.aws.yml 的 mem_limit 1280m
ENV MALLOC_ARENA_MAX=2
WORKDIR /app

# 只安裝正式環境的套件（不含 jest、supertest、nodemon）。
# --ignore-scripts：不執行套件的安裝腳本，ffmpeg-static 就不會再去下載一份 ffmpeg；
#   sharp 用的是預編譯套件，不需要安裝腳本。
# 安裝完刪掉 ffmpeg-static、ffprobe-static：容器改用階段 2 的版本（見下方 FFMPEG_PATH），
#   這兩個套件只是本機開發用的
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts \
    && rm -rf node_modules/ffmpeg-static node_modules/ffprobe-static \
    && npm cache clean --force

COPY --from=media-tools /tools/ffmpeg /tools/ffprobe /usr/local/bin/
ENV FFMPEG_PATH=/usr/local/bin/ffmpeg \
    FFPROBE_PATH=/usr/local/bin/ffprobe

# 後端程式（tests、.env、node_modules 等已經被根目錄的 .dockerignore 排除）
COPY backend/ ./
# 前端打包結果放到 public/，由 Express 提供
COPY --from=frontend-build /build/frontend/dist ./public

# 程式碼維持 root 擁有、node 使用者只能讀不能改：就算被入侵，也改不了程式碼。
# 只有 uploads/、output/ 交給 node 使用者寫入
RUN mkdir -p uploads output && chown node:node uploads output

# 用官方映像檔內建的非 root 使用者（uid 1000）執行
USER node

ENV PORT=3001
EXPOSE 3001

# 健康檢查：每 30 秒打一次 /health，連續失敗 3 次標記為 unhealthy
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

# 直接用 node 啟動，不透過 npm start：多一層 npm，docker stop 的 SIGTERM 不一定會轉送到 Node。
# 收到 SIGTERM 後的關閉流程寫在 bin/www.js（Node 是 PID 1，不自己處理訊號會被忽略）
CMD ["node", "bin/www.js"]
