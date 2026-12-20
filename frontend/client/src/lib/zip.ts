// 在瀏覽器裡把多個檔案包成一個 ZIP（圖片頁「全部下載」用）。
//
// 為什麼不送到後端打包：圖片已經在使用者的裝置上處理，為了打包再上傳一次，就違背「不上傳」的承諾。
// 為什麼只「收納」不壓縮：JPEG、WebP、PNG 本身已經壓縮過，再壓也小不了多少，只會更慢。
// 後端的 zipService.js 也是同樣做法。
//
// ZIP 的結構：每個檔案是「本機標頭＋內容」，最後接一份目錄和結尾。

export interface ZipEntry {
  name: string;
  blob: Blob;
}

const UTF8_NAME_FLAG = 0x0800; // 告訴解壓縮軟體檔名是 UTF-8，中文才不會變亂碼
const ZIP_VERSION = 20;

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let value = i;
  for (let bit = 0; bit < 8; bit += 1) {
    if (value & 1) {
      value = (value >>> 1) ^ 0xedb88320;
    } else {
      value >>>= 1;
    }
  }
  CRC_TABLE[i] = value;
}

// CRC32：ZIP 用來檢查檔案有沒有損壞的檢查碼
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// 同名檔案加上 (2)、(3)，規則跟後端 zipService.js 的 buildEntryName 相同
function makeUniqueName(name: string, usedNames: Set<string>) {
  const dot = name.lastIndexOf(".");
  let baseName = name;
  let extension = "";
  if (dot > 0) {
    baseName = name.slice(0, dot);
    extension = name.slice(dot);
  }
  let candidate = name;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${baseName} (${counter})${extension}`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

// ZIP 的日期時間格式（從 1980 年開始，秒數以 2 秒為單位）
function toDosDateTime(date: Date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

export async function createZip(entries: ZipEntry[]): Promise<Blob> {
  const { time, day } = toDosDateTime(new Date());
  const usedNames = new Set<string>();
  const parts: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const entry of entries) {
    const name = new TextEncoder().encode(makeUniqueName(entry.name, usedNames));
    // 一次只把一個檔案讀進記憶體算檢查碼，ZIP 本身直接引用原本的 blob
    const crc = crc32(new Uint8Array(await entry.blob.arrayBuffer()));
    const size = entry.blob.size;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, ZIP_VERSION, true);
    local.setUint16(6, UTF8_NAME_FLAG, true);
    local.setUint16(10, time, true);
    local.setUint16(12, day, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, name.length, true);
    parts.push(local.buffer, name, entry.blob);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, ZIP_VERSION, true);
    central.setUint16(6, ZIP_VERSION, true);
    central.setUint16(8, UTF8_NAME_FLAG, true);
    central.setUint16(12, time, true);
    central.setUint16(14, day, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, size, true);
    central.setUint32(24, size, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);
    directory.push(central.buffer, name);

    offset += 30 + name.length + size;
    directorySize += 46 + name.length;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);

  return new Blob([...parts, ...directory, end.buffer], { type: "application/zip" });
}
