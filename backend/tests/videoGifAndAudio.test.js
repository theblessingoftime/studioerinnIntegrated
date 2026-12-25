// aws-v6.12.0：影片轉 GIF（/videos/process 的 format=gif）與影片轉音訊的備援 API（/audio/from-video）
const fs = require('node:fs');
const path = require('path');
const request = require('supertest');
const { createTempDirs, createFixtures, removeTempDirs } = require('./helpers/fixtures');
const expectError = require('./helpers/expectError');

const dirs = createTempDirs();
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.CONVERT_LIMIT_PER_HOUR = '1000';

const app = require('../app');

let files;

beforeAll(async () => {
  files = await createFixtures(dirs.fixtureDir);
});

afterAll(() => {
  removeTempDirs(dirs.root);
});

// 下載網址 /downloads/xxx → output 資料夾裡的實際檔案
function readOutput(downloadUrl) {
  return fs.readFileSync(path.join(dirs.outputDir, path.basename(downloadUrl)));
}

// GIF 檔頭：前 6 bytes 是 GIF89a，第 6～7 byte 是畫面寬度（little-endian）
function readGifWidth(buffer) {
  return buffer.readUInt16LE(6);
}

describe('GET /videos/health 的 GIF 上限', () => {
  it('應回傳 GIF 最長秒數與最大寬度，讓前端在上傳前先檢查', async () => {
    const res = await request(app).get('/videos/health');

    expect(res.status).toBe(200);
    expect(res.body.data.gif_max_duration_sec).toBe(10);
    expect(res.body.data.gif_max_width).toBe(480);
  });
});

describe('POST /videos/process 轉成 GIF', () => {
  it('沒填開始時間與長度時，從頭取最多 5 秒；影片比較短就只做到結尾', async () => {
    // clip 是 1 秒、320x240
    const res = await request(app).post('/videos/process').attach('video', files.clip).field('format', 'gif');

    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('gif');
    expect(res.body.data.filename).toMatch(/\.gif$/);
    expect(res.body.data.quality_note).toBe('1 秒、每秒 12 張、寬度最多 480px，沒有聲音');

    const gif = readOutput(res.body.data.download_url);
    expect(gif.subarray(0, 6).toString('ascii')).toBe('GIF89a');
    // 原片 320px 比上限窄，不會被放大
    expect(readGifWidth(gif)).toBe(320);
  });

  it('可以指定開始時間（可以有小數）與長度', async () => {
    // longClip 是 3 秒
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.longClip)
      .field('format', 'gif')
      .field('startSec', '1.5')
      .field('durationSec', '1');

    expect(res.status).toBe(201);
    expect(res.body.data.quality_note).toBe('1 秒、每秒 12 張、寬度最多 480px，沒有聲音');
  });

  it('長度超過影片結尾時，自動截到結尾', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.longClip)
      .field('format', 'gif')
      .field('startSec', '2')
      .field('durationSec', '10');

    expect(res.status).toBe(201);
    expect(res.body.data.quality_note).toMatch(/^1 秒、/);
  });

  it('有填 maxWidth 時，寬度取 maxWidth 和 480 比較小的那個', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('format', 'gif')
      .field('maxWidth', '160');

    expect(res.status).toBe(201);
    expect(res.body.data.quality_note).toMatch(/寬度最多 160px/);
    expect(readGifWidth(readOutput(res.body.data.download_url))).toBe(160);
  });

  it('開始時間超過影片長度應回傳 400，並告訴使用者影片有多長', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.longClip)
      .field('format', 'gif')
      .field('startSec', '5');

    expectError(res, 400, '開始時間超過影片長度（這支影片約 3 秒），請改小一點');
  });

  it.each([['-1'], ['abc']])('開始時間填 %s 應回傳 400', async (startSec) => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('format', 'gif')
      .field('startSec', startSec);

    expectError(res, 400, '開始時間請輸入 0 以上的秒數');
  });

  it.each([['0.5'], ['11'], ['abc']])('GIF 長度填 %s 應回傳 400', async (durationSec) => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('format', 'gif')
      .field('durationSec', durationSec);

    expectError(res, 400, 'GIF 長度請輸入 1 到 10 秒');
  });

  it('GIF 不能搭配「壓到指定大小」', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('format', 'gif')
      .field('targetSizeKB', '1000');

    expectError(res, 400, '指定目標檔案大小時，輸出格式只支援 MP4');
  });
});

describe('POST /audio/from-video（影片轉音訊的備援）', () => {
  it('轉成 MP3：重新編碼，回傳音訊的預覽網址', async () => {
    // clip 的聲音是 AAC
    const res = await request(app).post('/audio/from-video').attach('video', files.clip).field('format', 'mp3');

    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('mp3');
    expect(res.body.data.filename).toMatch(/\.mp3$/);
    expect(res.body.data.audio_url).toBe(res.body.data.download_url);
    expect(res.body.data.audio_copied).toBe(false);
    expect(res.body.data.quality_note).toMatch(/^位元率約 \d+kbps$/);

    const mp3 = readOutput(res.body.data.download_url);
    // MP3 開頭是 ID3 標籤，或直接是 MPEG 音框（0xFF 0xFB／0xF3／0xF2）
    const startsWithId3 = mp3.subarray(0, 3).toString('ascii') === 'ID3';
    const startsWithFrame = mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0;
    expect(startsWithId3 || startsWithFrame).toBe(true);
  });

  it('轉成 M4A：原本就是 AAC 時直接取出音軌，不重新編碼', async () => {
    const res = await request(app).post('/audio/from-video').attach('video', files.clip).field('format', 'm4a');

    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('m4a');
    expect(res.body.data.filename).toMatch(/\.m4a$/);
    expect(res.body.data.audio_copied).toBe(true);
    expect(res.body.data.quality_note).toBe('直接取出影片原本的 AAC 音軌，沒有重新編碼，音質跟影片相同');

    const m4a = readOutput(res.body.data.download_url);
    expect(m4a.subarray(4, 8).toString('ascii')).toBe('ftyp');
  });

  it('沒填格式時預設轉成 MP3', async () => {
    const res = await request(app).post('/audio/from-video').attach('video', files.clip);

    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('mp3');
  });

  it('沒有聲音的影片應回傳 400', async () => {
    // longClip 沒有音軌
    const res = await request(app).post('/audio/from-video').attach('video', files.longClip);

    expectError(res, 400, '這支影片沒有聲音，無法轉成音訊');
  });

  it('沒上傳檔案應回傳 400', async () => {
    const res = await request(app).post('/audio/from-video').field('format', 'mp3');

    expectError(res, 400, '請上傳影片');
  });

  it('上傳的不是影片（WAV）應回傳 400', async () => {
    const res = await request(app).post('/audio/from-video').attach('video', files.tone);

    expectError(res, 400, '只支援影片檔案（MP4 / MOV / WebM / AVI / MKV / WMV）');
  });

  it('不支援的輸出格式應回傳 400，並列出可用格式', async () => {
    const res = await request(app).post('/audio/from-video').attach('video', files.clip).field('format', 'flac');

    expectError(res, 400, '不支援的格式 "flac"，可用格式：mp3, m4a');
  });

  it('編碼不在白名單的影片應被擋下，並說明原因', async () => {
    const res = await request(app).post('/audio/from-video').attach('video', files.magicYuv);

    expectError(res, 400, '不支援這個檔案的編碼（magicyuv），請先用其他軟體轉成常見格式再上傳');
  });

  it('偽裝成影片的 HLS 播放清單（會去讀主機檔案）應被 ffprobe 白名單擋下', async () => {
    const res = await request(app)
      .post('/audio/from-video')
      .attach('video', files.hlsPlaylist, { filename: 'evil.m3u8', contentType: 'video/mp4' });

    expectError(res, 400, '無法辨識的影片內容，請確認檔案沒有損壞');
  });
});
