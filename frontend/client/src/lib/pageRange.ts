// 解析使用者輸入的頁碼範圍，例如「1-3, 8, 201-250」（aws-v6.19.0，PDF 轉 JPG 用；之後 PDF 分割也可以共用）。
//
// 只放純函式、不 import React，方便之後其他工具共用。
// 接受的寫法：
// - 單頁「8」、範圍「1-3」；範圍可以用 - ~ – — 連接（中文輸入法常打出 ～、－）
// - 多段用逗號、頓號、分號或空白隔開：「1-3, 8」「1-3、8」「1-3 8」
// - 全形數字與符號先轉成半形（NFKC），例如「１－３」
// - 「5-3」視為「3-5」
// 結果一律由小到大排列、重複的頁碼只算一次：輸出的圖片照頁碼排，檔名也是頁碼

export type PageRangeError = "EMPTY" | "INVALID" | "OUT_OF_RANGE";

export type PageRangeResult = { ok: true; pages: number[] } | { ok: false; error: PageRangeError; detail: string };

// 一段：數字，或「數字 連接符號 數字」
const SEGMENT = /^(\d+)(?:\s*[-~–—〜]\s*(\d+))?$/;
// 段與段之間的分隔：逗號、頓號、分號、空白（連接符號前後的空白在 SEGMENT 裡處理）
const SEPARATOR = /[,、;；]+/;

// 把「1 - 3」這種中間有空白的範圍先黏起來，再用空白切段，才不會被切成「1」「-」「3」
function splitSegments(text: string): string[] {
  const joined = text.replace(/\s*([-~–—〜])\s*/g, "$1");
  const parts: string[] = [];
  joined.split(SEPARATOR).forEach((chunk) => {
    chunk
      .trim()
      .split(/\s+/)
      .forEach((part) => {
        if (part !== "") {
          parts.push(part);
        }
      });
  });
  return parts;
}

// pageCount：這份 PDF 的總頁數。detail 是出問題的那一段，讓畫面可以指出是哪裡寫錯
export function parsePageRange(input: string, pageCount: number): PageRangeResult {
  const text = input.normalize("NFKC").trim();
  if (text === "") {
    return { ok: false, error: "EMPTY", detail: "" };
  }
  const selected = new Set<number>();
  const segments = splitSegments(text);
  for (const segment of segments) {
    const match = SEGMENT.exec(segment);
    if (!match) {
      return { ok: false, error: "INVALID", detail: segment };
    }
    let start = Number(match[1]);
    let end = start;
    if (match[2] !== undefined) {
      end = Number(match[2]);
    }
    if (start > end) {
      const swap = start;
      start = end;
      end = swap;
    }
    if (start < 1 || end > pageCount) {
      return { ok: false, error: "OUT_OF_RANGE", detail: segment };
    }
    for (let page = start; page <= end; page += 1) {
      selected.add(page);
    }
  }
  if (selected.size === 0) {
    return { ok: false, error: "EMPTY", detail: "" };
  }
  return { ok: true, pages: Array.from(selected).sort((a, b) => a - b) };
}
