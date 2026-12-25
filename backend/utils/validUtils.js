// 欄位驗證工具。multipart/form-data 送來的欄位一律是字串，所以這裡都以字串為輸入。
// 回傳 null 代表「格式不正確」，由 controller 決定要回什麼錯誤訊息

// quality：1–100 的數字，沒填預設 80
function parseQuality(value) {
  const raw = value || '80';
  const quality = Number(raw);
  if (!Number.isFinite(quality) || quality < 1 || quality > 100) {
    return null;
  }
  return quality;
}

// 選填的正整數欄位（maxWidth、sampleRate）。
// 沒填回傳 0（代表不套用），填了但不是正整數回傳 null。
// 為什麼要 Number.isInteger：寬度、取樣率都只能是整數，
// 1.5 這種小數如果放行，會一路傳進 sharp / ffmpeg 才失敗，變成看不出原因的 500
function parseOptionalPositiveInteger(value) {
  if (!value) {
    return 0;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

// 選填的「秒數」欄位（GIF 的開始時間）：可以有小數，例如 12.5 秒。
// 沒填回傳 0（從頭開始），填了但不是 0 以上的數字回傳 null
function parseOptionalSeconds(value) {
  if (!value) {
    return 0;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return null;
  }
  return num;
}

// 依 mimetype 或副檔名判斷是否為允許的檔案。
// 不同瀏覽器、作業系統、curl 回報的 mimetype 不一致（常常是 application/octet-stream），
// 所以兩者符合其一就放行。
// ⚠️ mimetype 和副檔名都可以偽造，這裡只是第一道粗篩；
// 音樂與影片在轉檔前還會用 ffprobe 檢查「實際內容」（見 services 的 isSupported*）
function isAllowedFile(file, allowedMimeTypes, allowedExtensions) {
  if (allowedMimeTypes.includes(file.mimetype)) {
    return true;
  }
  const name = (file.originalFilename || '').toLowerCase();
  return allowedExtensions.some((extension) => name.endsWith(extension));
}

module.exports = { parseQuality, parseOptionalPositiveInteger, parseOptionalSeconds, isAllowedFile };
