// 讓工作「一次只跑一個」，其餘排隊等候。
// 用在特別吃記憶體的圖片：同時跑兩張會超過容器的記憶體上限，整個網站會被系統強制重啟。
// 跟 concurrencyLimit 的差別：concurrencyLimit 額滿就回 503；這裡是排隊，使用者只會覺得久一點。
// 排隊的人數不會無限增加，因為前面已經有 concurrencyLimit 限制同時進行的數量
function createSerialQueue() {
  let last = Promise.resolve();

  return (task) => {
    const run = last.then(task);
    // 前一個工作失敗也要讓下一個繼續，所以這裡把錯誤吃掉；
    // 真正的錯誤會從 run 傳給呼叫的人，不會消失
    last = run.catch(() => {});
    return run;
  };
}

module.exports = createSerialQueue;
