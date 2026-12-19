# StudioErinn 的 Docker 映像檔：前端打包好的檔案 + 後端轉檔 API，一個容器就能跑
#
# 放在專案根目錄（跟 aws-livefit-final 相同），因為建置時需要同時讀到 frontend/ 和 backend/。
# 在專案根目錄執行：
#     docker build -t studioerinn .
#   或用 docker-compose.yml：
#     docker compose up --build
#
# 分成 2 個階段（multi-stage build），最後的映像檔只留執行需要的東西：
#   1. frontend-build：安裝前端套件、npm run build（vite、tailwind 等開發工具不會進最後的映像檔）
#   2. runtime：Node 24 + ffmpeg/ffprobe + 後端程式 + 前端打包結果，用非 root 使用者執行

# 兩個階段用同一個基礎映像檔。用 trixie-slim（Debian 13）而不是 alpine：
# - sharp 在 glibc 環境的預編譯版本最常見、最穩定
# - Debian 13 的 ffmpeg 是 7.1 系列，安全團隊會持續修補（Debian 12 的是 5.1 系列，還有漏洞沒修）
ARG NODE_IMAGE=node:24-trixie-slim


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
# 階段 2：執行環境（最後的映像檔）
# ============================================================
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
# 限制 glibc 的記憶體區塊（arena）數量。預設會依 CPU 數開很多塊，用完也不太還給系統，
# 連續處理大圖時記憶體會一路累積：實測混合處理 12 張大圖，最高用量從約 1,340MB 降到約 1,000MB，
# 才不會碰到 compose.aws.yml 的 mem_limit 1280m
ENV MALLOC_ARENA_MAX=2
WORKDIR /app

# 安裝 ffmpeg / ffprobe（版本檢查與原因寫在 scripts/installFfmpeg.sh）。
# APT_REFRESH：Docker 會快取每一層，指令沒變就不會重跑，ffmpeg 會一直停在第一次安裝的版本。
# GitHub Actions 每次發版會傳入版號，值不同，這一層就會重新安裝，拿到最新的安全性修正
ARG APT_REFRESH=local
COPY backend/scripts/installFfmpeg.sh /tmp/
RUN echo "APT_REFRESH=${APT_REFRESH}" \
    && sh /tmp/installFfmpeg.sh \
    && rm /tmp/installFfmpeg.sh \
    && ln -s /usr/bin/ffmpeg /usr/bin/ffprobe /usr/local/bin/
# 用 /usr/local/bin 的連結而不是 /usr/bin：compose 檔（包含 EC2 上的那一份）都寫這個路徑，不用跟著改
ENV FFMPEG_PATH=/usr/local/bin/ffmpeg \
    FFPROBE_PATH=/usr/local/bin/ffprobe

# 只安裝正式環境的套件（不含 jest、supertest、nodemon）。
# --ignore-scripts：不執行套件的安裝腳本，ffmpeg-static 就不會再去下載一份 ffmpeg；
#   sharp 用的是預編譯套件，不需要安裝腳本。
# 安裝完刪掉 ffmpeg-static、ffprobe-static：容器改用上面安裝的版本，
#   這兩個套件只是本機開發用的
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts \
    && rm -rf node_modules/ffmpeg-static node_modules/ffprobe-static \
    && npm cache clean --force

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
