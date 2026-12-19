#!/bin/sh
# 安裝 Debian 官方套件庫的 ffmpeg / ffprobe（Dockerfile 與 GitHub Actions 的測試共用這支腳本）
#
# 為什麼不再下載固定版本的執行檔：
#   ffmpeg 要解析使用者上傳的檔案，是最容易被攻擊的元件，而且每年都會發現新漏洞。
#   固定版本不會自己更新，等於把舊漏洞一起留著；Debian 的安全團隊會把修正放進套件庫，
#   所以每次發版重新安裝，就會拿到當時最新的修正版。
#
# apt 會用 Debian 的金鑰驗證套件簽章，檔案被竄改時會安裝失敗，不需要自己記 SHA256。
set -eu

# 最低版本：7.1.6 已修正 CVE-2026-8461（PixelSmash）等漏洞。
# 低於這個版本就讓建置失敗，避免拿到舊的快取或還沒更新的鏡像站
MIN_VERSION='7:7.1.6'

apt-get update
# --no-install-recommends：只裝必要的相依套件，映像檔才不會更大
apt-get install -y --no-install-recommends ffmpeg
rm -rf /var/lib/apt/lists/*

version="$(dpkg-query -W -f='${Version}' ffmpeg)"
if ! dpkg --compare-versions "$version" ge "$MIN_VERSION"; then
  echo "ffmpeg 版本太舊：$version（至少要 $MIN_VERSION）" >&2
  exit 1
fi
echo "已安裝 ffmpeg $version"
