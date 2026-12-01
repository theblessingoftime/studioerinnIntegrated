// 測試用：讀出 ZIP 裡的檔名與內容，確認「打包出來的東西」真的正確，而不只是有回應。
// 只支援這個專案產生的 ZIP（不壓縮、沒有 ZIP64），所以不需要另外裝解壓縮套件。
//
// ZIP 的結構：[檔案 1 的標頭 + 資料][檔案 2 …]…[中央目錄][結尾紀錄 EOCD]
// 從檔案最後面找到 EOCD → 得知中央目錄的位置 → 中央目錄列出每個檔案的名稱、大小、資料位置
const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

function readZip(buffer) {
  let eocdOffset = buffer.length - 22;
  while (eocdOffset >= 0 && buffer.readUInt32LE(eocdOffset) !== EOCD_SIGNATURE) {
    eocdOffset -= 1;
  }
  if (eocdOffset < 0) {
    throw new Error('不是 ZIP 檔：找不到結尾紀錄');
  }

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  let offset = buffer.readUInt32LE(eocdOffset + 16);
  const entries = [];

  for (let i = 0; i < entryCount; i += 1) {
    if (buffer.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
      throw new Error('中央目錄格式錯誤');
    }
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

    if (buffer.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) {
      throw new Error(`${name} 的檔案標頭格式錯誤`);
    }
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;

    entries.push({
      name,
      method, // 0 = 不壓縮（store）
      data: buffer.subarray(dataStart, dataStart + compressedSize),
    });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

module.exports = readZip;
