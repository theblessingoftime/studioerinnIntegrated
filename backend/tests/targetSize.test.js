// 「目標檔案大小」的測試：使用者指定 KB，後端自動找品質，必要時縮小尺寸
const path = require('path');
const request = require('supertest');
const sharp = require('sharp');
const { createTempDirs, removeTempDirs } = require('./helpers/fixtures');
const expectError = require('./helpers/expectError');

const dirs = createTempDirs();

// ⚠️ 要在 require('../app') 之前設定（config 在載入時就讀 process.env）
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.MAX_IMAGE_SIZE_MB = '20';
process.env.CONVERT_LIMIT_PER_HOUR = '1000';

const app = require('../app');

const RANGE_MESSAGE = '目標檔案大小請輸入 20 KB 到 20 MB（20000 KB）之間的整數';

const files = {
  noisy: path.join(dirs.fixtureDir, 'noisy.jpg'),
  noisyPortrait: path.join(dirs.fixtureDir, 'noisy-portrait.jpg'),
  small: path.join(dirs.fixtureDir, 'small.jpg'),
  transparent: path.join(dirs.fixtureDir, 'transparent.png'),
  wide: path.join(dirs.fixtureDir, 'wide.png'),
};

// 雜訊圖很難壓縮，才測得出「降品質」和「縮小尺寸」有沒有作用
function noise(width, height) {
  return sharp({
    create: { width, height, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 40 } },
  });
}

beforeAll(async () => {
  await noise(1600, 1200).jpeg({ quality: 95 }).toFile(files.noisy);
  await noise(800, 600).withMetadata({ orientation: 6 }).jpeg({ quality: 90 }).toFile(files.noisyPortrait);
  await noise(400, 300).jpeg({ quality: 60 }).toFile(files.small);
  await sharp({ create: { width: 300, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .png()
    .toFile(files.transparent);
  await sharp({ create: { width: 6000, height: 1000, channels: 3, background: '#3366cc' } }).png().toFile(files.wide);
});

afterAll(() => {
  removeTempDirs(dirs.root);
});

function convert(filePath, fields) {
  let req = request(app).post('/images/process');
  Object.entries(fields).forEach(([key, value]) => {
    req = req.field(key, value);
  });
  return req.attach('image', filePath);
}

function outputOf(res) {
  return path.join(dirs.outputDir, res.body.data.filename);
}

describe('POST /images/process（targetSizeKB）', () => {
  it('只降品質就做得到時，應維持原本的尺寸', async () => {
    const res = await convert(files.noisy, { targetSizeKB: '900' });
    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('jpeg'); // 沒填 format 時預設 jpeg，不是 webp
    expect(res.body.data.output_size).toBeLessThanOrEqual(900 * 1000);
    expect([res.body.data.output_width, res.body.data.output_height]).toEqual([1600, 1200]);
    expect(res.body.data.quality_used).toBeGreaterThanOrEqual(50);
  });

  it('應選到「不超過目標的最高品質」：品質再加 1 就會超過', async () => {
    const res = await convert(files.noisy, { targetSizeKB: '900' });
    const quality = res.body.data.quality_used;
    expect(quality).toBeLessThan(90);
    const oneStepHigher = await sharp(files.noisy).jpeg({ quality: quality + 1 }).toBuffer();
    expect(oneStepHigher.length).toBeGreaterThan(900 * 1000);
  });

  it('最低品質仍太大時應等比例縮小尺寸', async () => {
    const res = await convert(files.noisy, { targetSizeKB: '100' });
    expect(res.status).toBe(201);
    const { output_size: size, output_width: width, output_height: height } = res.body.data;
    expect(size).toBeLessThanOrEqual(100 * 1000);
    expect(width).toBeLessThan(1600);
    expect(width / height).toBeCloseTo(4 / 3, 1);
    // 回報的尺寸要跟實際檔案一致
    const metadata = await sharp(outputOf(res)).metadata();
    expect([metadata.width, metadata.height, metadata.format]).toEqual([width, height, 'jpeg']);
  });

  it('直拍的照片應先轉正', async () => {
    const res = await convert(files.noisyPortrait, { targetSizeKB: '2000' });
    expect([res.body.data.output_width, res.body.data.output_height]).toEqual([600, 800]);
  });

  it('原圖已經比目標小時，不應越壓越大', async () => {
    const res = await convert(files.small, { targetSizeKB: '5000' });
    expect(res.status).toBe(201);
    expect(res.body.data.output_size).toBeLessThanOrEqual(res.body.data.original_size);
  });

  it('透明背景應補成白色，不是黑色', async () => {
    const res = await convert(files.transparent, { targetSizeKB: '500' });
    const { data } = await sharp(outputOf(res)).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBeGreaterThan(250);
  });

  it('長邊應縮到 5000 像素以內；maxWidth 較小時以 maxWidth 為準', async () => {
    const wide = await convert(files.wide, { targetSizeKB: '5000' });
    expect(wide.body.data.output_width).toBe(5000);
    const limited = await convert(files.wide, { targetSizeKB: '5000', maxWidth: '1200' });
    expect(limited.body.data.output_width).toBe(1200);
  });

  it.each(['19', '20001', '0', '-5', '1.5', 'abc'])('targetSizeKB 為 %s 時應回傳 400', async (value) => {
    const res = await convert(files.small, { targetSizeKB: value });
    expectError(res, 400, RANGE_MESSAGE);
  });

  it.each(['webp', 'png'])('指定目標大小又選 %s 應回傳 400', async (format) => {
    const res = await convert(files.small, { targetSizeKB: '500', format });
    expectError(res, 400, '指定目標檔案大小時，輸出格式只支援 JPEG');
  });

  it('沒有指定 targetSizeKB 時，回應不應多出新欄位（不影響原本的用法）', async () => {
    const res = await convert(files.small, { format: 'jpeg' });
    expect(res.status).toBe(201);
    expect(res.body.data).not.toHaveProperty('quality_used');
    expect(res.body.data).not.toHaveProperty('output_width');
  });
});

describe('壓不到指定大小時', () => {
  it('應丟出 TARGET_SIZE_UNREACHABLE，controller 會轉成 400', async () => {
    const imageService = require('../services/imageService');
    // 20 KB 是 API 的下限；這裡直接呼叫 service，用 1 KB 逼出「怎麼縮都做不到」
    const promise = imageService.convertImageToTargetSize({
      inputPath: files.noisy,
      inputType: 'jpeg',
      outputPath: path.join(dirs.outputDir, 'never-written.jpg'),
      targetSizeKB: 1,
      maxWidth: 0,
      originalSize: 10_000_000,
    });
    await expect(promise).rejects.toMatchObject({ code: 'TARGET_SIZE_UNREACHABLE' });
  });
});
