// 音樂 API 路由：只負責「路徑 + middleware + controller」的分派，不寫商業邏輯
const express = require('express');
const config = require('../config');
const createUpload = require('../middlewares/upload');
const audioController = require('../controllers/audioController');

const router = express.Router();

const uploadAudio = createUpload({
  fieldName: 'audio',
  maxSizeMB: config.get('limits.audioMaxMB'),
  tooLargeMessage: '音樂檔案太大，請上傳較小的檔案',
});

router.get('/health', audioController.getHealth);
router.post('/process', uploadAudio, audioController.postProcess);

module.exports = router;
