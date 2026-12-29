// PDF 壓縮的實際工作（aws-v6.21.0），只在 Worker 裡執行（workers/pdfCompress.worker.ts）。
//
// ⚠️ 這個檔案會 import @cantoo/pdf-lib，主執行緒不要 import 它（原因同 lib/pdfMergeCore.ts），
// 主執行緒用 lib/pdfCompress.ts。
//
// 做法（2026/12/29 評估，Robert 選「做法 A」，SE-LOG-166）：
// 只重新壓縮 PDF 裡的「圖片」——縮小尺寸、重新存成 JPG——文字、線條、字型、表單、書籤都不動，
// 所以壓縮後文字還能選取、搜尋。PDF 檔案大多是因為裡面的照片或掃描頁；純文字的 PDF 幾乎壓不小，頁面上照實寫。
// 不做「整頁重畫成圖片」：文字會不能選取，純文字檔反而變大（實測 40KB → 13MB）。
//
// 跳過、照原樣保留的圖片（瀏覽器解不開，或改了會出錯）：
// - JPEG 2000、JBIG2、傳真格式（CCITT）
// - CMYK、索引色、Lab 這類色彩空間；每個顏色不是 8 位元的
// - 透明遮罩本身（SMask）、純黑白遮罩（ImageMask）、有 Mask 或 Decode 設定的
// - 寫在頁面內容裡的小圖（inline image）：不是獨立物件，通常很小
//
// JPG 的編碼交給呼叫的人（encodeImage）：Worker 裡用瀏覽器的 OffscreenCanvas（workers/pdfCompress.worker.ts），
// 雲端測試時改用 sharp。這個檔案只負責讀 PDF、找圖片、換掉圖片、存檔。
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, decodePDFRawStream } from "@cantoo/pdf-lib";
import type { SecurityOptions } from "@cantoo/pdf-lib";

type UserPermissions = NonNullable<SecurityOptions["permissions"]>;
import { isPasswordError, readEncryptPermissions } from "./pdfMergeCore";

export type PdfCompressLevel = "high" | "standard" | "small";

// 圖片長邊最多幾個像素、JPG 品質。整頁大小的圖片換算成 A4（長邊 11.69 吋）約 205／154／111 dpi。
// 數字來自 2026/12/29 雲端原型實測（掃描頁「最小」字還看得清楚）
export const COMPRESS_LEVELS: Record<PdfCompressLevel, { maxEdge: number; quality: number }> = {
  high: { maxEdge: 2400, quality: 0.82 },
  standard: { maxEdge: 1800, quality: 0.72 },
  small: { maxEdge: 1300, quality: 0.6 },
};

// 太小的圖片（圖示、Logo）重新壓縮省不了多少，還可能變糊，不動
const MIN_IMAGE_BYTES = 20 * 1024;
// 新的圖片至少要比原本小 10% 才換，不然保留原圖（畫質不會白白變差）
const REPLACE_RATIO = 0.9;
// 沒有壓縮過的原始像素（Flate）最多幾個像素：要先整張放進記憶體，iPhone 的畫布在 iOS 18 以前最多 4096 × 4096
export const MAX_RAW_PIXELS = 4096 * 4096;

export type PdfCompressInspectStatus = "ok" | "needs_password" | "no_modify" | "damaged" | "empty";

export interface PdfCompressInspectResult {
  status: PdfCompressInspectStatus;
  pageCount: number;
  // 可能壓得小的圖片有幾張（跳過的不算）；0 代表這個 PDF 多半是文字，幾乎壓不小
  imageCount: number;
  // 有數位簽章：壓縮後簽章會失效（Robert 決定：提醒後讓使用者自己決定）
  hasSignature: boolean;
}

// 交給 encodeImage 的圖片：JPG 原檔，或沒有壓縮的像素（每個像素 1 或 3 bytes）
export type EncodeInput =
  | { kind: "jpeg"; bytes: Uint8Array }
  | { kind: "raw"; pixels: Uint8Array; width: number; height: number; channels: 1 | 3 };

export interface EncodeOutput {
  bytes: Uint8Array;
  width: number;
  height: number;
}

export type EncodeImage = (input: EncodeInput, setting: { maxEdge: number; quality: number }) => Promise<EncodeOutput>;

export interface PdfCompressResult {
  bytes: Uint8Array;
  imageCount: number;
  changedCount: number;
}

export interface PdfCompressProgress {
  done: number;
  total: number;
}

// 只限制編輯的 PDF：壓縮會改掉頁面裡的圖片，要允許「修改內容」（/P 第 4 位元）才做
export function allowsModify(permissions: number) {
  return ((permissions >>> 0) & (1 << 3)) !== 0;
}

// 只限制編輯的 PDF 存檔時會變成沒有加密（pdf-lib 打開時已經解密）。為了照原作者的設定，
// 存檔前用同樣的權限重新加密：開啟密碼維持空白（任何人都能打開），管理密碼用隨機產生、不保存，
// 所以壓縮後的檔案跟原本一樣「能看、不能改的地方還是不能改」（2026/12/29 雲端測試發現沒加這段會把限制拿掉）
export function toUserPermissions(permissions: number, revision: number): UserPermissions {
  const bits = permissions >>> 0;
  const has = (bit: number) => (bits & (1 << (bit - 1))) !== 0;
  let printing: UserPermissions["printing"] = false;
  if (has(3)) {
    printing = true;
    if (revision >= 3) {
      printing = "lowResolution";
      if (has(12)) {
        printing = "highResolution";
      }
    }
  }
  return {
    printing,
    modifying: has(4),
    copying: has(5),
    annotating: has(6),
    fillingForms: has(9),
    contentAccessibility: has(10),
    documentAssembly: has(11),
  };
}

function randomOwnerPassword() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

interface OpenedForCompress {
  doc: PDFDocument | null;
  status: PdfCompressInspectStatus;
  encryption: { permissions: number; revision: number } | null;
}

async function openForCompress(bytes: Uint8Array): Promise<OpenedForCompress> {
  let raw: PDFDocument;
  try {
    raw = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch (err) {
    return { doc: null, status: "damaged", encryption: null };
  }
  const encryption = readEncryptPermissions(raw);
  if (encryption === null) {
    return { doc: raw, status: "ok", encryption: null };
  }
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { password: "", updateMetadata: false });
  } catch (err) {
    if (isPasswordError(err)) {
      return { doc: null, status: "needs_password", encryption };
    }
    return { doc: null, status: "damaged", encryption };
  }
  if (!allowsModify(encryption.permissions)) {
    return { doc, status: "no_modify", encryption };
  }
  return { doc, status: "ok", encryption };
}

function nameOf(value: unknown): string {
  if (value instanceof PDFName) {
    return value.asString();
  }
  return "";
}

function filtersOf(dict: PDFDict): string[] {
  const filter = dict.get(PDFName.of("Filter"));
  if (filter instanceof PDFArray) {
    return filter.asArray().map((item) => nameOf(item));
  }
  if (filter instanceof PDFName) {
    return [filter.asString()];
  }
  return [];
}

function numberOf(dict: PDFDict, key: string): number | null {
  const value = dict.get(PDFName.of(key));
  if (value instanceof PDFNumber) {
    return value.asNumber();
  }
  return null;
}

// 色彩空間：灰階 1、RGB 3；其他（CMYK、索引色…）回傳 0 代表跳過
function channelsOf(doc: PDFDocument, dict: PDFDict): { channels: 0 | 1 | 3; isIcc: boolean } {
  let space: unknown = dict.get(PDFName.of("ColorSpace"));
  if (space instanceof PDFRef) {
    space = doc.context.lookup(space);
  }
  if (space instanceof PDFName) {
    const name = space.asString();
    if (name === "/DeviceRGB") {
      return { channels: 3, isIcc: false };
    }
    if (name === "/DeviceGray") {
      return { channels: 1, isIcc: false };
    }
    return { channels: 0, isIcc: false };
  }
  if (space instanceof PDFArray && nameOf(space.get(0)) === "/ICCBased") {
    const profile = doc.context.lookup(space.get(1));
    if (profile instanceof PDFRawStream) {
      const n = numberOf(profile.dict, "N");
      if (n === 1) {
        return { channels: 1, isIcc: true };
      }
      if (n === 3) {
        return { channels: 3, isIcc: true };
      }
    }
  }
  return { channels: 0, isIcc: false };
}

interface Candidate {
  ref: PDFRef;
  stream: PDFRawStream;
  channels: 1 | 3;
  isIcc: boolean;
  isJpeg: boolean;
  width: number;
  height: number;
}

const SKIPPED_FILTERS = ["/JPXDecode", "/JBIG2Decode", "/CCITTFaxDecode"];

// 找出可以重新壓縮的圖片
function findCandidates(doc: PDFDocument): Candidate[] {
  const objects = doc.context.enumerateIndirectObjects();
  // 被當成透明遮罩（SMask）的圖片不動：遮罩要跟原圖對得上，改成 JPG 邊緣會出現雜點
  const softMasks = new Set<string>();
  objects.forEach(([, object]) => {
    if (object instanceof PDFRawStream) {
      const mask = object.dict.get(PDFName.of("SMask"));
      if (mask instanceof PDFRef) {
        softMasks.add(mask.toString());
      }
    }
  });
  const result: Candidate[] = [];
  objects.forEach(([ref, object]) => {
    if (!(object instanceof PDFRawStream)) {
      return;
    }
    const dict = object.dict;
    if (nameOf(dict.get(PDFName.of("Subtype"))) !== "/Image") {
      return;
    }
    if (softMasks.has(ref.toString())) {
      return;
    }
    if (dict.get(PDFName.of("ImageMask")) !== undefined || dict.get(PDFName.of("Mask")) !== undefined || dict.get(PDFName.of("Decode")) !== undefined) {
      return;
    }
    if (object.contents.length < MIN_IMAGE_BYTES) {
      return;
    }
    const filters = filtersOf(dict);
    if (filters.some((filter) => SKIPPED_FILTERS.indexOf(filter) >= 0)) {
      return;
    }
    const width = numberOf(dict, "Width");
    const height = numberOf(dict, "Height");
    if (width === null || height === null || width < 1 || height < 1) {
      return;
    }
    const space = channelsOf(doc, dict);
    if (space.channels === 0) {
      return;
    }
    const isJpeg = filters.length > 0 && filters[filters.length - 1] === "/DCTDecode";
    if (!isJpeg) {
      // 沒壓縮的像素：只處理每個顏色 8 位元、大小在上限內的
      if (numberOf(dict, "BitsPerComponent") !== 8 || width * height > MAX_RAW_PIXELS) {
        return;
      }
    }
    result.push({ ref, stream: object, channels: space.channels, isIcc: space.isIcc, isJpeg, width, height });
  });
  return result;
}

// 有沒有數位簽章：簽章欄位（/FT /Sig）有值，或簽章物件（/Type /Sig）
function hasDigitalSignature(doc: PDFDocument): boolean {
  let found = false;
  doc.context.enumerateIndirectObjects().forEach(([, object]) => {
    if (found || !(object instanceof PDFDict)) {
      return;
    }
    const fieldType = nameOf(object.get(PDFName.of("FT")));
    if (fieldType === "/Sig" && object.get(PDFName.of("V")) !== undefined) {
      found = true;
      return;
    }
    const type = nameOf(object.get(PDFName.of("Type")));
    if ((type === "/Sig" || type === "/DocTimeStamp") && object.get(PDFName.of("ByteRange")) !== undefined) {
      found = true;
    }
  });
  return found;
}

export async function inspectPdfForCompress(bytes: Uint8Array): Promise<PdfCompressInspectResult> {
  const opened = await openForCompress(bytes);
  if (opened.doc === null) {
    return { status: opened.status, pageCount: 0, imageCount: 0, hasSignature: false };
  }
  let pageCount = 0;
  let imageCount = 0;
  let hasSignature = false;
  try {
    pageCount = opened.doc.getPageCount();
    imageCount = findCandidates(opened.doc).length;
    hasSignature = hasDigitalSignature(opened.doc);
  } catch (err) {
    return { status: "damaged", pageCount: 0, imageCount: 0, hasSignature: false };
  }
  if (opened.status !== "ok") {
    return { status: opened.status, pageCount, imageCount, hasSignature };
  }
  if (pageCount === 0) {
    return { status: "empty", pageCount: 0, imageCount: 0, hasSignature };
  }
  return { status: "ok", pageCount, imageCount, hasSignature };
}

// 拿掉 JPG 裡的 EXIF（APP1）。PDF 顯示圖片時不看 EXIF 的方向，但瀏覽器解碼時會照 EXIF 轉，
// 留著的話有方向資訊的照片壓完會變成躺著或倒過來
export function stripExif(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      break;
    }
    const marker = bytes[offset + 1];
    // 開始掃描影像資料（SOS）之後就是壓縮資料，不再有 APP 區段
    if (marker === 0xda) {
      break;
    }
    const length = (bytes[offset + 2] << 8) + bytes[offset + 3];
    const end = offset + 2 + length;
    if (length < 2 || end > bytes.length) {
      return bytes;
    }
    const isExif =
      marker === 0xe1 && bytes[offset + 4] === 0x45 && bytes[offset + 5] === 0x78 && bytes[offset + 6] === 0x69 && bytes[offset + 7] === 0x66;
    if (!isExif) {
      parts.push(bytes.subarray(offset, end));
    }
    offset = end;
  }
  parts.push(bytes.subarray(offset));
  let total = 0;
  parts.forEach((part) => {
    total += part.length;
  });
  const out = new Uint8Array(total);
  let position = 0;
  parts.forEach((part) => {
    out.set(part, position);
    position += part.length;
  });
  return out;
}

// PNG 預測（DecodeParms /Predictor 10～15）：每一列前面多一個位元組，說明這一列怎麼跟上一列相減
export function removePngPredictor(data: Uint8Array, width: number, channels: number): Uint8Array {
  const rowBytes = width * channels;
  const rows = Math.floor(data.length / (rowBytes + 1));
  const out = new Uint8Array(rows * rowBytes);
  let input = 0;
  for (let y = 0; y < rows; y += 1) {
    const filterType = data[input];
    input += 1;
    const rowStart = y * rowBytes;
    for (let x = 0; x < rowBytes; x += 1) {
      let left = 0;
      let up = 0;
      let upLeft = 0;
      if (x >= channels) {
        left = out[rowStart + x - channels];
      }
      if (y > 0) {
        up = out[rowStart - rowBytes + x];
        if (x >= channels) {
          upLeft = out[rowStart - rowBytes + x - channels];
        }
      }
      let predicted = 0;
      if (filterType === 1) {
        predicted = left;
      } else if (filterType === 2) {
        predicted = up;
      } else if (filterType === 3) {
        predicted = (left + up) >> 1;
      } else if (filterType === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        if (pa <= pb && pa <= pc) {
          predicted = left;
        } else if (pb <= pc) {
          predicted = up;
        } else {
          predicted = upLeft;
        }
      }
      out[rowStart + x] = (data[input] + predicted) & 255;
      input += 1;
    }
  }
  return out;
}

// 解出要交給 encodeImage 的資料；解不了回傳 null（照原樣保留）
function readImage(doc: PDFDocument, candidate: Candidate): EncodeInput | null {
  const dict = candidate.stream.dict;
  const filters = filtersOf(dict);
  if (candidate.isJpeg) {
    if (filters.length === 1) {
      return { kind: "jpeg", bytes: candidate.stream.contents };
    }
    // JPG 外面又包了一層（例如 ASCII85）：先拆掉外層，JPG 本身不解
    const outer = PDFArray.withContext(doc.context);
    filters.slice(0, -1).forEach((filter) => outer.push(PDFName.of(filter.substring(1))));
    const copy = dict.clone(doc.context);
    copy.set(PDFName.of("Filter"), outer);
    copy.delete(PDFName.of("DecodeParms"));
    const decoded = decodePDFRawStream(PDFRawStream.of(copy, candidate.stream.contents)).decode();
    return { kind: "jpeg", bytes: decoded };
  }
  let predictor = 1;
  const params = dict.get(PDFName.of("DecodeParms"));
  if (params instanceof PDFDict) {
    const value = numberOf(params, "Predictor");
    if (value !== null) {
      predictor = value;
    }
  } else if (params !== undefined) {
    return null;
  }
  // TIFF 預測（2）很少見，不處理
  if (predictor > 1 && predictor < 10) {
    return null;
  }
  let pixels = decodePDFRawStream(candidate.stream).decode();
  if (predictor >= 10) {
    pixels = removePngPredictor(pixels, candidate.width, candidate.channels);
  }
  const needed = candidate.width * candidate.height * candidate.channels;
  if (pixels.length < needed) {
    return null;
  }
  return { kind: "raw", pixels: pixels.subarray(0, needed), width: candidate.width, height: candidate.height, channels: candidate.channels };
}

function replaceImage(doc: PDFDocument, candidate: Candidate, encoded: EncodeOutput) {
  const old = candidate.stream.dict;
  const dict = PDFDict.withContext(doc.context);
  old.entries().forEach(([key, value]) => {
    dict.set(key, value);
  });
  dict.delete(PDFName.of("DecodeParms"));
  dict.delete(PDFName.of("Length"));
  dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
  dict.set(PDFName.of("Width"), PDFNumber.of(encoded.width));
  dict.set(PDFName.of("Height"), PDFNumber.of(encoded.height));
  dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
  // 瀏覽器存出來的 JPG 一律是彩色：原本是灰階的，色彩空間改成 RGB（ICC 的 RGB 描述檔保留）
  if (candidate.channels === 1 || !candidate.isIcc) {
    dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
  }
  doc.context.assign(candidate.ref, PDFRawStream.of(dict, encoded.bytes));
}

// 壓縮一個 PDF。只處理 inspectPdfForCompress 回 ok 的檔案（主執行緒負責）
export async function compressPdf(
  bytes: Uint8Array,
  level: PdfCompressLevel,
  encodeImage: EncodeImage,
  onProgress: (progress: PdfCompressProgress) => void
): Promise<PdfCompressResult> {
  const opened = await openForCompress(bytes);
  if (opened.doc === null || opened.status !== "ok") {
    throw new Error(`COMPRESS_NOT_ALLOWED:${opened.status}`);
  }
  const doc = opened.doc;
  const setting = COMPRESS_LEVELS[level];
  const candidates = findCandidates(doc);
  let changedCount = 0;
  onProgress({ done: 0, total: candidates.length });
  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    let input: EncodeInput | null = null;
    try {
      input = readImage(doc, candidate);
    } catch (err) {
      input = null;
    }
    if (input !== null) {
      // 一張圖片失敗（瀏覽器解不開、記憶體不夠）就保留原圖，繼續下一張
      try {
        const encoded = await encodeImage(input, setting);
        if (encoded.bytes.length < candidate.stream.contents.length * REPLACE_RATIO) {
          replaceImage(doc, candidate, encoded);
          changedCount += 1;
        }
      } catch (err) {
        if (String(err).indexOf("NO_OFFSCREEN_CANVAS") >= 0) {
          throw err;
        }
      }
    }
    onProgress({ done: i + 1, total: candidates.length });
  }
  if (opened.encryption !== null) {
    doc.encrypt({
      ownerPassword: randomOwnerPassword(),
      userPassword: "",
      permissions: toUserPermissions(opened.encryption.permissions, opened.encryption.revision),
    });
  }
  // 物件串流（object streams）把很多小物件包在一起壓縮，純文字 PDF 也能省一點
  const saved = await doc.save({ useObjectStreams: true });
  return { bytes: saved, imageCount: candidates.length, changedCount };
}
