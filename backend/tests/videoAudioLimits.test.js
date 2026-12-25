// 影片轉音訊備援（/audio/from-video）的影片長度上限。
// 獨立成一個檔案，因為要把上限設得很小（0.5 秒），用 1 秒的小影片就能測，不影響其他測試的設定
const fs = require('node:fs');
const request = require('supertest');
const { createTempDirs, createFixtures, removeTempDirs } = require('./helpers/fixtures');
const expectError = require('./helpers/expectError');

const dirs = createTempDirs();
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.CONVERT_LIMIT_PER_HOUR = '1000';
process.env.VIDEO_AUDIO_MAX_DURATION_SEC = '0.5';

const app = require('../app');

let files;

beforeAll(async () => {
  files = await createFixtures(dirs.fixtureDir);
});

afterAll(() => {
  removeTempDirs(dirs.root);
});

describe('POST /audio/from-video 的影片長度上限', () => {
  it('影片超過長度上限應回傳 400，而且不會產生輸出檔、上傳的暫存檔也會刪掉', async () => {
    // clip 是 1 秒、有聲音，超過 0.5 秒上限
    const res = await request(app).post('/audio/from-video').attach('video', files.clip).field('format', 'mp3');

    expectError(res, 400, '這支影片太長（上限 0.5 秒），請先剪短再上傳');
    expect(fs.readdirSync(dirs.outputDir)).toEqual([]);
    expect(fs.readdirSync(dirs.uploadDir)).toEqual([]);
  });

  it('同一支影片轉成 GIF 不受這個上限影響（上限只管影片轉音訊）', async () => {
    const res = await request(app).post('/videos/process').attach('video', files.clip).field('format', 'gif');

    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('gif');
  });
});
