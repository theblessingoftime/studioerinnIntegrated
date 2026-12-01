// 全站統一的錯誤處理。必須是 4 個參數，而且要放在所有路由的最後面
// 回應格式：{ status: 'failed', message: '...' }
function errorHandler(err, req, res, next) {
  // 回應已經送出一部分了（例如下載檔案到一半出錯），只能交給 Express 預設處理關閉連線
  if (res.headersSent) {
    return next(err);
  }

  if (err.isOperational) {
    // 可預期的錯誤（400、413、429…），只記一行訊息就好，不需要完整 stack
    console.warn('[error]', req.method, req.originalUrl, err.status, err.message);
    return res.status(err.status).json({ status: 'failed', message: err.message });
  }

  // express.json() 收到格式壞掉的 JSON
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ status: 'failed', message: '欄位未填寫正確' });
  }

  // 非預期錯誤：log 記完整內容（對內），回應只給固定訊息（對外），不洩漏路徑、套件版本等資訊
  console.error('[error]', req.method, req.originalUrl, err);
  res.status(500).json({ status: 'failed', message: '伺服器錯誤' });
}

module.exports = errorHandler;
