// 只讀圖片檔頭，不解碼整張圖（aws-v6.11.1，給 JPG 轉 PDF 的「原畫質」用）。
//
// 為什麼要自己讀：「原畫質」要把 JPG、PNG 原封不動放進 PDF，不經過 canvas，
// 所以拿不到瀏覽器幫忙轉正後的尺寸，得自己從檔頭讀出寬高與 EXIF 方向。
// 讀不懂的檔案一律回傳 null，呼叫的地方就改走一般流程（重新轉成 JPEG），不會壞掉。
//
// 不依副檔名或 MIME 判斷格式：有些 App 會把 HEIC 存成 .jpg，看檔案開頭的特徵碼才準。

export type ImageKind = "jpeg" | "png";

export interface ImageHeader {
  kind: ImageKind;
  // 檔案裡實際存的像素寬高（還沒依 EXIF 轉正）
  width: number;
  height: number;
  // EXIF 方向 1～8；PNG 與沒有 EXIF 的 JPG 都是 1
  orientation: number;
}

function readUint16(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (littleEndian) {
    return bytes[offset] | (bytes[offset + 1] << 8);
  }
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (littleEndian) {
    return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
  }
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function isPng(bytes: Uint8Array) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return bytes.length >= 24 && signature.every((value, index) => bytes[index] === value);
}

function isJpeg(bytes: Uint8Array) {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

// PNG 的寬高固定在 IHDR（第 16～23 個位元組）
function readPng(bytes: Uint8Array): ImageHeader | null {
  const width = readUint32(bytes, 16, false);
  const height = readUint32(bytes, 20, false);
  if (width === 0 || height === 0) {
    return null;
  }
  return { kind: "png", width, height, orientation: 1 };
}

// EXIF（APP1 區段）裡的方向，標籤 0x0112。start 指向 TIFF 標頭（"II" 或 "MM"）
function readExifOrientation(bytes: Uint8Array, start: number, end: number): number {
  if (start + 8 > end) {
    return 1;
  }
  let littleEndian = false;
  if (bytes[start] === 0x49 && bytes[start + 1] === 0x49) {
    littleEndian = true;
  } else if (!(bytes[start] === 0x4d && bytes[start + 1] === 0x4d)) {
    return 1;
  }
  const ifd = start + readUint32(bytes, start + 4, littleEndian);
  if (ifd + 2 > end) {
    return 1;
  }
  const count = readUint16(bytes, ifd, littleEndian);
  for (let index = 0; index < count; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > end) {
      return 1;
    }
    if (readUint16(bytes, entry, littleEndian) === 0x0112) {
      const value = readUint16(bytes, entry + 8, littleEndian);
      if (value >= 1 && value <= 8) {
        return value;
      }
      return 1;
    }
  }
  return 1;
}

// SOF（Start Of Frame）標記：C0～CF 裡，扣掉 C4（霍夫曼表）、C8（保留）、CC（算術編碼表）
function isStartOfFrame(marker: number) {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

// 逐一走過 JPEG 的區段：APP1 讀 EXIF 方向，SOF 讀寬高，到影像資料（SOS）就停
function readJpeg(bytes: Uint8Array): ImageHeader | null {
  let offset = 2;
  let orientation = 1;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      return null;
    }
    const marker = bytes[offset + 1];
    // 填充用的 0xFF，跳過
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // 沒有長度欄位的標記
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    // 影像資料開始了還沒看到寬高，或檔案結束
    if (marker === 0xda || marker === 0xd9) {
      return null;
    }
    const length = readUint16(bytes, offset + 2, false);
    const segmentEnd = offset + 2 + length;
    if (length < 2 || segmentEnd > bytes.length) {
      return null;
    }
    // "Exif\0\0"
    const isExif =
      marker === 0xe1 &&
      bytes[offset + 4] === 0x45 &&
      bytes[offset + 5] === 0x78 &&
      bytes[offset + 6] === 0x69 &&
      bytes[offset + 7] === 0x66 &&
      bytes[offset + 8] === 0 &&
      bytes[offset + 9] === 0;
    if (isExif && orientation === 1) {
      orientation = readExifOrientation(bytes, offset + 10, segmentEnd);
    }
    if (isStartOfFrame(marker)) {
      const height = readUint16(bytes, offset + 5, false);
      const width = readUint16(bytes, offset + 7, false);
      if (width === 0 || height === 0) {
        return null;
      }
      return { kind: "jpeg", width, height, orientation };
    }
    offset = segmentEnd;
  }
  return null;
}

export function readImageHeader(bytes: Uint8Array): ImageHeader | null {
  if (isPng(bytes)) {
    return readPng(bytes);
  }
  if (isJpeg(bytes)) {
    return readJpeg(bytes);
  }
  return null;
}

// EXIF 方向換算成「要順時針轉幾度才是正的」。
// 2、4、5、7 是鏡像（常見於部分手機的前鏡頭），只靠旋轉轉不正，回傳 null，由呼叫的地方改走重新轉檔
export function orientationToRotation(orientation: number): number | null {
  if (orientation === 1) {
    return 0;
  }
  if (orientation === 3) {
    return 180;
  }
  if (orientation === 6) {
    return 90;
  }
  if (orientation === 8) {
    return 270;
  }
  return null;
}
