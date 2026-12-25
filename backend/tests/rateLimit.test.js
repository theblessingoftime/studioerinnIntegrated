// 限流要用另一個測試檔：上限設很小，才不會影響 media.test.js 的其他測試
const request = require('supertest');
const { createTempDirs, createFixtures, removeTempDirs } = require('./helpers/fixtures');
const expectError = require('./helpers/expectError');

const dirs = createTempDirs();

process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.CONVERT_LIMIT_PER_HOUR = '2';
process.env.ZIP_LIMIT_PER_HOUR = '2';

const app = require('../app');

let files;

beforeAll(async () => {
  files = await createFixtures(dirs.fixtureDir);
});

afterAll(() => {
  removeTempDirs(dirs.root);
});

describe('轉檔 API 的 rate limit', () => {
  it('同一個 IP 超過每小時上限後應回傳 429', async () => {
    const first = await request(app).post('/images/process').attach('image', files.photo);
    const second = await request(app).post('/images/process').attach('image', files.photo);
    // 三種轉檔共用同一個額度，所以第 3 次換成音樂也要被擋
    const third = await request(app).post('/audio/process').attach('audio', files.tone);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expectError(third, 429, '轉檔次數太多，請一小時後再試');
  });

  it('預設不信任 X-Forwarded-For：每次偽造不同 IP 也繞不過限流', async () => {
    // 上一個測試已經用完這個連線 IP 的 2 次額度
    const res = await request(app)
      .post('/images/process')
      .set('X-Forwarded-For', '10.0.0.99')
      .attach('image', files.photo);
    expectError(res, 429, '轉檔次數太多，請一小時後再試');
  });

  it('影片轉音訊的備援 API 也算在同一個額度裡', async () => {
    // 額度已經用完，換成 /audio/from-video 一樣要被擋，不能變成繞過限流的後門
    const res = await request(app).post('/audio/from-video').attach('video', files.clip);
    expectError(res, 429, '轉檔次數太多，請一小時後再試');
  });

  it('health 與前端頁面不受 rate limit 影響', async () => {
    const res = await request(app).get('/images/health');
    expect(res.status).toBe(200);
  });
});

describe('全部下載（POST /downloads/zip）的 rate limit', () => {
  it('超過每小時上限後應回 429，且轉檔額度用完也不影響打包下載', async () => {
    // 上面的測試已經把轉檔額度用完，這裡第 1、2 次仍然要能申請（回 400 是因為沒帶清單，但沒被限流擋下）
    const first = await request(app).post('/downloads/zip').send({});
    const second = await request(app).post('/downloads/zip').send({});
    const third = await request(app).post('/downloads/zip').send({});

    expectError(first, 400, '請選擇要下載的檔案');
    expectError(second, 400, '請選擇要下載的檔案');
    expectError(third, 429, '打包下載次數太多，請一小時後再試');
  });

  it('下載 ZIP（GET）不算在申請次數裡，由 Nginx 限速保護', async () => {
    const res = await request(app).get('/downloads/zip/0123456789abcdef0123456789abcdef');
    expectError(res, 404, '下載連結已失效，請重新點選全部下載');
  });
});
