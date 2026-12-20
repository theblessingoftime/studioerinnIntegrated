// 暫存檔清理的測試：不管成功、驗證失敗，uploads/ 都不能留下檔案。
// 分層之前，每個驗證失敗的分支都要自己記得呼叫 cleanupTemp，漏一個就會留下垃圾；
// 分層之後統一在 controller 的 finally 清理，這裡守住這個行為
const fs = require('node:fs');
const request = require('supertest');
const { createTempDirs, createFixtures, removeTempDirs } = require('./helpers/fixtures');

const dirs = createTempDirs();
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.CONVERT_LIMIT_PER_HOUR = '1000';
// 影片上限設成 1MB，用 fixtures 的 bigVideo（超過 1MB）測「超過上限」的情況
process.env.MAX_VIDEO_SIZE_MB = '1';

const app = require('../app');

let files;

beforeAll(async () => {
  files = await createFixtures(dirs.fixtureDir);
});

afterAll(() => {
  removeTempDirs(dirs.root);
});

// fs.unlink 是非同步的，回應送出後可能還沒刪完，最多等 1 秒
async function waitUntilUploadsEmpty() {
  for (let i = 0; i < 20; i += 1) {
    if (fs.readdirSync(dirs.uploadDir).length === 0) {
      return [];
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return fs.readdirSync(dirs.uploadDir);
}

describe('uploads/ 暫存檔清理', () => {
  it('轉檔成功後應刪除暫存檔', async () => {
    const res = await request(app).post('/images/process').attach('image', files.photo);
    expect(res.status).toBe(201);
    expect(await waitUntilUploadsEmpty()).toEqual([]);
  });

  it('影片壓到指定大小後應刪除暫存檔', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('targetSizeKB', '1000');
    expect(res.status).toBe(201);
    expect(await waitUntilUploadsEmpty()).toEqual([]);
  });

  it('驗證失敗（不支援的格式）也應刪除暫存檔', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('format', 'gif');
    expect(res.status).toBe(400);
    expect(await waitUntilUploadsEmpty()).toEqual([]);
  });

  // 超過上限時 formidable 會中斷上傳，但不會刪掉已經寫入一半的暫存檔。
  // 不自己刪的話，攻擊者一直上傳「剛好超過上限」的檔案，就能在定期清理前把硬碟塞滿
  it('超過大小上限、上傳中斷時，寫到一半的暫存檔也應刪除', async () => {
    const res = await request(app).post('/videos/process').attach('video', files.bigVideo);
    expect(res.status).toBe(413);
    expect(await waitUntilUploadsEmpty()).toEqual([]);
  });

  it('多傳的檔案（其他欄位、同欄位第二個檔案）也應刪除', async () => {
    const res = await request(app)
      .post('/images/process')
      .attach('image', files.photo)
      .attach('image', files.photo)
      .attach('other', files.text);
    expect(res.status).toBe(201);
    expect(await waitUntilUploadsEmpty()).toEqual([]);
  });
});
