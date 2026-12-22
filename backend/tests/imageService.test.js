// imageService 的單元測試：直接測 service，不經過 HTTP。
// 為什麼需要：HEIC 炸彈就算沒有「解碼前先檢查寬高」，sharp 的 limitInputPixels 之後也會擋，
// API 一樣回 413，從外面看不出差別——差別在於記憶體已經被吃掉幾百 MB。
// 所以這裡把 heic-decode 換成假的（jest.mock），直接確認「太大時根本沒有呼叫 decode()」
const fs = require('node:fs');
const os = require('node:os');
const path = require('path');

const SVG_CONTENT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10"/></svg>';

const mockDecode = jest.fn();
const mockDispose = jest.fn();
let mockSize = { width: 400, height: 300 };

jest.mock('heic-decode', () => ({
  all: jest.fn(async () => {
    const images = [{ width: mockSize.width, height: mockSize.height, decode: mockDecode }];
    images.dispose = mockDispose;
    return images;
  }),
}));

const imageService = require('../services/imageService');

// 內容不重要（heic-decode 是假的），只需要一個讀得到的檔案
const heicFile = {
  filepath: path.join(__dirname, 'fixtures', 'small.heic'),
};

beforeEach(() => {
  mockDecode.mockReset();
  mockDispose.mockReset();
});

describe('imageService.convertImage（HEIC）', () => {
  it('超過像素上限時，應在解碼前就拒絕，而且有釋放記憶體', async () => {
    mockSize = { width: 8000, height: 7000 }; // 5,600 萬像素 > 5,000 萬上限

    const promise = imageService.convertImage({
      inputPath: heicFile.filepath,
      inputType: 'heic',
      outputPath: '/tmp/never-written.webp',
      format: 'webp',
      quality: 80,
      maxWidth: 0,
    });

    await expect(promise).rejects.toMatchObject({ code: 'PIXEL_LIMIT' });
    expect(mockDecode).not.toHaveBeenCalled();
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });

  it('HEIC 的上限比其他格式低（3,000 萬像素）：4,800 萬像素的 HEIC 應被拒絕', async () => {
    mockSize = { width: 8064, height: 6048 };
    const promise = imageService.convertImageToTargetSize({
      inputPath: heicFile.filepath,
      inputType: 'heic',
      outputPath: '/tmp/never-written.jpg',
      targetSizeKB: 5000,
      maxWidth: 0,
      originalSize: 1000,
    });
    await expect(promise).rejects.toMatchObject({ code: 'PIXEL_LIMIT' });
    expect(mockDecode).not.toHaveBeenCalled();
  });

  it('HEIC 應一次只處理一張，而且前一張失敗時下一張仍會繼續', async () => {
    mockSize = { width: 2, height: 2 };
    let running = 0;
    let maxRunning = 0;
    mockDecode.mockImplementation(async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((resolve) => setImmediate(resolve));
      running -= 1;
      throw new Error('假的解碼失敗');
    });
    const options = { inputPath: heicFile.filepath, inputType: 'heic', outputPath: '/tmp/x.webp', format: 'webp', quality: 80 };
    const results = await Promise.allSettled([1, 2, 3].map(() => imageService.convertImage(options)));
    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected', 'rejected']);
    expect(mockDecode).toHaveBeenCalledTimes(3);
    expect(maxRunning).toBe(1);
  });

  it('isPixelLimitError 應同時認得 HEIC 與 sharp 的錯誤', () => {
    const heicError = Object.assign(new Error('x'), { code: 'PIXEL_LIMIT' });
    const sharpError = new Error('Input image exceeds pixel limit');
    expect(imageService.isPixelLimitError(heicError)).toBe(true);
    expect(imageService.isPixelLimitError(sharpError)).toBe(true);
    expect(imageService.isPixelLimitError(new Error('other'))).toBe(false);
  });
});

// v6.9.0：前端畫面寫「高畫質（無損）」，上傳處理時也要真的無損。
// 用調色盤（palette）判斷：sharp 減色後輸出的 PNG 會是調色盤格式，無損的不會
describe('imageService.convertImage（PNG 的高畫質是無損）', () => {
  const sharp = require('sharp');
  let tmpDir;
  let inputPath;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'png-lossless-'));
    inputPath = path.join(tmpDir, 'gradient.png');
    // 漸層有幾千種顏色，減色後一定看得出差別
    const width = 64;
    const height = 64;
    const pixels = Buffer.alloc(width * height * 3);
    for (let i = 0; i < width * height; i += 1) {
      pixels[i * 3] = i % 256;
      pixels[i * 3 + 1] = Math.floor(i / 16) % 256;
      pixels[i * 3 + 2] = 128;
    }
    await sharp(pixels, { raw: { width, height, channels: 3 } }).png().toFile(inputPath);
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it.each([
    [90, false],
    [100, false],
    [80, true],
    [40, true],
  ])('quality %d 時，是否減色應為 %s', async (quality, expectPalette) => {
    const outputPath = path.join(tmpDir, `out-${quality}.png`);
    await imageService.convertImage({ inputPath, inputType: 'png', outputPath, format: 'png', quality, maxWidth: 0 });
    const metadata = await sharp(outputPath).metadata();
    expect(Boolean(metadata.isPalette)).toBe(expectPalette);
  });
});

describe('imageService.detectImageType（看檔案內容判斷格式）', () => {
  it('應認得真正的 HEIC', () => {
    expect(imageService.detectImageType(heicFile.filepath)).toBe('heic');
  });

  it('SVG 內容應回傳 null', () => {
    const svgPath = path.join(os.tmpdir(), `svg-${Date.now()}.png`);
    fs.writeFileSync(svgPath, SVG_CONTENT);
    try {
      expect(imageService.detectImageType(svgPath)).toBe(null);
    } finally {
      fs.unlinkSync(svgPath);
    }
  });
});

// 第二道防線：就算 detectImageType 被繞過，sharp 也不能解析 SVG。
// require imageService 時就會執行 sharp.block，之後整個程式的 sharp 都受限制
describe('sharp.block（停用 JPEG / PNG / WebP 以外的解析器）', () => {
  it('sharp 應拒絕解析 SVG', async () => {
    const sharp = require('sharp');
    await expect(sharp(Buffer.from(SVG_CONTENT)).metadata()).rejects.toThrow();
  });

  it('sharp 仍可解析 PNG', async () => {
    const sharp = require('sharp');
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } })
      .png()
      .toBuffer();
    await expect(sharp(png).metadata()).resolves.toMatchObject({ format: 'png' });
  });
});
