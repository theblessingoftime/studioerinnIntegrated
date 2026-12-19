// 影音編碼白名單：名單以外的編碼不能讓 ffmpeg / ffprobe 讀取（原因見 utils/mediaWhitelist.js）
const fs = require('node:fs');
const path = require('path');
const { spawnSync } = require('node:child_process');
const request = require('supertest');
const { createTempDirs, createFixtures, removeTempDirs, runFfmpeg } = require('./helpers/fixtures');
const expectError = require('./helpers/expectError');

const dirs = createTempDirs();

// ⚠️ 設定必須在 require('../app') 之前，因為 config 在載入時就會讀 process.env
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.CONVERT_LIMIT_PER_HOUR = '1000';
process.env.MAX_CONCURRENT_JOBS = '2';

const app = require('../app');
const config = require('../config');
const { INPUT_SAFETY_ARGS, findBlockedCodec } = require('../utils/mediaWhitelist');

const ffmpegPath = config.get('media.ffmpegPath') || require('ffmpeg-static');
const ffprobePath = config.get('media.ffprobePath') || require('ffprobe-static').path;

const TEST_VIDEO = ['-f', 'lavfi', '-i', 'testsrc=size=128x96:rate=10'];
const TEST_AUDIO = ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1'];
const UNSUPPORTED_MESSAGE = '不支援這個檔案的編碼（magicyuv），請先用其他軟體轉成常見格式再上傳';

let files;

// 產生指定編碼的測試檔，回傳路徑
function makeFile(filename, args) {
  const filePath = path.join(dirs.fixtureDir, filename);
  runFfmpeg([...args, '-t', '1', filePath]);
  return filePath;
}

beforeAll(async () => {
  files = await createFixtures(dirs.fixtureDir);
});

afterAll(() => {
  removeTempDirs(dirs.root);
});

describe('名單以外的編碼', () => {
  it('上傳 MagicYUV 影片應回傳 400，而且不留下任何檔案', async () => {
    const res = await request(app).post('/videos/process').attach('video', files.magicYuv);
    expectError(res, 400, UNSUPPORTED_MESSAGE);
    expect(fs.readdirSync(dirs.outputDir)).toEqual([]);
  });

  it('改副檔名、改 mimetype 也不能繞過', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.magicYuv, { filename: 'holiday.mp4', contentType: 'video/mp4' });
    expectError(res, 400, UNSUPPORTED_MESSAGE);
  });

  // 上面兩個測試只看得到「controller 有拒絕」。這裡直接執行 ffmpeg / ffprobe，
  // 確認解碼器真的沒有被啟動：就算 controller 的檢查以後被改掉，這一層還是擋得住
  it.each([
    ['ffmpeg', ffmpegPath, ['-f', 'null', '-']],
    ['ffprobe', ffprobePath, []],
  ])('%s 應拒絕啟動名單以外的解碼器', (name, binary, outputArgs) => {
    const result = spawnSync(binary, [...INPUT_SAFETY_ARGS, '-i', files.magicYuv, ...outputArgs], {
      encoding: 'utf8',
    });
    expect(result.stderr).toContain('Codec (magicyuv) not on whitelist');
  });

  it('ffmpeg 應拒絕讀取網址', () => {
    const result = spawnSync(
      ffmpegPath,
      [...INPUT_SAFETY_ARGS, '-i', 'http://127.0.0.1:9/test.mp4', '-f', 'null', '-'],
      { encoding: 'utf8' }
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/not on whitelist/);
  });
});

describe('使用者常用的編碼都要能轉檔', () => {
  it.each([
    ['H.264 + AAC（MP4）', 'h264.mp4', ['-c:v', 'libx264', '-c:a', 'aac']],
    ['HEVC（iPhone 的 MOV）', 'hevc.mov', ['-c:v', 'libx265', '-tag:v', 'hvc1', '-c:a', 'aac']],
    ['H.264 + PCM（相機的 MOV）', 'pcm.mov', ['-c:v', 'libx264', '-c:a', 'pcm_s16le']],
    ['ProRes（MOV）', 'prores.mov', ['-c:v', 'prores_ks', '-c:a', 'pcm_s24le']],
    ['VP9 + Opus（WebM）', 'vp9.webm', ['-c:v', 'libvpx-vp9', '-c:a', 'libopus']],
    ['VP8 + Vorbis（WebM）', 'vp8.webm', ['-c:v', 'libvpx', '-c:a', 'libvorbis']],
    ['AV1（MKV）', 'av1.mkv', ['-c:v', 'libaom-av1', '-cpu-used', '8', '-c:a', 'aac']],
    ['MPEG-4 + MP3（舊的 AVI）', 'mpeg4.avi', ['-c:v', 'mpeg4', '-c:a', 'libmp3lame']],
    ['Motion JPEG（舊行車紀錄器的 AVI）', 'mjpeg.avi', ['-c:v', 'mjpeg', '-pix_fmt', 'yuvj420p', '-c:a', 'adpcm_ima_wav']],
    ['WMV2 + WMA2（WMV）', 'wmv2.wmv', ['-c:v', 'wmv2', '-c:a', 'wmav2']],
  ])('影片：%s', async (name, filename, codecArgs) => {
    let pixelFormat = ['-pix_fmt', 'yuv420p'];
    if (codecArgs.includes('prores_ks')) {
      pixelFormat = ['-pix_fmt', 'yuv422p10le']; // ProRes 只接受 10-bit
    }
    const file = makeFile(filename, [...TEST_VIDEO, ...TEST_AUDIO, ...pixelFormat, ...codecArgs]);
    const res = await request(app).post('/videos/process').attach('video', file).field('format', 'mp4');
    expect(res.body.message).toBeUndefined();
    expect(res.status).toBe(201);
  });

  it.each([
    ['MP3', 'a.mp3', ['-c:a', 'libmp3lame']],
    ['AAC（M4A）', 'a.m4a', ['-c:a', 'aac']],
    ['ALAC（M4A）', 'alac.m4a', ['-c:a', 'alac']],
    ['FLAC', 'a.flac', ['-c:a', 'flac']],
    ['WAV 16-bit', 'a16.wav', ['-c:a', 'pcm_s16le']],
    ['WAV 24-bit', 'a24.wav', ['-c:a', 'pcm_s24le']],
    ['WAV 32-bit 浮點數', 'a32.wav', ['-c:a', 'pcm_f32le']],
  ])('音樂：%s', async (name, filename, codecArgs) => {
    const file = makeFile(filename, [...TEST_AUDIO, ...codecArgs]);
    const res = await request(app).post('/audio/process').attach('audio', file).field('format', 'mp3');
    expect(res.body.message).toBeUndefined();
    expect(res.status).toBe(201);
  });

  it('音樂檔內嵌封面圖時也能轉檔', async () => {
    const file = makeFile('cover.mp3', [
      ...TEST_AUDIO, '-i', files.photo, '-map', '0:a', '-map', '1:v',
      '-c:a', 'libmp3lame', '-c:v', 'png', '-disposition:v', 'attached_pic',
    ]);
    const res = await request(app).post('/audio/process').attach('audio', file).field('format', 'aac');
    expect(res.status).toBe(201);
  });

  it('帶有文字字幕的 MKV 也能轉檔', async () => {
    const subtitle = path.join(dirs.fixtureDir, 'sub.srt');
    fs.writeFileSync(subtitle, '1\n00:00:00,000 --> 00:00:01,000\n測試字幕\n');
    const file = makeFile('subtitle.mkv', [
      ...TEST_VIDEO, '-i', subtitle, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-c:s', 'srt',
    ]);
    const res = await request(app).post('/videos/process').attach('video', file).field('format', 'mp4');
    expect(res.status).toBe(201);
  });
});

describe('findBlockedCodec', () => {
  it('應從 ffprobe 的錯誤訊息取出被擋下的編碼名稱', () => {
    const message = "ffprobe exited with code 1\n[magicyuv @ 0x1] Codec (magicyuv) not on whitelist 'h264,hevc'";
    expect(findBlockedCodec(message)).toBe('magicyuv');
  });

  it('其他原因的失敗應回傳 null', () => {
    expect(findBlockedCodec('ffprobe exited with code 1\nInvalid data found')).toBeNull();
  });
});
