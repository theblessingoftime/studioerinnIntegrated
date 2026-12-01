// 產生「可預期的錯誤」，交給 errorHandler 統一回應。
// isOperational = true 代表這是我們自己判斷出來的錯誤（例如格式不支援），訊息可以直接給使用者看；
// 沒有這個標記的錯誤（程式 bug、套件丟出的錯誤）一律只回「伺服器錯誤」，避免洩漏內部資訊
const appError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  err.isOperational = true;
  return err;
};

module.exports = appError;
