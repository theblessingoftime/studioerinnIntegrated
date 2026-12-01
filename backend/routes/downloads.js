// 下載路由：「全部下載」打包成 ZIP。
// 單一檔案的下載（GET /downloads/<檔名>）由 app.js 的 express.static 處理，不在這裡
const express = require('express');
const zipLimiter = require('../middlewares/zipLimiter');
const downloadsController = require('../controllers/downloadsController');

const router = express.Router();

router.post('/zip', zipLimiter, downloadsController.postZip);
router.get('/zip/:token', downloadsController.getZip);

module.exports = router;
