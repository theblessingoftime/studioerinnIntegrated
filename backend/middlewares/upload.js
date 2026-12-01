// 解析 multipart/form-data 上傳的 middleware。
// 為什麼抽出來：三支轉檔 API 解析上傳的寫法一模一樣，只差「欄位名稱、大小上限、太大時的訊息」。
// 解析完成後：
//   req.file = 這次要處理的檔案（formidable 的 File 物件），沒上傳時是 undefined
//   req.body = 文字欄位（formidable v3 每個欄位都是陣列，這裡攤平成單一值）
const { formidable, errors: formidableErrors } = require('formidable');
const config = require('../config');
const appError = require('../utils/appError');
const { cleanupTemp } = require('../utils/fileCleanup');

const TOO_LARGE_CODES = [
  formidableErrors.biggerThanMaxFileSize,
  formidableErrors.biggerThanTotalMaxFileSize,
];

function createUpload({ fieldName, maxSizeMB, tooLargeMessage }) {
  return async (req, res, next) => {
    const form = formidable({
      uploadDir: config.get('storage.uploadDir'),
      // 不保留使用者給的副檔名：暫存檔名由 formidable 隨機產生、沒有副檔名。
      // 為什麼：ffmpeg 看到 .m3u8 會當成 HLS 播放清單，照清單去讀主機上的任意檔案。
      // sharp、ffmpeg 都是看「檔案內容」判斷格式，不需要副檔名
      keepExtensions: false,
      maxFileSize: maxSizeMB * 1024 * 1024,
    });

    // 記錄這次請求開始寫入的每一個暫存檔。
    // formidable 在大部分錯誤（超過上限、使用者中斷連線）會自己刪掉寫到一半的檔案，
    // 但實測曾在一次解析錯誤後，uploads/ 留下 75MB 的殘留檔。
    // 不刪的話，攻擊者重複觸發同樣的錯誤，就能在每小時的定期清理之前把硬碟塞滿，所以自己再保險一次
    const startedFilePaths = [];
    form.on('fileBegin', (formName, file) => {
      startedFilePaths.push(file.filepath);
    });

    let fields;
    let files;
    try {
      // formidable v3 不傳 callback 時會回傳 Promise
      [fields, files] = await form.parse(req);
    } catch (err) {
      // 檔案已經被 formidable 刪掉時，cleanupTemp 只會記一行 warn，不影響回應
      startedFilePaths.forEach(cleanupTemp);
      if (TOO_LARGE_CODES.includes(err.code)) {
        return next(appError(413, tooLargeMessage));
      }
      // 內部錯誤訊息只記在 log，不回傳給使用者（可能含路徑等內部資訊）
      console.error('[formidable parse error]', err.message);
      return next(appError(500, '檔案上傳失敗，請稍後再試'));
    }

    req.body = Object.fromEntries(
      Object.entries(fields).map(([key, values]) => [key, values[0]])
    );

    const targetFiles = files[fieldName] || [];
    req.file = targetFiles[0];

    // 只處理指定欄位的第一個檔案。其他欄位或多傳的檔案 formidable 也已經寫進 uploads/，
    // 這裡立刻刪掉，不用等每小時的定期清理
    Object.entries(files).forEach(([key, list]) => {
      list.forEach((file, index) => {
        if (key !== fieldName || index > 0) {
          cleanupTemp(file.filepath);
        }
      });
    });

    next();
  };
}

module.exports = createUpload;
