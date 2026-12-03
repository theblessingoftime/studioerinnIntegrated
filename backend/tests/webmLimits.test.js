// WebM（VP9）專屬限制的測試：長度上限、寬度上限。
// 獨立成一個檔案，因為要把上限設得很小（2 秒、160px），用 1 秒、3 秒的小影片就能測，
// 不影響 media.test.js 的其他設定
const request = require('supertest');
const { createTempDirs, createFixtures, removeTempDirs } = require('./helpers/fixtures');
const expectError = require('./helpers/expectError');

const dirs = createTempDirs();
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.CONVERT_LIMIT_PER_HOUR = '1000';
process.env.WEBM_MAX_DURATION_SEC = '2';
process.env.WEBM_MAX_WIDTH = '160';

const app = require('../app');

let files;

beforeAll(async () => {
  files = await createFixtures(dirs.fixtureDir);
});

afterAll(() => {
  removeTempDirs(dirs.root);
});

describe('GET /videos/health', () => {
  it('應回傳目前的 WebM 長度上限，讓前端在上傳前先檢查', async () => {
    const res = await request(app).get('/videos/health');

    expect(res.status).toBe(200);
    expect(res.body.data.webm_max_duration_sec).toBe(2);
  });
});

describe('POST /videos/process 轉成 webm', () => {
  it('長度在上限內應成功，且寬度超過上限時會自動縮小並在 quality_note 說明', async () => {
    // clip 是 1 秒、320x240，超過 160px 上限
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('format', 'webm');

    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('webm');
    expect(res.body.data.quality_note).toMatch(/WebM 輸出寬度上限 160px$/);
  });

  it('長度超過上限應回傳 400，並建議改轉 MP4', async () => {
    // longClip 是 3 秒，超過 2 秒上限
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.longClip)
      .field('format', 'webm');

    expectError(res, 400, '轉成 WebM 的影片長度請在 2 秒以內，較長的影片建議轉成 MP4');
  });

  it('同一支影片轉成 mp4 不受 WebM 長度上限影響', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.longClip)
      .field('format', 'mp4');

    expect(res.status).toBe(201);
    expect(res.body.data.quality_note).not.toMatch(/WebM/);
  });
});
