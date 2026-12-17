// 多語系的基礎型別與工具（為之後加日文、韓文預先準備）
//
// 為什麼新程式不用 t("中文", "English")：
// t() 只能放兩種語言，加日文時全站每一個 t() 都要改。
// 新寫的資料改用 LocalizedText 物件，之後加語言只要在資料補上 ja / ko 欄位，元件不用改。
// 既有頁面的 t() 之後會在「多語系架構」任務一起改（見待辦）。

// 目前上線的語言；之後加日文、韓文時，在這裡加上 "ja"、"ko"
export type LanguageCode = "zh" | "en";

// zh、en 必填；其他語言選填，沒填就顯示英文（FALLBACK_LANGUAGE）
export type LocalizedText = {
  zh: string;
  en: string;
  ja?: string;
  ko?: string;
};

const FALLBACK_LANGUAGE = "en";

export function pickText(text: LocalizedText, lang: string): string {
  const value = (text as Record<string, string | undefined>)[lang];
  if (value) {
    return value;
  }
  return text[FALLBACK_LANGUAGE];
}

// ── 地區 ──────────────────────────────────────────────
// 「語言」不等於「國家」：住在台灣的外國人用英文介面，也需要台灣的規定。
// 所以地區相關的內容不依語言隱藏，而是「標示地區」並「依語言決定排序」。

// global = 各地都適用；其他用 ISO 3166 國家代碼（之後可加 "JP"、"KR"）
export type RegionCode = "global" | "TW";

export const regionInfo: Record<Exclude<RegionCode, "global">, { label: LocalizedText; note: LocalizedText }> = {
  TW: {
    label: { zh: "台灣適用", en: "Taiwan only" },
    note: {
      zh: "依台灣政府機關與台灣網站的規定，其他國家請以當地規定為準。",
      en: "Based on rules from Taiwan government agencies and Taiwan websites. Requirements in other countries may differ.",
    },
  },
};

// 各語言的使用者「最可能」在哪個地區：只用來決定哪一組排前面，不會隱藏任何內容
const LANGUAGE_HOME_REGION: Record<string, RegionCode> = {
  zh: "TW",
};

export function getHomeRegion(lang: string): RegionCode {
  const region = LANGUAGE_HOME_REGION[lang];
  if (region) {
    return region;
  }
  return "global";
}
