// 影片「壓到指定大小」：計算邏輯（不跑 ffmpeg）與 API
const fs = require('node:fs');
const path = require('path');
const request = require('supertest');
const { createTempDirs, createFixtures, runFfmpeg, removeTempDirs } = require('./helpers/fixtures');

const dirs = createTempDirs();
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.CONVERT_LIMIT_PER_HOUR = '1000';

const app = require('../app');
const { getMinTargetKB, planTargetEncode } = require('../services/videoTargetPlan');

let files;
let noisy;
let portrait;
let tooLong;

beforeAll(async () => {
  files = await createFixtures(dirs.fixtureDir);

  // 雜訊很多、很難壓縮的影片：確認真的會壓到目標以內
  noisy = path.join(dirs.fixtureDir, 'noisy.mp4');
  runFfmpeg([
    '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=30,noise=alls=40:allf=t',
    '-f', 'lavfi', '-i', 'sine=duration=4',
    '-t', '4', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '18', '-pix_fmt', 'yuv420p', noisy,
  ]);

  // 手機直拍：像素是橫的 640x360，另外標記要轉 90 度
  const landscape = path.join(dirs.fixtureDir, 'landscape.mp4');
  portrait = path.join(dirs.fixtureDir, 'portrait.mp4');
  runFfmpeg(['-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=15', '-t', '1', '-pix_fmt', 'yuv420p', landscape]);
  runFfmpeg(['-display_rotation', '90', '-i', landscape, '-c', 'copy', portrait]);

  // 20 分鐘、每秒 1 格的小影片：長到不可能壓進 0.5 MB
  tooLong = path.join(dirs.fixtureDir, 'too-long.mp4');
  runFfmpeg(['-f', 'lavfi', '-i', 'color=gray:size=64x48:rate=1', '-t', '1200', '-pix_fmt', 'yuv420p', tooLong]);
}, 60000);

afterAll(() => removeTempDirs(dirs.root));

function post(file, fields) {
  const req = request(app).post('/videos/process').attach('video', file);
  Object.entries(fields).forEach(([key, value]) => req.field(key, value));
  return req;
}

describe('planTargetEncode', () => {
  const base = { durationSec: 60, width: 1920, height: 1080, fps: 30, hasAudio: true, maxWidth: 0 };

  it('目標夠大時維持原本的解析度', () => {
    const plan = planTargetEncode({ ...base, targetBytes: 60_000_000 });
    expect(plan.scale).toBe(1);
    expect(plan.fps).toBeNull();
  });

  it('目標變小時會縮小解析度', () => {
    const plan = planTargetEncode({ ...base, targetBytes: 10_000_000 });
    expect(Math.round(1080 * plan.scale)).toBe(720);
  });

  it('直式影片用短邊計算，縮小的比例跟橫式相同', () => {
    const landscape = planTargetEncode({ ...base, targetBytes: 10_000_000 });
    const vertical = planTargetEncode({ ...base, width: 1080, height: 1920, targetBytes: 10_000_000 });
    expect(vertical.scale).toBeCloseTo(landscape.scale);
  });

  it('位元率不夠的 60fps 影片降到 30fps', () => {
    const plan = planTargetEncode({ ...base, fps: 60, targetBytes: 10_000_000 });
    expect(plan.fps).toBe(30);
  });

  it('沒有聲音的影片不分配音訊位元率', () => {
    expect(planTargetEncode({ ...base, hasAudio: false, targetBytes: 10_000_000 }).audio).toBeNull();
  });

  it('小於最低需求時回傳 null，剛好等於最低需求時做得到', () => {
    const minKB = getMinTargetKB(60, true);
    expect(planTargetEncode({ ...base, targetBytes: (minKB - 50) * 1000 })).toBeNull();
    expect(planTargetEncode({ ...base, targetBytes: (minKB + 5) * 1000 })).not.toBeNull();
  });

  it('使用者另外限制寬度時，不會超過限制', () => {
    const plan = planTargetEncode({ ...base, targetBytes: 60_000_000, maxWidth: 1280 });
    expect(1920 * plan.scale).toBeCloseTo(1280);
  });
});

describe('POST /videos/process 指定 targetSizeKB', () => {
  it('難壓縮的影片應壓到目標以內，並回傳輸出與原片的解析度', async () => {
    expect(fs.statSync(noisy).size).toBeGreaterThan(1_500_000);
    const res = await post(noisy, { targetSizeKB: '1000' });

    expect(res.status).toBe(201);
    const { data } = res.body;
    expect(data.output_size).toBeLessThanOrEqual(1_000_000);
    expect(data.format).toBe('mp4');
    expect(data.source_width).toBe(1280);
    expect(data.source_height).toBe(720);
    expect(data.output_width).toBeLessThanOrEqual(1280);
  }, 60000);

  it('手機直拍的影片，輸出應該是直式', async () => {
    const res = await post(portrait, { targetSizeKB: '2000' });
    expect(res.status).toBe(201);
    expect(res.body.data.source_width).toBe(360);
    expect(res.body.data.source_height).toBe(640);
    expect(res.body.data.output_height).toBeGreaterThan(res.body.data.output_width);
  });

  it('影片太長應回傳 400，並說明至少要多少 MB', async () => {
    const res = await post(tooLong, { targetSizeKB: '500' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/^這支影片太長，至少要 \d+(\.\d)? MB 才看得清楚/);
  });

  it.each(['499', '200001', '-1', '1.5', 'abc'])('目標大小 %s 應回傳 400', async (value) => {
    const res = await post(files.clip, { targetSizeKB: value });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'failed', message: '目標檔案大小請輸入 0.5 MB 到 200 MB 之間' });
  });

  it('輸出格式不是 MP4 應回傳 400', async () => {
    const res = await post(files.clip, { targetSizeKB: '1000', format: 'webm' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('指定目標檔案大小時，輸出格式只支援 MP4');
  });

  it('處理完應刪除上傳的暫存檔', async () => {
    await post(files.clip, { targetSizeKB: '1000' });
    expect(fs.readdirSync(dirs.uploadDir)).toEqual([]);
  });
});
