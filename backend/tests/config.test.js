// config/index.js 的單元測試：設定錯誤要在「啟動時」就發現
const path = require('path');

// config 在 require 時就讀 process.env，所以每個測試都要重新載入一次
function loadConfig(env) {
  const original = { ...process.env };
  Object.assign(process.env, env);
  let config;
  // 用 finally 確保就算 config 載入失敗（丟錯誤），process.env 也會還原，不影響下一個測試
  try {
    jest.isolateModules(() => {
      config = require('../config');
    });
  } finally {
    process.env = original;
  }
  return config;
}

describe('config/index.js', () => {
  it('沒設定時使用預設值', () => {
    // 把所有會讀到的環境變數都清空，避免外部（例如 Docker 裡設好的 FFMPEG_PATH）影響這個測試
    const config = loadConfig({
      PORT: '',
      TRUST_PROXY: '',
      MAX_IMAGE_SIZE_MB: '',
      WEBM_MAX_DURATION_SEC: '',
      WEBM_MAX_WIDTH: '',
      VIDEO_AUDIO_MAX_DURATION_SEC: '',
      FILE_RETENTION_MINUTES: '',
      CLEANUP_INTERVAL_MINUTES: '',
      ZIP_LIMIT_PER_HOUR: '',
      FFMPEG_PATH: '',
      FFPROBE_PATH: '',
    });
    expect(config.get('limits.imageMaxMB')).toBe(20);
    expect(config.get('web.port')).toBe(3001);
    expect(config.get('limits.webmMaxDurationSec')).toBe(60);
    expect(config.get('limits.webmMaxWidth')).toBe(1280);
    expect(config.get('limits.videoAudioMaxDurationSec')).toBe(7200);
    expect(config.get('web.trustProxy')).toBe(0);
    expect(config.get('storage.fileRetentionMinutes')).toBe(60);
    expect(config.get('storage.cleanupIntervalMinutes')).toBe(30);
    expect(config.get('limits.zipPerHour')).toBe(30);
    expect(config.get('media.ffmpegPath')).toBe('');
    expect(config.get('media.ffprobePath')).toBe('');
  });

  it('相對路徑應以專案根目錄為基準轉成絕對路徑', () => {
    const config = loadConfig({ OUTPUT_DIR: './output' });
    expect(config.get('storage.outputDir')).toBe(path.join(__dirname, '..', 'output'));
  });

  it('絕對路徑應維持原樣', () => {
    const config = loadConfig({ OUTPUT_DIR: '/app/output' });
    expect(config.get('storage.outputDir')).toBe('/app/output');
  });

  it.each(['abc', '0', '-5'])('數字設定為 %s 時應在載入時直接報錯', (value) => {
    expect(() => loadConfig({ MAX_VIDEO_SIZE_MB: value })).toThrow('環境變數 MAX_VIDEO_SIZE_MB 必須是正數');
  });

  it.each(['-1', '1.5', 'yes'])('TRUST_PROXY 為 %s 時應在載入時直接報錯', (value) => {
    expect(() => loadConfig({ TRUST_PROXY: value })).toThrow('環境變數 TRUST_PROXY 必須是 0 或正整數');
  });

  it('取不存在的設定應報錯，避免打錯字默默拿到 undefined', () => {
    const config = loadConfig({});
    expect(() => config.get('limit.imageMaxMB')).toThrow('找不到設定：limit.imageMaxMB');
  });
});
