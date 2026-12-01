// 「全部下載」：POST /downloads/zip 發下載票、GET /downloads/zip/:token 串流 ZIP
const fs = require('node:fs');
const path = require('path');
const crypto = require('crypto');
const request = require('supertest');
const { createTempDirs, removeTempDirs } = require('./helpers/fixtures');
const expectError = require('./helpers/expectError');
const readZip = require('./helpers/readZip');

const dirs = createTempDirs();
process.env.UPLOAD_DIR = dirs.uploadDir;
process.env.OUTPUT_DIR = dirs.outputDir;
// 這個檔案會申請很多次打包；次數上限另外在 rateLimit.test.js 測
process.env.ZIP_LIMIT_PER_HOUR = '1000';

const app = require('../app');
const zipService = require('../services/zipService');

// 直接在 output/ 放一個「轉檔結果」，檔名格式跟 createOutputFile 一樣。
// ZIP 不在乎內容是不是真的圖片，這裡用文字當內容，比對起來比較直觀
function createOutput(extension, content) {
  const filename = `${Date.now()}-${crypto.randomBytes(16).toString('hex')}.${extension}`;
  fs.writeFileSync(path.join(dirs.outputDir, filename), content);
  return filename;
}

// supertest 預設不會把 application/zip 收成 Buffer，這裡自己收
function binaryParser(res, callback) {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

async function postZip(files) {
  return request(app).post('/downloads/zip').send({ files });
}

async function downloadZip(files) {
  const ticket = await postZip(files);
  expect(ticket.status).toBe(201);
  const res = await request(app)
    .get(ticket.body.data.download_url)
    .buffer(true)
    .parse(binaryParser);
  return { ticket, res, entries: readZip(res.body) };
}

afterAll(() => {
  removeTempDirs(dirs.root);
});

describe('POST /downloads/zip', () => {
  it('應回傳 201 與下載網址、檔案數、總大小', async () => {
    const photo = createOutput('webp', 'photo-data');
    const song = createOutput('mp3', 'song-data!');

    const res = await postZip([
      { filename: photo, name: '旅行照片-compressed.webp' },
      { filename: song, name: '生日歌.mp3' },
    ]);

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('success');
    expect(res.body.data.download_url).toMatch(/^\/downloads\/zip\/[0-9a-f]{32}$/);
    expect(res.body.data.file_count).toBe(2);
    expect(res.body.data.total_size).toBe('photo-data'.length + 'song-data!'.length);
  });

  it('沒有 body 應回 400', async () => {
    const res = await request(app).post('/downloads/zip');
    expectError(res, 400, '請選擇要下載的檔案');
  });

  it('files 不是陣列或是空陣列應回 400', async () => {
    expectError(await postZip('abc'), 400, '請選擇要下載的檔案');
    expectError(await postZip([]), 400, '請選擇要下載的檔案');
  });

  it('超過 50 個檔案應回 400', async () => {
    const files = Array.from({ length: 51 }, () => ({
      filename: `1-${crypto.randomBytes(16).toString('hex')}.webp`,
      name: 'a.webp',
    }));
    expectError(await postZip(files), 400, '一次最多打包 50 個檔案');
  });

  it('檔名含路徑（路徑穿越）應回 400，不能讀到 output/ 以外的檔案', async () => {
    expectError(
      await postZip([{ filename: '../package.json', name: 'package.json' }]),
      400,
      '下載清單格式不正確'
    );
    expectError(
      await postZip([{ filename: '..%2Fpackage.json', name: 'package.json' }]),
      400,
      '下載清單格式不正確'
    );
  });

  it('name 不是字串、或同一個檔案出現兩次應回 400', async () => {
    const photo = createOutput('webp', 'x');
    expectError(await postZip([{ filename: photo, name: 123 }]), 400, '下載清單格式不正確');
    expectError(await postZip([null]), 400, '下載清單格式不正確');
    expectError(
      await postZip([
        { filename: photo, name: 'a.webp' },
        { filename: photo, name: 'b.webp' },
      ]),
      400,
      '下載清單格式不正確'
    );
  });

  it('檔案已被清掉（過期）應回 404', async () => {
    const missing = `1-${crypto.randomBytes(16).toString('hex')}.webp`;
    expectError(
      await postZip([{ filename: missing, name: 'a.webp' }]),
      404,
      '檔案不存在或已過期，請重新轉檔'
    );
  });
});

describe('GET /downloads/zip/:token', () => {
  it('應回傳 ZIP，裡面是原本的檔名與完整內容', async () => {
    const photo = createOutput('webp', 'photo-data');
    const video = createOutput('mp4', 'video-data-1234');

    const { res, entries } = await downloadZip([
      { filename: photo, name: '旅行照片-compressed.webp' },
      { filename: video, name: '生日影片.mp4' },
    ]);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    // Express 在檔名沒有特殊字元時不加引號，兩種寫法都是合法的
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="?studioerinn-\d{8}-\d{6}\.zip"?$/
    );
    // 事先算好的大小要跟實際傳出的一樣，否則瀏覽器會判定下載失敗
    expect(Number(res.headers['content-length'])).toBe(res.body.length);

    expect(entries.map((entry) => entry.name)).toEqual(['旅行照片-compressed.webp', '生日影片.mp4']);
    expect(entries[0].data.toString()).toBe('photo-data');
    expect(entries[1].data.toString()).toBe('video-data-1234');
    // 0 = 只裝箱不壓縮：媒體檔本來就壓縮過，不浪費 CPU
    expect(entries.every((entry) => entry.method === 0)).toBe(true);
  });

  it('重複的檔名應自動加上編號，不能互相覆蓋（不分大小寫）', async () => {
    const { entries } = await downloadZip([
      { filename: createOutput('webp', '1'), name: 'photo.webp' },
      { filename: createOutput('webp', '2'), name: 'photo.webp' },
      { filename: createOutput('webp', '3'), name: 'Photo.webp' },
    ]);
    expect(entries.map((entry) => entry.name)).toEqual([
      'photo.webp',
      'photo (2).webp',
      'Photo (3).webp',
    ]);
  });

  it('檔名含 ../ 或 /（Zip Slip）應被替換，解壓縮時不會跑到別的資料夾', async () => {
    const { entries } = await downloadZip([
      { filename: createOutput('webp', 'x'), name: '../../etc/passwd' },
      { filename: createOutput('webp', 'y'), name: 'C:\\Windows\\a.webp' },
    ]);
    expect(entries.map((entry) => entry.name)).toEqual([
      '_.._etc_passwd.webp',
      'C__Windows_a.webp',
    ]);
  });

  it('副檔名跟實際內容不符時，應接上真正的副檔名', async () => {
    const { entries } = await downloadZip([
      { filename: createOutput('webp', 'x'), name: 'virus.exe' },
      { filename: createOutput('webp', 'y'), name: '   ' },
    ]);
    expect(entries.map((entry) => entry.name)).toEqual(['virus.exe.webp', 'file.webp']);
  });

  it('後端存成 .jpeg 的圖片，使用者取名 .jpg 應保留 .jpg', async () => {
    const { entries } = await downloadZip([
      { filename: createOutput('jpeg', 'x'), name: 'photo-compressed.jpg' },
    ]);
    expect(entries[0].name).toBe('photo-compressed.jpg');
  });

  it('不存在的 token 應回 404', async () => {
    const res = await request(app).get(`/downloads/zip/${crypto.randomBytes(16).toString('hex')}`);
    expectError(res, 404, '下載連結已失效，請重新點選全部下載');
  });

  it('超過 5 分鐘的下載票應失效', async () => {
    const ticket = await postZip([{ filename: createOutput('webp', 'x'), name: 'a.webp' }]);
    const realNow = Date.now();
    const spy = jest.spyOn(Date, 'now').mockReturnValue(realNow + 5 * 60 * 1000 + 1);
    try {
      const res = await request(app).get(ticket.body.data.download_url);
      expectError(res, 404, '下載連結已失效，請重新點選全部下載');
    } finally {
      spy.mockRestore();
    }
  });

  it('HEAD 只回標頭，不用真的打包', async () => {
    const ticket = await postZip([{ filename: createOutput('webp', 'x'), name: 'a.webp' }]);
    const res = await request(app).head(ticket.body.data.download_url);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    expect(res.headers['content-disposition']).toMatch(/^attachment;/);
  });

  it('打包途中檔案讀取失敗應切斷連線（不能給一個壞掉的 ZIP），且伺服器不能當掉', async () => {
    const filename = createOutput('webp', 'x');
    const ticket = await postZip([{ filename, name: 'a.webp' }]);
    // 發票之後、下載之前檔案被清掉（例如剛好碰上每 30 分鐘的自動清理）
    fs.unlinkSync(path.join(dirs.outputDir, filename));

    // timeout：沒處理好錯誤時，這個請求會一直卡著，10 秒內沒結束就算失敗
    await expect(
      request(app).get(ticket.body.data.download_url).timeout(10000)
    ).rejects.toThrow();

    // 伺服器還活著
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
  });

  it('單一檔案下載（/downloads/<檔名>）不受影響', async () => {
    const filename = createOutput('webp', 'single');
    const res = await request(app).get(`/downloads/${filename}`).buffer(true).parse(binaryParser);
    expect(res.status).toBe(200);
    expect(res.body.toString()).toBe('single');
  });
});

// 放最後：會把下載票塞滿，影響同一個檔案裡之後的測試
describe('下載票數量上限', () => {
  it('同時有 500 張未過期的票時應回 503', async () => {
    const filename = createOutput('webp', 'x');
    for (let i = 0; i < 500; i += 1) {
      zipService.createTicket([]);
    }
    expectError(
      await postZip([{ filename, name: 'a.webp' }]),
      503,
      '目前下載人數較多，請稍後再試'
    );
  });
});
