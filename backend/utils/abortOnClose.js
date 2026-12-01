// 使用者中途關掉網頁（連線中斷、回應還沒送完）時，發出「取消」訊號。
// 為什麼需要：concurrencyLimit 在連線中斷時就會釋放名額，
// 如果 ffmpeg 不跟著停，攻擊者「上傳後馬上斷線」一直重複，就能繞過同時轉檔數量的限制。
// 用標準的 AbortSignal 傳給 service，service 不用知道 req / res 是什麼
function abortOnClose(res) {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) {
      controller.abort();
    }
  });
  return controller.signal;
}

module.exports = abortOnClose;
