// 每個 IP 每小時的轉檔次數上限（防止同一個人狂丟檔案吃 CPU、刷流量）
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const appError = require('../utils/appError');

const convertLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.get('limits.convertPerHour'),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  // 交給 errorHandler，讓 429 也是統一的 { status: 'failed', message } 格式
  handler: (req, res, next, options) => {
    next(appError(options.statusCode, '轉檔次數太多，請一小時後再試'));
  },
});

module.exports = convertLimiter;
