// 每個 IP 每小時最多申請幾次「全部下載」（POST /downloads/zip）。
// 打包本身很省 CPU，但每次申請都會讀硬碟確認檔案、在記憶體裡存一張下載票；
// 限制次數可以擋住「一直申請」的濫用，正常使用者一小時不會按到 30 次。
// 跟轉檔的額度分開計算：使用者把 20 次轉檔用完後，還是要能把檔案下載回去
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const appError = require('../utils/appError');

const zipLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.get('limits.zipPerHour'),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res, next, options) => {
    next(appError(options.statusCode, '打包下載次數太多，請一小時後再試'));
  },
});

module.exports = zipLimiter;
