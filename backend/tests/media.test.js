// 重構前的安全網：把目前三支轉檔 API 的行為固定下來。
// 之後每一步重構都要讓這裡全部通過，才代表「功能沒有被改壞」
const fs = require('node:fs');
const path = require('path');
const request = require('supertest');
const sharp = require('sharp');
const { createTempDirs, createFixtures, removeTempDirs } = require('./helpers/fixtures');
const expectError = require('./helpers/expectError');

const PROJECT_ROOT = path.join(__dirname, '..');
const dirs = createTempDirs();

// ⚠️ 設定必須在 require('../app') 之前，因為 config 在載入時就會讀 process.env。
// 這裡刻意用「絕對路徑」：步驟 1 發現 /downloads 遇到絕對路徑會壞掉，
// 步驟 2 由 config/index.js 統一轉成絕對路徑後修好了，下方的下載測試會守住這個修正
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
process.env.MAX_IMAGE_SIZE_MB = '1';
process.env.MAX_AUDIO_SIZE_MB = '1';
process.env.MAX_VIDEO_SIZE_MB = '1';
process.env.CONVERT_LIMIT_PER_HOUR = '1000';
process.env.MAX_CONCURRENT_JOBS = '2';

const app = require('../app');

let files;

beforeAll(async () => {
  files = await createFixtures(dirs.fixtureDir);
});

afterAll(() => {
  removeTempDirs(dirs.root);
});

describe('安全性標頭（helmet）', () => {
  // 每個來源都要一字不差：以後如果不小心多放行了別的網站，或加回 unsafe-inline，這裡會失敗
  it('應送出 CSP，腳本只允許自己網站與 Google Analytics（不能有 unsafe-inline）', async () => {
    const res = await request(app).get('/health');
    const csp = res.headers['content-security-policy'];
    expect(csp).toBeDefined();
    const scriptSrc = csp.split(';').find((directive) => directive.startsWith('script-src '));
    // v6.9.0 起多一項 'wasm-unsafe-eval'：瀏覽器解碼 HEIC（libheif-js）需要，見 app.js 的說明
    expect(scriptSrc).toBe("script-src 'self' 'wasm-unsafe-eval' https://*.googletagmanager.com");
    expect(csp).toContain("object-src 'none'");
  });

  // 反向檢查（v6.9.0 新增）：'wasm-unsafe-eval' 跟 'unsafe-eval' 名字很像，
  // 以後就算有人連上面那行一起改，這裡也會擋下真正危險的兩項。
  // 用空白切成一項一項比對，'wasm-unsafe-eval' 不會被誤判成 'unsafe-eval'。
  // style-src 有 'unsafe-inline' 是刻意的（見 app.js），所以 'unsafe-inline' 只檢查 script-src
  it("CSP 不能有 'unsafe-eval'，script-src 也不能有 'unsafe-inline'", async () => {
    const res = await request(app).get('/health');
    const directives = res.headers['content-security-policy'].split(';').map((directive) => directive.trim());
    const allSources = directives.flatMap((directive) => directive.split(' '));
    expect(allSources).not.toContain("'unsafe-eval'");
    const scriptSources = directives.find((directive) => directive.startsWith('script-src ')).split(' ');
    expect(scriptSources).not.toContain("'unsafe-eval'");
    expect(scriptSources).not.toContain("'unsafe-inline'");
  });

  it('img-src 與 connect-src 只多放行 Google Analytics 送統計資料的網域', async () => {
    const res = await request(app).get('/health');
    const csp = res.headers['content-security-policy'];
    const directives = csp.split(';');
    const imgSrc = directives.find((directive) => directive.startsWith('img-src '));
    const connectSrc = directives.find((directive) => directive.startsWith('connect-src '));
    expect(imgSrc).toBe("img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com");
    expect(connectSrc).toBe(
      "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com"
    );
  });

  it('media-src 應允許 blob:，影片頁才能在上傳前讀取影片長度', async () => {
    const res = await request(app).get('/health');
    const csp = res.headers['content-security-policy'];
    const mediaSrc = csp.split(';').find((directive) => directive.startsWith('media-src '));
    expect(mediaSrc).toBe("media-src 'self' blob:");
  });

  it('不應洩漏 X-Powered-By: Express', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('GET /health', () => {
  it('應回傳 200 與服務狀態', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: 'success',
      data: {
        service: 'media-converter',
        resources: ['images', 'audio', 'videos'],
      },
    });
  });

  it('應帶有 helmet 安全性標頭，且不洩漏 X-Powered-By', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('GET /images/health、/audio/health、/videos/health', () => {
  it('三個資源都應回傳 200 與目前的檔案大小上限', async () => {
    const images = await request(app).get('/images/health');
    const audio = await request(app).get('/audio/health');
    const videos = await request(app).get('/videos/health');

    expect(images.body).toEqual({
      status: 'success',
      data: { service: 'image-optimizer', max_file_size_mb: 1 },
    });
    expect(audio.body).toEqual({
      status: 'success',
      data: { service: 'music-converter', max_file_size_mb: 1 },
    });
    expect(videos.body).toEqual({
      status: 'success',
      // 沒有設定 WEBM_MAX_DURATION_SEC 時，使用 config 的預設值 60 秒
      data: {
        service: 'video-converter',
        max_file_size_mb: 1,
        webm_max_duration_sec: 60,
        target_min_kbps: 100,
        gif_max_duration_sec: 10,
        gif_max_width: 480,
      },
    });
  });
});

describe('POST /images/process', () => {
  it('應把 JPG 轉成 WebP，回傳 201 與 { status, data } 格式（data 內 7 個欄位）', async () => {
    const res = await request(app)
      .post('/images/process')
      .attach('image', files.photo)
      .field('format', 'webp')
      .field('quality', '70');

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('success');
    const data = res.body.data;
    expect(Object.keys(data).sort()).toEqual([
      'download_url',
      'filename',
      'format',
      'image_url',
      'original_size',
      'output_size',
      'saved_percent',
    ]);
    expect(data.format).toBe('webp');
    // 16 bytes 亂數 = 32 個十六進位字元（下載網址就是存取權限，不能被猜到）
    expect(data.filename).toMatch(/^\d+-[0-9a-f]{32}\.webp$/);
    expect(data.original_size).toBe(fs.statSync(files.photo).size);
    expect(typeof data.output_size).toBe('number');
    expect(typeof data.saved_percent).toBe('number');
    expect(data.image_url).toBe(`/downloads/${data.filename}`);
    expect(data.download_url).toBe(`/downloads/${data.filename}`);
  });

  it('轉檔結果應可以從 download_url 下載', async () => {
    const convert = await request(app).post('/images/process').attach('image', files.photo);
    const download = await request(app).get(convert.body.data.download_url);

    expect(download.status).toBe(200);
    expect(download.headers['content-type']).toBe('image/webp');
  });

  it('下載已不存在（例如已被自動清理）的檔案應回傳 404，而不是首頁 HTML', async () => {
    const res = await request(app).get('/downloads/1700000000000-deadbeef.webp');
    expectError(res, 404, '檔案不存在或已過期，請重新轉檔');
  });

  it('format 傳 jpg 應統一成 jpeg', async () => {
    const res = await request(app)
      .post('/images/process')
      .attach('image', files.photo)
      .field('format', 'jpg');

    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('jpeg');
  });

  it('maxWidth 比原圖寬時不應放大', async () => {
    const res = await request(app)
      .post('/images/process')
      .attach('image', files.photo)
      .field('format', 'png')
      .field('maxWidth', '4000');

    expect(res.status).toBe(201);
  });

  it.each(['jpeg', 'webp', 'png'])('手機直拍的照片轉成 %s 應維持直的（依 EXIF 方向轉正）', async (format) => {
    const res = await request(app)
      .post('/images/process')
      .field('format', format)
      .attach('image', files.portrait);
    expect(res.status).toBe(201);

    const outputPath = path.join(dirs.outputDir, res.body.data.filename);
    const { data, info } = await sharp(outputPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([200, 400]);
    // 只看寬高分不出「轉錯方向」，所以再確認上半邊是紅色、下半邊是藍色
    const topRed = data[(50 * info.width + 100) * info.channels];
    const bottomBlue = data[(350 * info.width + 100) * info.channels + 2];
    expect(topRed).toBeGreaterThan(200);
    expect(bottomBlue).toBeGreaterThan(200);
  });

  it('沒有上傳圖片應回傳 400', async () => {
    const res = await request(app).post('/images/process').field('quality', '80');
    expectError(res, 400, '請上傳圖片');
  });

  it('上傳非圖片檔應回傳 400', async () => {
    const res = await request(app).post('/images/process').attach('image', files.text);
    expectError(res, 400, '只支援圖片檔案');
  });

  it('不支援的輸出格式應回傳 400', async () => {
    const res = await request(app)
      .post('/images/process')
      .attach('image', files.photo)
      .field('format', 'gif');
    expectError(res, 400, '不支援的格式 "gif"，可用格式：webp, jpeg, png');
  });

  it.each(['0', '101', 'abc'])('quality 為 %s 應回傳 400', async (quality) => {
    const res = await request(app)
      .post('/images/process')
      .attach('image', files.photo)
      .field('quality', quality);
    expectError(res, 400, '品質請輸入 1 到 100');
  });

  // 1.5：小數以前會一路傳進 sharp 才失敗變成 500，現在由 Number.isInteger 擋下
  it.each(['-5', '1.5', 'abc'])('maxWidth 為 %s 應回傳 400', async (maxWidth) => {
    const res = await request(app)
      .post('/images/process')
      .attach('image', files.photo)
      .field('maxWidth', maxWidth);
    expectError(res, 400, 'maxWidth 必須是正整數');
  });

  it.each([
    ['SVG', 'svgAsPng'],
    ['AVIF', 'avifAsPng'],
  ])('內容是 %s、卻宣稱是 PNG 的檔案應回傳 400', async (label, fixtureName) => {
    const res = await request(app)
      .post('/images/process')
      .attach('image', files[fixtureName], { contentType: 'image/png' });
    expectError(res, 400, '無法辨識的圖片內容，請確認檔案沒有損壞');
  });

  it('HEIC 應能轉成 WebP', async () => {
    const res = await request(app).post('/images/process').attach('image', files.heic);
    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('webp');
  });

  it('HEIC 圖片炸彈應在解碼前就回傳 413（不先配置幾百 MB 記憶體）', async () => {
    const res = await request(app).post('/images/process').attach('image', files.heicBomb);
    expectError(res, 413, '圖片解析度太大，請上傳較小的圖片');
  });

  it('檔案超過上限應回傳 413', async () => {
    const res = await request(app).post('/images/process').attach('image', files.bigImage);
    expectError(res, 413, '圖片太大，請上傳較小的檔案');
  });

  it('圖片炸彈（解析度超過上限）應回傳 413', async () => {
    const res = await request(app).post('/images/process').attach('image', files.bomb);
    expectError(res, 413, '圖片解析度太大，請上傳較小的圖片');
  });

  it('格式壞掉的上傳請求應回傳 500，且不洩漏內部錯誤訊息', async () => {
    const res = await request(app)
      .post('/images/process')
      .set('Content-Type', 'multipart/form-data; boundary=XYZ')
      .send('--XYZ\r\nContent-Disposition: form-data; name="image"; filename="a.jpg"\r\n\r\nabc');
    expectError(res, 500, '檔案上傳失敗，請稍後再試');
  });
});

describe('POST /audio/process', () => {
  it('應把 WAV 轉成 MP3，回傳 201 與音樂專屬欄位', async () => {
    const res = await request(app)
      .post('/audio/process')
      .attach('audio', files.tone)
      .field('format', 'mp3')
      .field('quality', '80');

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('success');
    const data = res.body.data;
    expect(data.format).toBe('mp3');
    expect(data.filename).toMatch(/\.mp3$/);
    expect(data.audio_url).toBe(`/downloads/${data.filename}`);
    expect(data.download_url).toBe(`/downloads/${data.filename}`);
    expect(data.apple_music_compatible).toBe(true);
    expect(data.quality_note).toBe('位元率約 272kbps');
    expect(data.sample_rate_applied).toBe(null);
  });

  it('沒指定 format 時預設轉成 aac（m4a 容器）', async () => {
    const res = await request(app).post('/audio/process').attach('audio', files.tone);

    expect(res.status).toBe(201);
    expect(res.body.data.format).toBe('aac');
    expect(res.body.data.filename).toMatch(/\.m4a$/);
  });

  it('flac 不是 Apple Music 原生相容格式', async () => {
    const res = await request(app)
      .post('/audio/process')
      .attach('audio', files.tone)
      .field('format', 'flac');

    expect(res.status).toBe(201);
    expect(res.body.data.apple_music_compatible).toBe(false);
  });

  it('sampleRate 低於原始取樣率時才套用', async () => {
    const res = await request(app)
      .post('/audio/process')
      .attach('audio', files.tone)
      .field('format', 'wav')
      .field('sampleRate', '22050');

    expect(res.status).toBe(201);
    expect(res.body.data.sample_rate_applied).toBe(22050);
  });

  it('沒有上傳音樂應回傳 400', async () => {
    const res = await request(app).post('/audio/process').field('format', 'mp3');
    expectError(res, 400, '請上傳音樂檔案');
  });

  it('上傳非音樂檔應回傳 400', async () => {
    const res = await request(app).post('/audio/process').attach('audio', files.text);
    expectError(res, 400, '只支援音樂檔案（FLAC / MP3 / AAC / ALAC / WAV）');
  });

  it('不支援的輸出格式應回傳 400', async () => {
    const res = await request(app)
      .post('/audio/process')
      .attach('audio', files.tone)
      .field('format', 'ogg');
    expectError(res, 400, '不支援的格式 "ogg"，可用格式：mp3, aac, alac, wav, flac');
  });

  it.each(['-1', '44100.5'])('sampleRate 為 %s 應回傳 400', async (sampleRate) => {
    const res = await request(app)
      .post('/audio/process')
      .attach('audio', files.tone)
      .field('sampleRate', sampleRate);
    expectError(res, 400, 'sampleRate 必須是正整數（例如 44100 或 48000）');
  });

  it('偽裝成音樂的 HLS 播放清單（會去讀主機檔案）應被 ffprobe 白名單擋下', async () => {
    const res = await request(app)
      .post('/audio/process')
      .attach('audio', files.hlsPlaylist, { filename: 'evil.m3u8', contentType: 'audio/mpeg' });
    expectError(res, 400, '無法辨識的音樂內容，請確認檔案沒有損壞');
  });
});

describe('POST /videos/process', () => {
  it('應把影片轉成 MP4，回傳 201 與 qualityNote', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('format', 'mp4')
      .field('quality', '80');

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('success');
    const data = res.body.data;
    expect(data.format).toBe('mp4');
    expect(data.filename).toMatch(/\.mp4$/);
    expect(data.video_url).toBe(`/downloads/${data.filename}`);
    expect(data.download_url).toBe(`/downloads/${data.filename}`);
    expect(data.quality_note).toBe('CRF 20（固定品質模式，位元率依畫面內容自動調整）');
  });

  it('轉成 avi 時位元率應依解析度換算', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('format', 'avi');

    expect(res.status).toBe(201);
    expect(res.body.data.quality_note).toMatch(/^影像位元率約 \d+kbps（依 320x240 解析度換算）$/);
  });

  it('沒有上傳影片應回傳 400', async () => {
    const res = await request(app).post('/videos/process').field('format', 'mp4');
    expectError(res, 400, '請上傳影片');
  });

  it('上傳非影片檔應回傳 400', async () => {
    const res = await request(app).post('/videos/process').attach('video', files.text);
    expectError(res, 400, '只支援影片檔案');
  });

  it('不支援的輸出格式應回傳 400', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('format', 'flv');
    // aws-v6.12.0 起 gif 是支援的輸出格式（只取一小段），所以改用 flv 測「不支援」
    expectError(res, 400, '不支援的格式 "flv"，可用格式：mp4, webm, mov, avi, wmv, gif');
  });

  it('檔案超過上限應回傳 413', async () => {
    const res = await request(app).post('/videos/process').attach('video', files.bigVideo);
    expectError(res, 413, '影片太大，請上傳較小的檔案');
  });

  it('maxWidth 為小數應回傳 400', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.clip)
      .field('maxWidth', '1.5');
    expectError(res, 400, 'maxWidth 必須是正整數');
  });

  it('偽裝成影片的 HLS 播放清單（會去讀主機檔案）應被 ffprobe 白名單擋下', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.hlsPlaylist, { filename: 'evil.m3u8', contentType: 'video/mp4' });
    expectError(res, 400, '無法辨識的影片內容，請確認檔案沒有損壞');
  });

  it('只有音訊、沒有影像的檔案不算影片', async () => {
    const res = await request(app)
      .post('/videos/process')
      .attach('video', files.tone, { filename: 'tone.mp4', contentType: 'video/mp4' });
    expectError(res, 400, '無法辨識的影片內容，請確認檔案沒有損壞');
  });
});

describe('不存在的 API 路由', () => {
  it('POST 到不存在的路徑應回傳 404', async () => {
    const res = await request(app).post('/not-exist');
    expectError(res, 404, '無此路由');
  });

  it('POST 到前端頁面路徑（例如 /video）也應回傳 404，不能拿到首頁', async () => {
    const res = await request(app).post('/video');
    expectError(res, 404, '無此路由');
  });
});

describe('GET 前端頁面（SPA fallback）', () => {
  it('前端路徑應回傳 index.html；還沒 build 時回傳 503 提示', async () => {
    // fallback 是不寫路徑的 app.use，多層路徑也要能接住
    const res = await request(app).get('/video');
    const nested = await request(app).get('/some/nested/page');
    const hasBuild = fs.existsSync(path.join(PROJECT_ROOT, 'public', 'index.html'));

    if (hasBuild) {
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      // 後端有把這一頁的標題填進 index.html（資料來自 seo-pages.json）
      expect(res.text).toContain('<title>線上影片壓縮與轉檔');
      // 不存在的頁面一樣由 fallback 接住、回 HTML（不是 API 的 JSON 404），
      // 但狀態碼要是 404 並加上 noindex，避免 Google 把它當成正常頁面（軟 404）
      expect(nested.status).toBe(404);
      expect(nested.headers['content-type']).toMatch(/text\/html/);
      expect(nested.text).toContain('noindex');
    } else {
      expect(res.status).toBe(503);
      expect(nested.status).toBe(503);
    }
  });

  // SSG（aws-v6.14.0）：有 build 時，原始 HTML 裡就要有這一頁的內容，不只是空的 <div id="root"></div>
  it('有 build 時，首頁、工具頁、404 的原始 HTML 應已含該頁內容', async () => {
    const hasPrerendered = fs.existsSync(path.join(PROJECT_ROOT, 'public', 'prerendered', 'index.html'));
    if (!hasPrerendered) {
      return;
    }
    const home = await request(app).get('/');
    const video = await request(app).get('/video');
    const missing = await request(app).get('/no-such-page');

    expect(home.status).toBe(200);
    expect(home.text).toContain('探索你的冒險工具包');
    expect(video.text).toContain('<h1');
    expect(video.text).toContain('影片格式轉換');
    expect(video.text).not.toContain('<div id="root"></div>');
    // 不存在的網址：404 + noindex，內容是「找不到頁面」，不能是首頁
    expect(missing.status).toBe(404);
    expect(missing.text).toContain('noindex');
    expect(missing.text).not.toContain('探索你的冒險工具包');
  });

  // aws-v6.14.1：改送「找不到頁面」的網頁，不是 API 的 JSON 錯誤
  it('預先產生的檔案不能直接用 /prerendered/... 打開（避免同一頁有兩個網址），應送 404 網頁', async () => {
    const res = await request(app).get('/prerendered/about.html');
    // 網址去掉 /prerendered 剛好是存在的頁面（/about），也一樣要 404，不能送出關於頁
    const looksLikePage = await request(app).get('/prerendered/about');
    const hasBuild = fs.existsSync(path.join(PROJECT_ROOT, 'public', 'index.html'));

    if (hasBuild) {
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain('noindex');
      expect(looksLikePage.status).toBe(404);
      expect(looksLikePage.text).toContain('noindex');
    } else {
      expect(res.status).toBe(503);
      expect(looksLikePage.status).toBe(503);
    }
  });

  it('POST 到 /prerendered/... 應回傳 API 的 404', async () => {
    const res = await request(app).post('/prerendered/about.html');
    expectError(res, 404, '無此路由');
  });
});
