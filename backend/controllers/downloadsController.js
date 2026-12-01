// 「全部下載」的流程：驗證 → 呼叫 zipService → 決定狀態碼 → 回應。
//
// 為什麼分成 POST + GET 兩支，而不是一支 GET /downloads/zip?file=...&name=... 直接下載：
// 1. 網址長度：中文檔名放進網址會被編碼成 %E6%97%85…，一個字變 9 個字元。
//    Nginx 預設網址上限 8KB，十幾個長檔名就會被擋（414 錯誤）。POST 的 body 沒有這個問題
// 2. 錯誤訊息：瀏覽器「下載」失敗時，前端拿不到錯誤內容。
//    先用 fetch POST 檢查，檔案過期等錯誤可以像轉檔一樣用 toast 顯示中文訊息
// 3. 記憶體：POST 通過後，前端用一般的連結下載 GET 網址，由瀏覽器直接邊收邊存到硬碟。
//    如果改用 fetch 下載，整個 ZIP（可能好幾 GB）會先塞進瀏覽器記憶體
const appError = require('../utils/appError');
const { isOutputFilename } = require('../utils/outputFile');
const zipService = require('../services/zipService');

function isValidZipItem(item) {
  return (
    typeof item === 'object' &&
    item !== null &&
    isOutputFilename(item.filename) &&
    typeof item.name === 'string'
  );
}

// POST /downloads/zip
// body：{ files: [{ filename: "轉檔 API 回傳的 filename", name: "ZIP 裡要顯示的檔名" }] }
async function postZip(req, res, next) {
  const body = req.body || {};
  const files = body.files;

  if (!Array.isArray(files) || files.length === 0) {
    return next(appError(400, '請選擇要下載的檔案'));
  }
  if (files.length > zipService.MAX_FILES) {
    return next(appError(400, `一次最多打包 ${zipService.MAX_FILES} 個檔案`));
  }
  if (!files.every(isValidZipItem)) {
    return next(appError(400, '下載清單格式不正確'));
  }
  // 同一個檔案放兩次沒有意義，還能用來放大流量（一個檔案重複 50 次），直接擋掉
  const filenames = files.map((file) => file.filename);
  if (new Set(filenames).size !== filenames.length) {
    return next(appError(400, '下載清單格式不正確'));
  }

  const entries = await zipService.resolveEntries(files);
  if (!entries) {
    return next(appError(404, '檔案不存在或已過期，請重新轉檔'));
  }

  const token = zipService.createTicket(entries);
  if (!token) {
    return next(appError(503, '目前下載人數較多，請稍後再試'));
  }

  const totalSize = entries.reduce((sum, entry) => sum + entry.size, 0);
  res.status(201).json({
    status: 'success',
    data: {
      download_url: `/downloads/zip/${token}`,
      file_count: entries.length,
      total_size: totalSize,
    },
  });
}

// GET /downloads/zip/:token
function getZip(req, res, next) {
  const entries = zipService.getTicket(req.params.token);
  if (!entries) {
    return next(appError(404, '下載連結已失效，請重新點選全部下載'));
  }

  // Content-Disposition: attachment → 瀏覽器直接存檔，不會在分頁裡打開
  res.attachment(zipService.buildZipFilename(new Date()));

  // Express 會把 HEAD 請求也交給 GET 的路由。HEAD 只要標頭，不需要真的把所有檔案讀一遍
  if (req.method === 'HEAD') {
    res.setHeader('Content-Type', 'application/zip');
    return res.end();
  }

  zipService.pipeZip(entries, res);
}

module.exports = { postZip, getZip };
