// 圖片 API 路由：只負責「路徑 + middleware + controller」的分派，不寫商業邏輯
const express = require('express');
const config = require('../config');
const createUpload = require('../middlewares/upload');
const imagesController = require('../controllers/imagesController');

const router = express.Router();

const uploadImage = createUpload({
  fieldName: 'image',
  maxSizeMB: config.get('limits.imageMaxMB'),
  tooLargeMessage: '圖片太大，請上傳較小的檔案',
});

router.get('/health', imagesController.getHealth);
router.post('/process', uploadImage, imagesController.postProcess);

module.exports = router;
