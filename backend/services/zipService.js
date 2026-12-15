// 「全部下載」：把多個轉檔結果打包成一個 ZIP，邊讀邊傳給瀏覽器。
//
// 流程分兩段（為什麼不用一支 GET 直接下載，見 controllers/downloadsController.js 開頭）：
//   1. POST /downloads/zip       → resolveEntries 檢查檔案、createTicket 發一張 5 分鐘有效的「下載票」
//   2. GET  /downloads/zip/:token → getTicket 取回清單、pipeZip 串流輸出 ZIP
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('path');
const crypto = require('crypto');
const { ZipFile } = require('yazl');
const config = require('../config');
const { setNoStore } = require('../utils/cacheControl');

// 一次最多打包幾個檔案。每個 IP 每小時只能轉檔 CONVERT_LIMIT_PER_HOUR（預設 20）次，
// 正常使用不會超過；上限是為了不讓單一請求開太多檔案、跑太久
const MAX_FILES = 50;

// 下載票的有效時間：前端拿到票會立刻下載，5 分鐘很寬裕
const TICKET_TTL_MS = 5 * 60 * 1000;

// 同時最多保留幾張還沒過期的票。票存在記憶體裡，
// 不設上限的話，攻擊者一直 POST 就能讓記憶體不斷長大
const MAX_TICKETS = 500;

// ZIP 裡的檔名最多幾個字（避免使用者給超長檔名，解壓縮時在 Windows 超過路徑長度上限）
const ENTRY_NAME_MAX_LENGTH = 120;

// 存檔的副檔名 → 使用者檔名可以用的副檔名。
// 圖片轉 JPEG 時，後端存成 .jpeg，前端顯示給使用者的是比較常見的 .jpg，兩個都接受
const EXTENSION_ALIASES = { jpeg: ['jpeg', 'jpg'] };

// 檔名不能出現的字元：控制字元，以及 Windows / macOS 檔名不允許的 / \ : * ? " < > |。
// 特別是 / 和 \：ZIP 裡的「資料夾」就是用它們表示，留著的話解壓縮時可能寫到別的資料夾（Zip Slip）
const UNSAFE_NAME_CHARS_RE = /[\u0000-\u001f\u007f/\\:*?"<>|]/g;

// ZIP 檔名用台灣時間：這個網站的使用者在台灣，容器裡的系統時區是 UTC，
// 不指定的話早上 8 點前下載，檔名上的日期會是前一天
const ZIP_TIME_ZONE = 'Asia/Taipei';

// token → { entries, expiresAt }。只存在這個 process 的記憶體：
// 現在只有一台 EC2、一個容器，所以夠用；以後要開多台機器，就要改存到 Redis 這類共用的地方
const tickets = new Map();

// 把使用者給的檔名整理成安全的 ZIP 內檔名，並確保副檔名跟實際檔案一致。
// usedNames 用來處理重複檔名：兩個都叫 photo.webp 時，第二個變成 photo (2).webp
// （用小寫比對，因為 Windows、macOS 預設不分大小寫，photo.webp 和 Photo.webp 會互相覆蓋）
function buildEntryName(displayName, storedFilename, usedNames) {
  const storedExt = path.extname(storedFilename).slice(1);
  const allowedExts = EXTENSION_ALIASES[storedExt] || [storedExt];

  // Array.from 依「字」切，不會把中文或 emoji 從中間切壞
  const cleaned = Array.from(
    displayName.replace(UNSAFE_NAME_CHARS_RE, '_').trim().replace(/^\.+/, '')
  )
    .slice(0, ENTRY_NAME_MAX_LENGTH)
    .join('');

  const cleanedExt = path.extname(cleaned);
  let baseName = cleaned.slice(0, cleaned.length - cleanedExt.length);
  let ext = cleanedExt.slice(1).toLowerCase();
  // 副檔名不符合實際內容（例如把 .webp 取名成 .exe），就保留整個名字、改接上真正的副檔名
  if (!allowedExts.includes(ext)) {
    baseName = cleaned;
    ext = storedExt;
  }
  if (baseName === '') {
    baseName = 'file';
  }

  let candidate = `${baseName}.${ext}`;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${baseName} (${counter}).${ext}`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

// 確認每個檔案都還在 output/，並算好 ZIP 裡的檔名。
// files：[{ filename, name }]，格式已經由 controller 檢查過。
// 任何一個檔案不存在（例如超過保留時間被清掉）就回傳 null，由 controller 回 404
async function resolveEntries(files) {
  const outputDir = config.get('storage.outputDir');
  const usedNames = new Set();
  const entries = [];

  for (const file of files) {
    const filePath = path.join(outputDir, file.filename);
    let stats;
    try {
      stats = await fsp.stat(filePath);
    } catch (err) {
      if (err.code === 'ENOENT') {
        return null;
      }
      // 權限錯誤等非預期狀況：交給 error handler 回 500，不要當成「檔案不存在」蓋過去
      throw err;
    }
    if (!stats.isFile()) {
      return null;
    }
    entries.push({
      filePath,
      size: stats.size,
      mtime: stats.mtime,
      entryName: buildEntryName(file.name, file.filename, usedNames),
    });
  }
  return entries;
}

// 發一張下載票，回傳 token；票太多時回傳 null（controller 回 503）。
// 不另外開計時器清票：每次發票時順便清掉過期的，測試和關機時也不會有計時器卡著 process
function createTicket(entries) {
  const now = Date.now();
  tickets.forEach((ticket, token) => {
    if (ticket.expiresAt <= now) {
      tickets.delete(token);
    }
  });
  if (tickets.size >= MAX_TICKETS) {
    return null;
  }

  // 跟轉檔結果的檔名一樣用 128 位元亂數：下載網址沒有登入保護，知道 token 就能下載
  const token = crypto.randomBytes(16).toString('hex');
  tickets.set(token, { entries, expiresAt: now + TICKET_TTL_MS });
  return token;
}

// 取回下載票的檔案清單；不存在或過期回傳 null。
// 5 分鐘內可以重複使用（瀏覽器下載中斷後重試，不用回頁面再點一次）
function getTicket(token) {
  const ticket = tickets.get(token);
  if (!ticket) {
    return null;
  }
  if (ticket.expiresAt <= Date.now()) {
    tickets.delete(token);
    return null;
  }
  return ticket.entries;
}

// 例如 studioerinn-20261127-153045.zip
function buildZipFilename(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ZIP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const pick = (type) => parts.find((part) => part.type === type).value;
  return `studioerinn-${pick('year')}${pick('month')}${pick('day')}-${pick('hour')}${pick('minute')}${pick('second')}.zip`;
}

// 把檔案邊讀邊寫成 ZIP，直接串流給瀏覽器（res）。
// - 不先在硬碟或記憶體組出完整的 ZIP：10 支 200MB 的影片也只會用到很少的記憶體
// - compress: false（只裝箱、不壓縮）：webp、mp3、mp4 本身就是壓縮過的格式，再壓幾乎不會變小，
//   只會白白吃 CPU，而 CPU 要留給轉檔
// - 檔案大小事先知道又不壓縮，yazl 可以先算出 ZIP 的總大小，送出 Content-Length，
//   瀏覽器就能顯示下載進度與剩餘時間
function pipeZip(entries, res) {
  const zip = new ZipFile();
  const openStreams = new Set();
  let aborted = false;

  // 中途出錯或使用者取消下載：關掉所有開著的檔案，並直接切斷連線。
  // 不能「正常結束」回應，否則瀏覽器會存下一個看起來完整、其實解壓縮會壞掉的 ZIP
  function abort(err) {
    if (aborted) {
      return;
    }
    aborted = true;
    if (err) {
      console.error('[zip error]', err.message);
    }
    openStreams.forEach((stream) => stream.destroy());
    zip.outputStream.destroy();
    res.destroy();
  }

  zip.on('error', abort);
  // close 在「正常傳完」和「連線中斷」都會觸發；writableFinished 為 false 代表沒傳完
  res.on('close', () => {
    if (!res.writableFinished) {
      abort();
    }
  });

  entries.forEach((entry) => {
    const options = { size: entry.size, mtime: entry.mtime, compress: false };
    // Lazy：輪到這個檔案才打開它。全部一開始就打開的話，50 個檔案會同時佔住 50 個檔案描述符
    zip.addReadStreamLazy(entry.entryName, options, (callback) => {
      const stream = fs.createReadStream(entry.filePath);
      openStreams.add(stream);
      // ⚠️ 一定要自己接 error：yazl 不會監聽我們給它的 stream，
      // 沒接的話檔案讀取失敗時，這個下載會一直卡住不結束（測試實際驗證過）
      stream.on('error', abort);
      stream.on('close', () => openStreams.delete(stream));
      callback(null, stream);
    });
  });

  res.setHeader('Content-Type', 'application/zip');
  // ZIP 裡是使用者自己的檔案，下載票 5 分鐘後也會失效，不讓瀏覽器或中間的伺服器存起來
  setNoStore(res);
  zip.end((totalSize) => {
    // 算不出來時 yazl 給 -1，就不送 Content-Length（瀏覽器照樣能下載，只是沒有進度條）
    if (totalSize !== -1) {
      res.setHeader('Content-Length', totalSize);
    }
    zip.outputStream.pipe(res);
  });
}

module.exports = {
  MAX_FILES,
  resolveEntries,
  createTicket,
  getTicket,
  buildZipFilename,
  pipeZip,
};
