// 影片 API 路由：只負責「路徑 + middleware + controller」的分派，不寫商業邏輯
const express = require('express');
const config = require('../config');
const createUpload = require('../middlewares/upload');
const videosController = require('../controllers/videosController');

const router = express.Router();

const uploadVideo = createUpload({
  fieldName: 'video',
  maxSizeMB: config.get('limits.videoMaxMB'),
  tooLargeMessage: '影片太大，請上傳較小的檔案',
});

router.get('/health', videosController.getHealth);
router.post('/process', uploadVideo, videosController.postProcess);

module.exports = router;
