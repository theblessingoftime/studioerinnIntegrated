// 限制「同時」進行中的轉檔數量
// 為什麼：ffmpeg / sharp 一跑就會吃光 CPU 和記憶體，t3.small 只有 2 vCPU、2GB 記憶體，
// 同時有 10 個人轉檔時整台機器會卡死，所以超過名額就直接回 503，請使用者稍後再試。
// 這個計數器存在記憶體裡，只適用「一台主機、一個 Node process」的部署方式。
const appError = require('../utils/appError');

function concurrencyLimit(max) {
  let running = 0;

  return (req, res, next) => {
    if (running >= max) {
      return next(appError(503, '目前轉檔人數較多，請稍後再試'));
    }
    running += 1;

    // 回應送出（finish）或連線中斷（close）時釋放名額；
    // 兩個事件可能都會觸發，用 released 確保只扣一次
    let released = false;
    const release = () => {
      if (released) {
        return;
      }
      released = true;
      running -= 1;
    };
    res.on('finish', release);
    res.on('close', release);

    next();
  };
}

module.exports = concurrencyLimit;
