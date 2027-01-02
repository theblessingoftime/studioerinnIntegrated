// 情境說明 + 一鍵套用的唯一資料來源（競品分析第一階段）
//
// 為什麼獨立成資料檔：
// - 跟 seo.ts 一樣只放純資料、不 import React，三個工具頁共用，改文案不用動元件
// - 每個情境都有固定的 id，之後 GA4 可以用 id 統計「哪個情境最常被套用」
//
// 撰寫原則（Notion「情境說明與 FAQ 草稿」）：
// - 數字只寫查得到官方來源的，並附上來源連結；第三方資料只寫原則
// - 工具做不到的事要照實寫在 notes（例如不會裁切、不會剪輯長度）
//
// ⚠️ preset 的值必須是頁面上真的選得到的選項：
// - 音訊 quality 1-100 對應 64k～320k（後端 qualityToBitrate）：100 → 320k、50 → 192k、25 → 128k
// - maxWidth 空字串 = 不縮放；影片的 "1920" / "1280" / "854" 對應 1080p / 720p / 480p

import {
  CONVENIENCE_PRINT_GUIDE_PATH,
  HEIC_GUIDE_PATH,
  JPG_TO_PDF_GUIDE_PATH,
  LEARNING_PORTFOLIO_GUIDE_PATH,
  MP4_TO_MP3_GUIDE_PATH,
  PDF_COMPRESS_GUIDE_PATH,
  PDF_MERGE_GUIDE_PATH,
  PDF_TO_JPG_GUIDE_PATH,
  PHOTO_TOO_LARGE_GUIDE_PATH,
  RENT_SUBSIDY_GUIDE_PATH,
  RENT_SUBSIDY_MANUAL_URL,
  SOURCE_URL_APPLY116_RULES,
  SOURCE_URL_FAMIPORT_FAQ,
  SOURCE_URL_FAMIPORT_PRINT,
  SOURCE_URL_IBON_FAQ,
  SOURCE_URL_IBON_UPLOAD,
  SOURCE_URL_LEARNING_PORTFOLIO_LIMIT,
  TRAFFIC_REPORT_GUIDE_PATH,
} from "@/lib/blog";
import type { LocalizedText, RegionCode } from "@/lib/i18n";
import type { QualityLevelKey } from "@/lib/qualityLevels";
import type { PdfCompressLevel } from "@/lib/pdfCompressCore";

// mp3：影片轉 MP3（aws-v6.12.0），目前只有常見問題，沒有情境卡
// pdf = JPG 轉 PDF；pdf_merge = PDF 合併（aws-v6.16.0）；pdf_to_jpg = PDF 轉 JPG（aws-v6.18.0）；pdf_compress = PDF 壓縮（aws-v6.21.0）
export type ToolKey = "image" | "music" | "video" | "pdf" | "mp3" | "pdf_merge" | "pdf_to_jpg" | "pdf_compress";

export type ScenarioSource = { label: LocalizedText; url: string };

// 站內的詳細說明（部落格的工具指南）
export type ScenarioGuide = { label: LocalizedText; path: string };

export type ImagePreset = {
  outputFormat: "webp" | "jpeg" | "png";
  // 只能填頁面上的 4 個等級（lib/qualityLevels.ts）。PNG 的 high 是無損，其他等級會減色（v6.9.0 起）
  qualityLevel: QualityLevelKey;
  maxWidth: string;
  // 壓到多少 KB 以下（5000 = 5MB）；0 = 不指定，照 quality 壓縮。有指定時格式必須是 jpeg
  targetSizeKB: number;
};

export type MusicPreset = {
  outputFormat: "mp3" | "aac" | "alac" | "wav" | "flac";
  // 只能填音樂頁選單裡有的值：100＝320kbps、75＝256、50＝192、25＝128、13＝96。
  // 無損格式用不到，填預設的 75，使用者之後改選 MP3 時選單才有對應的選項
  quality: number;
};

export type VideoPreset = {
  outputFormat: "mp4" | "webm" | "mov" | "avi" | "wmv" | "gif";
  // 只能填頁面上的 4 個等級（lib/qualityLevels.ts）；有指定目標大小時用不到，填 standard
  qualityLevel: QualityLevelKey;
  maxWidth: string;
  // 壓到多少 KB 以下（19000 = 19MB）；0 = 不指定，照 quality 壓縮。有指定時格式必須是 mp4
  targetSizeKB: number;
};

// JPG 轉 PDF（aws-v6.11.0）
export type PdfPreset = {
  pageSize: "a4" | "fit";
  margin: "none" | "narrow";
  // 只能填頁面上的 4 個等級（lib/qualityLevels.ts）；有指定目標大小時用不到，填 standard
  qualityLevel: QualityLevelKey;
  // 整份 PDF 壓到多少 KB 以下；0 = 不指定
  targetSizeKB: number;
};

// PDF 壓縮（aws-v6.24.0）：壓縮程度是畫質上限，targetSizeKB 是整份 PDF 的目標大小（0 = 不指定）
export type PdfCompressPreset = {
  level: PdfCompressLevel;
  targetSizeKB: number;
};

export type Scenario<P> = {
  id: string;
  // global = 各地都適用；TW = 只適用台灣（卡片會顯示「台灣適用」標籤並分到台灣組）
  region: RegionCode;
  title: LocalizedText;
  description: LocalizedText;
  preset: P;
  notes: LocalizedText[];
  sources: ScenarioSource[];
  guide?: ScenarioGuide;
};

export type FaqItem = {
  id: string;
  tools: ToolKey[];
  question: LocalizedText;
  answer: LocalizedText[];
  // 需要逐項對照時使用，顯示在 answer 下面
  guide?: FaqGuide;
  // 站內的詳細說明（部落格文章），顯示在最下面（aws-v6.10.2 起）
  article?: ScenarioGuide;
};

export type FaqGuide = {
  items: { title: LocalizedText; rows: { label: LocalizedText; value: LocalizedText }[] }[];
  note: LocalizedText;
  sources: ScenarioSource[];
};

// ── 「kbps 要選多少？」的對照內容 ──────────────────────────
// 平台的數字來自下方的官方來源（2026/12/20 查證）。平台會調整音質，改的時候要一起更新查證日期

const GUIDE_LABEL = {
  situation: { zh: "使用情境", en: "When" },
  format: { zh: "建議格式", en: "Format" },
  purpose: { zh: "適合的用途", en: "Good for" },
  similar: { zh: "音質相當於", en: "Similar to" },
} satisfies Record<string, LocalizedText>;

type BitrateGuideRow = {
  title: LocalizedText;
  situation: LocalizedText;
  format: string;
  purpose: LocalizedText;
  // 沒有查到對應的平台時不填
  similar?: LocalizedText;
};

const BITRATE_GUIDE_ROWS: BitrateGuideRow[] = [
  {
    title: { zh: "320 kbps", en: "320 kbps" },
    situation: { zh: "車用音響、喇叭、派對播放", en: "Car stereos, speakers, parties" },
    format: "MP3",
    purpose: { zh: "想要 MP3 的最高音質", en: "The best quality MP3 can offer" },
    similar: { zh: "Spotify 付費版最高的有損音質（約 320 kbps）", en: "Spotify Premium's top lossy setting (about 320 kbps)" },
  },
  {
    title: { zh: "256 kbps（預設）", en: "256 kbps (default)" },
    situation: { zh: "平常用耳機聽歌", en: "Everyday listening with headphones" },
    format: "AAC、MP3",
    purpose: { zh: "音質好，檔案也不會太大", en: "Good quality without a large file" },
    similar: { zh: "YouTube Music 的高音質設定（最高 256 kbps）", en: "YouTube Music's High setting (up to 256 kbps)" },
  },
  {
    title: { zh: "192 kbps", en: "192 kbps" },
    situation: { zh: "傳歌給朋友、有配樂的節目", en: "Sharing songs, shows with background music" },
    format: "MP3",
    purpose: { zh: "省空間，聽歌也夠用", en: "Saves space and still sounds fine for music" },
  },
  {
    title: { zh: "128 kbps", en: "128 kbps" },
    situation: { zh: "Podcast、有聲書、背景音樂", en: "Podcasts, audiobooks, background music" },
    format: "AAC、MP3",
    purpose: { zh: "人聲清楚、檔案小", en: "Clear voices in a small file" },
    similar: { zh: "YouTube Music 的預設音質（最高 128 kbps）", en: "YouTube Music's default setting (up to 128 kbps)" },
  },
  {
    title: { zh: "96 kbps", en: "96 kbps" },
    situation: { zh: "純人聲、錄音", en: "Voice-only recordings" },
    format: "AAC",
    purpose: { zh: "想要檔案最小", en: "The smallest file" },
    similar: { zh: "Spotify 的一般音質（約 96 kbps）", en: "Spotify's Normal setting (about 96 kbps)" },
  },
  {
    title: { zh: "無損（不用選 kbps）", en: "Lossless (no kbps to choose)" },
    situation: { zh: "收藏、剪輯、後製", en: "Archiving, editing, production" },
    format: "FLAC、ALAC、WAV",
    purpose: { zh: "完整保留原始音質，檔案最大", en: "Keeps the original quality, with the largest files" },
    similar: { zh: "KKBOX、Apple Music 的無損音質", en: "Lossless audio on KKBOX and Apple Music" },
  },
];

const BITRATE_GUIDE: FaqGuide = {
  items: BITRATE_GUIDE_ROWS.map((row) => {
    const rows = [
      { label: GUIDE_LABEL.situation, value: row.situation },
      { label: GUIDE_LABEL.format, value: { zh: row.format, en: row.format.split("、").join(", ") } },
      { label: GUIDE_LABEL.purpose, value: row.purpose },
    ];
    if (row.similar) {
      rows.push({ label: GUIDE_LABEL.similar, value: row.similar });
    }
    return { title: row.title, rows };
  }),
  note: {
    zh: "格式和用途是本站的建議；平台音質依各平台官方說明整理，查證日期 2026 年 12 月 20 日，之後可能會調整。",
    en: "Formats and uses are our suggestions. Platform quality is based on each platform's official help page, checked on December 20, 2026, and may change.",
  },
  sources: [
    {
      label: { zh: "Spotify：音質說明", en: "Spotify: Audio quality" },
      url: "https://support.spotify.com/article/audio-quality/",
    },
    {
      label: { zh: "YouTube Music：變更音質", en: "YouTube Music: Change your audio quality" },
      url: "https://support.google.com/youtubemusic/answer/9076559",
    },
    { label: { zh: "KKBOX：無損音質", en: "KKBOX: Lossless audio" }, url: "https://www.kkbox.com/service/lossless/tw" },
    { label: { zh: "Apple Music：無損音訊", en: "Apple Music: About lossless audio" }, url: "https://support.apple.com/118295" },
  ],
};

// ── 官方來源 ─────────────────────────────────────────────

const SOURCE_SHOPEE_IMAGE: ScenarioSource = {
  label: { zh: "蝦皮賣家幫助中心：3:4 比例商品圖片", en: "Shopee Seller Center: 3:4 product images" },
  url: "https://seller.shopee.tw/edu/article/17316",
};

const SOURCE_SHOPEE_VIDEO: ScenarioSource = {
  label: { zh: "蝦皮賣家幫助中心：上傳商品影片", en: "Shopee Seller Center: product videos" },
  url: "https://seller.shopee.tw/edu/article/6275",
};

const SOURCE_APPLE_MUSIC: ScenarioSource = {
  label: { zh: "Apple：Mac 上「音樂」App 的匯入設定", en: "Apple: import settings in Music on Mac" },
  url: "https://support.apple.com/guide/music/mus2965/mac",
};

const SOURCE_MS_WMP: ScenarioSource = {
  label: { zh: "Microsoft：Windows Media Player 支援的檔案類型", en: "Microsoft: file types supported by Windows Media Player" },
  url: "https://support.microsoft.com/en-us/kb/316992",
};

const SOURCE_TAIPEI_REPORT: ScenarioSource = {
  label: { zh: "臺北市政府警察局交通警察大隊：交通檢舉系統", en: "Taipei City Police: traffic violation reporting" },
  url: "https://prsweb.tcpd.gov.tw?catid=11&checkid=1517466826",
};

const SOURCE_NTPC_REPORT: ScenarioSource = {
  label: { zh: "新北市政府警察局交通警察大隊：交通違規檢舉系統", en: "New Taipei City Police: traffic violation reporting" },
  url: "https://tvrs.ntpd.gov.tw/Home/Report_Add",
};

const SOURCE_FREEWAY_REPORT: ScenarioSource = {
  label: { zh: "國道公路警察局：國道交通違規檢舉", en: "National Highway Police: freeway violation reporting" },
  url: "https://wos.hpb.gov.tw/RV",
};

// ── 以下來源為 aws-v6.10.1 補上（2026/12/23 查證）────────────────

const SOURCE_GMAIL: ScenarioSource = {
  label: { zh: "Google：在 Gmail 郵件中附加檔案（附件大小上限）", en: "Google: Send attachments with your Gmail message" },
  url: "https://support.google.com/mail/answer/6584",
};

const SOURCE_DISCORD: ScenarioSource = {
  label: { zh: "Discord：檔案附件常見問題（免費帳號上傳上限）", en: "Discord: File Attachments FAQ" },
  url: "https://support.discord.com/hc/en-us/articles/25444343291031",
};

const SOURCE_APPLE_HEIF: ScenarioSource = {
  label: { zh: "Apple：在 Apple 裝置上使用 HEIF 或 HEVC 媒體", en: "Apple: Using HEIF or HEVC media on Apple devices" },
  url: "https://support.apple.com/116944",
};

const SOURCE_LINE_OA_IMAGE: ScenarioSource = {
  label: { zh: "LINE 官方帳號：多頁訊息上傳圖片之尺寸", en: "LINE Official Account: image sizes for rich card messages" },
  url: "https://help2.line.me/official_account_tw/android/categoryId/20006390/pc?lang=zh-Hant&contentId=200001327",
};

const SOURCE_GOOGLE_WEBP: ScenarioSource = {
  label: { zh: "Google：WebP 圖片格式", en: "Google: WebP image format" },
  url: "https://developers.google.com/speed/webp",
};

const SOURCE_MDN_IMAGE_TYPES: ScenarioSource = {
  label: { zh: "MDN：圖片檔案類型與格式指南", en: "MDN: Image file type and format guide" },
  url: "https://developer.mozilla.org/docs/Web/Media/Guides/Formats/Image_types",
};

const SOURCE_MDN_CONTAINERS: ScenarioSource = {
  label: { zh: "MDN：媒體容器格式（檔案類型）", en: "MDN: Media container formats" },
  url: "https://developer.mozilla.org/zh-TW/docs/Web/Media/Guides/Formats/Containers",
};

const SOURCE_MDN_CODECS: ScenarioSource = {
  label: { zh: "MDN：影片編碼的選擇", en: "MDN: Codec selection" },
  url: "https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection",
};

const SOURCE_XIPH_FLAC: ScenarioSource = {
  label: { zh: "Xiph.Org：FLAC 說明", en: "Xiph.Org: FLAC" },
  url: "https://wiki.xiph.org/FLAC",
};

const SOURCE_APPLE_PODCASTS: ScenarioSource = {
  label: { zh: "Apple Podcasts：音訊規定", en: "Apple Podcasts: Audio requirements" },
  url: "https://podcasters.apple.com/support/audio-requirements",
};

const SOURCE_MS_HEVC: ScenarioSource = {
  label: { zh: "Microsoft：相片 App 無法檢視這種檔案類型（Windows 10）", en: "Microsoft: Photos app can't view this file type (Windows 10)" },
  url: "https://support.microsoft.com/help/4494024",
};

// 卡片的格式和數字（例如寬度 1600 像素、192kbps）是本站的建議，不是官方規定，要讓讀者分得清楚
const NOTE_SUGGESTED_SETTINGS: LocalizedText = {
  zh: "套用的格式和數字是本站的建議設定，不是平台規定；平台的限制以下方官方來源為準。",
  en: "The format and numbers applied here are our suggestions, not platform rules. For platform limits, see the official sources below.",
};

const NOTE_SUGGESTED_ONLY: LocalizedText = {
  zh: "這是本站的建議設定，不是官方規定。",
  en: "These are our suggested settings, not official rules.",
};

// 證件類情境共用的提醒（圖片在瀏覽器處理，見 lib/localImage.ts）
const NOTE_ID_PRIVACY: LocalizedText = {
  zh: "照片直接在你的裝置上處理，不會上傳到我們的伺服器，iPhone 的 HEIC 照片也一樣。如果這台裝置打不開這張照片（例如圖片太大、瀏覽器太舊），會先問你要不要上傳，你可以選擇不要。",
  en: "Photos are processed on your device and not uploaded to our server, including iPhone HEIC photos. If your device can't open a photo (for example, it's too large or the browser is outdated), we ask before uploading, and you can say no.",
};

// ── 圖片 ─────────────────────────────────────────────────

export const imageScenarios: Scenario<ImagePreset>[] = [
  {
    id: "id-document-upload",
    region: "global",
    title: { zh: "證件照片上傳（身分驗證）", en: "ID photos for online identity checks" },
    description: {
      zh: "銀行開戶、App 註冊等身分驗證，常要上傳身分證或駕照的照片，而且會限制檔案大小，各網站規定不同。轉成 JPEG 並把寬度縮到 2000 像素，通常就能符合，文字也還看得清楚。",
      en: "Banks and apps often ask for a photo of your ID, such as an ID card or driver's license, and cap the file size — every site has its own limit. A JPEG at 2000 px wide usually fits while keeping the text sharp.",
    },
    preset: { outputFormat: "jpeg", qualityLevel: "standard", maxWidth: "2000", targetSizeKB: 0 },
    notes: [NOTE_ID_PRIVACY, NOTE_SUGGESTED_ONLY],
    sources: [],
  },
  {
    id: "heic-to-jpeg",
    region: "global",
    title: { zh: "iPhone 照片（HEIC）上傳表單", en: "iPhone photos (HEIC) for web forms" },
    description: {
      zh: "有些網站和表單不接受 iPhone 的 HEIC 格式，例如 LINE 官方帳號的多頁訊息只收 JPG、JPEG、PNG。轉成 JPEG 就能符合這類規定。",
      en: "Some websites and forms don't accept iPhone's HEIC format. LINE Official Account rich card messages, for example, take only JPG, JPEG and PNG. Converting to JPEG meets rules like these.",
    },
    preset: { outputFormat: "jpeg", qualityLevel: "standard", maxWidth: "", targetSizeKB: 0 },
    notes: [],
    sources: [SOURCE_APPLE_HEIF, SOURCE_LINE_OA_IMAGE],
    guide: {
      path: HEIC_GUIDE_PATH,
      label: { zh: "網站不收、Windows 打不開的解法", en: "Fixes for upload and Windows problems" },
    },
  },
  {
    id: "shopee-product-photo",
    region: "TW",
    title: { zh: "蝦皮商品照", en: "Shopee product photos" },
    description: {
      zh: "蝦皮會自動把商品圖裁成 1:1 或 3:4，官方也提醒重複裁剪會讓圖片變模糊，建議用像素較高的圖片。所以轉成 JPEG 就好，先不要縮小。",
      en: "Shopee crops product images to 1:1 or 3:4 automatically and warns that repeated cropping can blur them, so it recommends higher-resolution images. Convert to JPEG without shrinking.",
    },
    preset: { outputFormat: "jpeg", qualityLevel: "high", maxWidth: "", targetSizeKB: 0 },
    notes: [],
    sources: [SOURCE_SHOPEE_IMAGE],
  },
  {
    id: "website-image",
    region: "global",
    title: { zh: "網站、部落格用圖", en: "Images for websites and blogs" },
    description: {
      zh: "Google 的說明是，有損 WebP 在相同畫質下比 JPEG 小 25～34%，網頁載入更快。寬度 1600 像素對大多數版面已經足夠。",
      en: "Google says lossy WebP is 25–34% smaller than JPEG at equivalent quality, so pages load faster. 1600 px wide is enough for most layouts.",
    },
    preset: { outputFormat: "webp", qualityLevel: "standard", maxWidth: "1600", targetSizeKB: 0 },
    notes: [NOTE_SUGGESTED_SETTINGS],
    sources: [SOURCE_GOOGLE_WEBP],
  },
  {
    id: "email-photo",
    region: "global",
    title: { zh: "用 Email 寄照片", en: "Sending photos by email" },
    description: {
      zh: "Gmail 附件總共上限 25MB。手機原圖動輒好幾 MB，縮到寬 1600 像素就能一次寄更多張。",
      en: "Gmail attachments are limited to 25MB in total. Phone photos are often several MB each; shrinking to 1600 px wide lets you send more at once.",
    },
    preset: { outputFormat: "jpeg", qualityLevel: "standard", maxWidth: "1600", targetSizeKB: 0 },
    notes: [NOTE_SUGGESTED_SETTINGS],
    sources: [SOURCE_GMAIL],
  },
  {
    id: "discord-image",
    region: "global",
    title: { zh: "Discord 分享圖片", en: "Sharing images on Discord" },
    description: {
      zh: "Discord 免費帳號的上傳上限是 20MB。轉成 JPEG 通常就能順利上傳。",
      en: "Discord's free upload limit is 20MB. Converting to JPEG usually gets you under it.",
    },
    preset: { outputFormat: "jpeg", qualityLevel: "standard", maxWidth: "", targetSizeKB: 0 },
    notes: [NOTE_SUGGESTED_SETTINGS],
    sources: [SOURCE_DISCORD],
  },
  {
    id: "transparent-logo",
    region: "global",
    title: { zh: "Logo、需要透明背景的圖", en: "Logos and images with transparency" },
    description: {
      zh: "JPEG 不支援透明背景，要保留透明請用 PNG（或 WebP）。",
      en: "JPEG doesn't support transparency. Use PNG (or WebP) to keep it.",
    },
    // Logo 通常會再拿去印刷或放大，預設無損，跟 v6.9.0 以前一樣；想縮小檔案可以自己改成「標準」
    preset: { outputFormat: "png", qualityLevel: "high", maxWidth: "", targetSizeKB: 0 },
    notes: [],
    sources: [SOURCE_MDN_IMAGE_TYPES, SOURCE_GOOGLE_WEBP],
  },
];

// ── 音樂 ─────────────────────────────────────────────────

export const musicScenarios: Scenario<MusicPreset>[] = [
  {
    id: "flac-to-apple-music",
    region: "global",
    title: { zh: "FLAC 放不進 Mac、iPhone 的「音樂」App", en: "FLAC won't import into Apple Music" },
    description: {
      zh: "Apple「音樂」App 支援的格式是 AAC、AIFF、Apple Lossless（ALAC）、MP3、WAV，沒有 FLAC。轉成 ALAC 一樣是無損，音質不會變差。",
      en: "Apple Music supports AAC, AIFF, Apple Lossless (ALAC), MP3 and WAV — not FLAC. ALAC is also lossless, so there's no quality loss.",
    },
    preset: { outputFormat: "alac", quality: 75 },
    notes: [],
    sources: [SOURCE_APPLE_MUSIC],
  },
  {
    id: "old-pc-audio",
    region: "global",
    title: { zh: "非常舊的電腦放不出聲音", en: "Audio won't play on a very old computer" },
    description: {
      zh: "舊版 Windows Media Player 只支援 WAV、WMA 等少數格式。轉成 WAV 最保險，缺點是檔案比較大。",
      en: "Older versions of Windows Media Player only support a few formats such as WAV and WMA. WAV is the safest choice, though files are larger.",
    },
    preset: { outputFormat: "wav", quality: 75 },
    notes: [],
    sources: [SOURCE_MS_WMP],
  },
  {
    id: "car-usb",
    region: "global",
    title: { zh: "車用音響、舊型播放器", en: "Car stereos and older players" },
    description: {
      zh: "MDN 的說明是，MP3 在全世界的數位音樂裝置上非常普遍。車用音響、舊型播放器建議先轉成 MP3；選 320kbps 是 MP3 最高的音質。",
      en: "MDN notes that MP3 files are hugely popular with digital music devices worldwide. For car stereos and older players, try MP3 first; 320kbps is MP3's highest quality.",
    },
    preset: { outputFormat: "mp3", quality: 100 },
    notes: [NOTE_SUGGESTED_SETTINGS],
    sources: [SOURCE_MDN_CONTAINERS],
  },
  {
    id: "audio-editing",
    region: "global",
    title: { zh: "剪輯、錄音後製", en: "Editing and post-production" },
    description: {
      zh: "WAV 沒有壓縮，剪輯軟體處理起來最穩定，也不會因為反覆存檔而損失音質。",
      en: "WAV is uncompressed, so editing software handles it reliably and repeated saves don't degrade quality.",
    },
    preset: { outputFormat: "wav", quality: 75 },
    notes: [NOTE_SUGGESTED_ONLY],
    sources: [],
  },
  {
    id: "audio-archive",
    region: "global",
    title: { zh: "收藏、備份", en: "Archiving and backups" },
    description: {
      zh: "FLAC 是無損壓縮：音質跟原始檔一樣，檔案比 WAV 小。",
      en: "FLAC is lossless: it sounds identical to the original, in a smaller file than WAV.",
    },
    preset: { outputFormat: "flac", quality: 75 },
    notes: [],
    sources: [SOURCE_XIPH_FLAC],
  },
  {
    id: "podcast",
    region: "global",
    title: { zh: "Podcast、有聲書", en: "Podcasts and audiobooks" },
    description: {
      zh: "Apple Podcasts 的 RSS 摘要接受 MP3 或 AAC。以人聲為主的內容，AAC 128kbps 就很清楚，檔案也小。",
      en: "Apple Podcasts accepts MP3 or AAC for RSS feeds. For voice-focused content, AAC at 128kbps sounds clear and keeps files small.",
    },
    preset: { outputFormat: "aac", quality: 25 },
    notes: [NOTE_SUGGESTED_SETTINGS],
    sources: [SOURCE_APPLE_PODCASTS],
  },
  {
    id: "share-audio",
    region: "global",
    title: { zh: "用 LINE、Discord 傳音檔", en: "Sending audio via LINE or Discord" },
    description: {
      zh: "MP3 192kbps 音質夠好、檔案適中，對方的手機和電腦幾乎都能直接播放。Discord 免費帳號上傳上限是 20MB。",
      en: "MP3 at 192kbps balances quality and size, and almost every phone and computer can play it. Discord's free upload limit is 20MB.",
    },
    preset: { outputFormat: "mp3", quality: 50 },
    notes: [NOTE_SUGGESTED_SETTINGS],
    sources: [SOURCE_DISCORD],
  },
];

// ── 影片 ─────────────────────────────────────────────────

// ── 學習歷程、申請入學（aws-v6.25.0，決策紀錄 SE-LOG-176；Robert 2027/1/2 同意 5 張）──
// 4MB／10MB 的出處是教育部即時新聞（發布單位：國教署），5MB 的出處是甄選會 116 學年度簡章總則，2027/1/2 查證
// 數字跟文章 /blog/learning-portfolio-pdf 綁在一起，官方改了兩邊一起改
const SOURCE_LEARNING_PORTFOLIO_LIMIT: ScenarioSource = {
  label: { zh: "教育部：學習歷程檔案容量上限調增（發布單位：國教署）", en: "Ministry of Education: learning portfolio file size limits (Chinese)" },
  url: SOURCE_URL_LEARNING_PORTFOLIO_LIMIT,
};
const SOURCE_APPLY116_RULES: ScenarioSource = {
  label: { zh: "甄選會：116 學年度大學申請入學簡章總則（PDF 第 10～11 頁）", en: "College Admission Committee: 2027 application general rules (PDF pages 10–11, Chinese)" },
  url: SOURCE_URL_APPLY116_RULES,
};
const LEARNING_PORTFOLIO_GUIDE: ScenarioGuide = {
  path: LEARNING_PORTFOLIO_GUIDE_PATH,
  label: { zh: "完整教學：高中 4MB、影片 10MB、申請入學 5MB", en: "Full guide: 4MB, 10MB and 5MB limits" },
};

export const videoScenarios: Scenario<VideoPreset>[] = [
  {
    id: "hevc-to-mp4",
    region: "global",
    title: { zh: "行車紀錄器、運動相機、手機的影片在電腦打不開", en: "Dashcam, action-cam or phone videos won't play on a PC" },
    description: {
      zh: "很多手機和相機用 HEVC（H.265）錄影。Microsoft 的說明寫，Windows 10 要從 Microsoft Store 另外安裝 HEVC 視訊延伸模組（US$0.99）才能播放。轉成 MP4（H.264）後，大部分電腦和手機都能直接播放。",
      en: "Many phones and cameras record in HEVC (H.265). Microsoft says Windows 10 needs the HEVC Video Extensions (US$0.99) from the Microsoft Store to play it. Converted to MP4 (H.264), it plays on most computers and phones.",
    },
    preset: { outputFormat: "mp4", qualityLevel: "standard", maxWidth: "", targetSizeKB: 0 },
    notes: [],
    sources: [SOURCE_MS_HEVC, SOURCE_MDN_CODECS, SOURCE_APPLE_HEIF],
  },
  {
    id: "dashcam-traffic-report",
    region: "TW",
    title: { zh: "用行車紀錄器影片檢舉交通違規", en: "Reporting traffic violations with dashcam footage" },
    description: {
      zh: "各警察局的檢舉系統都有檔案格式和大小限制，每個縣市不同。格式不符或檔案太大時，建議轉成 MP4，接受的縣市最多。",
      en: "Taiwan's police reporting systems limit file format and size, and every city is different. If your file is too large or the format isn't accepted, MP4 is the most widely accepted choice.",
    },
    preset: { outputFormat: "mp4", qualityLevel: "high", maxWidth: "", targetSizeKB: 0 },
    notes: [
      {
        zh: "能直接上傳原始檔，就不要轉檔。系統不接受你的格式、或檔案太大時，才轉成 MP4。",
        en: "If the system accepts your original file, don't convert it. Convert to MP4 only when the format isn't accepted or the file is too large.",
      },
      {
        zh: "一定要保留原始檔。國道公路警察局提醒，日後提起行政訴訟時，法院可能要求檢舉人提出原始影片。",
        en: "Always keep the original. The National Highway Police note that courts may ask for the original footage if the case goes to court.",
      },
      {
        zh: "不要降低解析度，車牌才看得清楚。臺北市建議只擷取違規片段；本工具不能剪輯長度，請先用手機剪好：iPhone 用「照片」App、Android 用 Google 相簿，都能另存剪好的片段、留著原始影片。",
        en: "Don't lower the resolution, so the license plate stays readable. Taipei suggests submitting only the relevant clip; this tool can't trim, so cut it on your phone first: Photos on iPhone or Google Photos on Android can both save the trimmed clip separately and keep the original.",
      },
    ],
    sources: [SOURCE_TAIPEI_REPORT, SOURCE_NTPC_REPORT, SOURCE_FREEWAY_REPORT],
    // 各縣市的數字只寫在文章裡，卡片不重複寫：規定會改，同一個數字寫兩個地方遲早會不一致
    guide: {
      path: TRAFFIC_REPORT_GUIDE_PATH,
      label: { zh: "各縣市檔案大小與格式對照表", en: "File limits by city" },
    },
  },
  {
    id: "learning-portfolio-video",
    region: "TW",
    title: { zh: "學習歷程：多元表現影片壓到 10MB 以內", en: "Learning portfolio: achievement videos under 10MB" },
    description: {
      zh: "高中上傳學習歷程的影音檔案限 mp3、mp4，每件上限 10MB。套用後會轉成 MP4、壓到 9MB，需要時自動縮小解析度。",
      en: "Taiwan's high school learning portfolio accepts mp3 or mp4 audio and video of up to 10MB each. This converts to MP4 and compresses to 9MB, lowering the resolution if needed.",
    },
    preset: { outputFormat: "mp4", qualityLevel: "standard", maxWidth: "", targetSizeKB: 9000 },
    notes: [
      {
        zh: "影片越長畫面越小：1080p 影片約 30 秒會是 720p、1～2 分鐘 480p、3 分鐘 360p。",
        en: "The longer the video, the smaller the picture: from 1080p, about 30 seconds gives 720p, 1–2 minutes 480p and 3 minutes 360p.",
      },
      {
        zh: "本工具不能剪輯長度，太長請先用手機剪短（iPhone 用「照片」App、Android 用 Google 相簿），原始影片要留著。",
        en: "This tool can't trim videos. Shorten long ones on your phone first (Photos on iPhone or Google Photos on Android) and keep the original.",
      },
    ],
    sources: [SOURCE_LEARNING_PORTFOLIO_LIMIT],
    guide: LEARNING_PORTFOLIO_GUIDE,
  },
  {
    id: "old-pc-video",
    region: "global",
    title: { zh: "舊電腦要另外下載播放器才能看", en: "Older computers need extra player software to play videos" },
    description: {
      zh: "Windows 7 以後的電腦，選 MP4 就能播放。非常舊的 Windows Media Player 只支援 WMV、AVI 等格式；AVI 裡的編碼不一定有安裝，所以建議選 WMV。",
      en: "On Windows 7 or later, MP4 works. Very old versions of Windows Media Player only support formats like WMV and AVI; AVI may need extra codecs, so WMV is the safer choice.",
    },
    preset: { outputFormat: "wmv", qualityLevel: "standard", maxWidth: "", targetSizeKB: 0 },
    notes: [],
    sources: [SOURCE_MS_WMP],
  },
  {
    id: "share-with-others",
    region: "global",
    title: { zh: "影片要傳給別人，怕對方打不開", en: "Sending a video to someone else" },
    description: {
      zh: "你沒辦法確定對方用什麼手機或播放器。MDN 的說明是，H.264 是瀏覽器、作業系統和各種裝置支援最廣的編碼之一，也是 MP4 最常用的編碼。",
      en: "You can't know what phone or player the other person uses. MDN notes that H.264 is one of the most widely supported codecs across browsers, operating systems and devices, and the most common codec in MP4 files.",
    },
    preset: { outputFormat: "mp4", qualityLevel: "standard", maxWidth: "", targetSizeKB: 0 },
    notes: [],
    sources: [SOURCE_MDN_CODECS],
  },
  {
    id: "iphone-mov",
    region: "global",
    title: { zh: "iPhone 的 MOV 給 Windows 或剪輯軟體用", en: "iPhone MOV files for Windows or editing software" },
    description: {
      zh: "轉成 MP4（H.264），比較不會遇到打不開的問題：MDN 的說明是，要給其他軟體播放的影片，通常會選 H.264 來確保相容性。",
      en: "Converting to MP4 (H.264) avoids most playback problems: MDN notes that video meant for playback in other software typically uses H.264 for compatibility.",
    },
    preset: { outputFormat: "mp4", qualityLevel: "standard", maxWidth: "", targetSizeKB: 0 },
    notes: [],
    sources: [SOURCE_MDN_CODECS],
  },
  {
    id: "line-video",
    region: "global",
    title: { zh: "用 LINE 傳影片", en: "Sending videos on LINE" },
    description: {
      zh: "轉成 MP4、720p，檔案比較小，比較容易傳送成功。",
      en: "MP4 at 720p keeps the file small, so it sends more reliably.",
    },
    preset: { outputFormat: "mp4", qualityLevel: "standard", maxWidth: "1280", targetSizeKB: 0 },
    notes: [NOTE_SUGGESTED_ONLY],
    sources: [],
  },
  {
    id: "shopee-product-video",
    region: "TW",
    title: { zh: "蝦皮商品影片", en: "Shopee product videos" },
    description: {
      zh: "蝦皮規定：只接受 MP4、最大 30MB、解析度不超過 1280 × 1280、長度 10～60 秒。套用後會壓到 29MB 以內，橫式影片也會縮到 720p。",
      en: "Shopee requires MP4 only, up to 30MB, no larger than 1280 × 1280, and 10–60 seconds long. Applying this keeps the file under 29MB and scales landscape videos to 720p.",
    },
    preset: { outputFormat: "mp4", qualityLevel: "standard", maxWidth: "1280", targetSizeKB: 29000 },
    notes: [
      {
        zh: "直式影片（例如 1080 × 1920）目前無法縮到 1280 × 1280 以內。",
        en: "Portrait videos (e.g. 1080 × 1920) can't be scaled within 1280 × 1280 yet.",
      },
      {
        zh: "本工具不能剪輯長度，超過 60 秒請先自行剪短。",
        en: "This tool can't trim videos. Cut anything longer than 60 seconds first.",
      },
    ],
    sources: [SOURCE_SHOPEE_VIDEO],
  },
  {
    id: "discord-video",
    region: "global",
    title: { zh: "Discord 分享影片片段", en: "Sharing clips on Discord" },
    description: {
      zh: "Discord 免費帳號上傳上限是 20MB。套用後會壓到 19MB 以內，需要縮小解析度時會自動調整。",
      en: "Discord's free upload limit is 20MB. Applying this keeps the file under 19MB, lowering the resolution only if needed.",
    },
    preset: { outputFormat: "mp4", qualityLevel: "standard", maxWidth: "", targetSizeKB: 19000 },
    notes: [],
    sources: [SOURCE_DISCORD],
  },
  {
    id: "email-video",
    region: "global",
    title: { zh: "用 Email 寄影片", en: "Sending videos by email" },
    description: {
      zh: "Gmail 附件總共上限 25MB，影片很容易超過。480p 檔案最小；還是太大的話，建議改用雲端硬碟分享連結。",
      en: "Gmail attachments are limited to 25MB in total, which videos easily exceed. 480p gives the smallest file; if it's still too big, share a cloud drive link instead.",
    },
    preset: { outputFormat: "mp4", qualityLevel: "small", maxWidth: "854", targetSizeKB: 0 },
    notes: [NOTE_SUGGESTED_SETTINGS],
    sources: [SOURCE_GMAIL],
  },
  {
    id: "web-background-video",
    region: "global",
    title: { zh: "網頁背景影片", en: "Website background videos" },
    description: {
      zh: "WebM 是網頁常用的影片格式：MDN 的說明是，WebM 裡的 VP9 在現代瀏覽器支援很廣，壓縮效率也比 H.264 好。本工具的 WebM 限制 60 秒內，適合短的背景循環影片。",
      en: "WebM is a common video format for the web. MDN notes that VP9 in WebM is widely supported in modern browsers and compresses better than H.264. Our WebM output is limited to 60 seconds, which suits short background loops.",
    },
    preset: { outputFormat: "webm", qualityLevel: "standard", maxWidth: "", targetSizeKB: 0 },
    notes: [],
    sources: [SOURCE_MDN_CODECS],
  },
];

// ── JPG 轉 PDF（aws-v6.11.0）──────────────────────────────
export const pdfScenarios: Scenario<PdfPreset>[] = [
  {
    id: "photo-documents-to-pdf",
    region: "global",
    title: { zh: "拍照文件合成 PDF", en: "Turn document photos into one PDF" },
    description: {
      zh: "用手機拍下申請表、收據、合約這類多頁文件，照頁序合成一個 A4 PDF，方便寄信或上傳。直拍的照片會自動轉正，每頁留一點邊界，印出來不會切到字。",
      en: "Photograph a multi-page document such as a form, receipt, or contract, and combine the photos in order into one A4 PDF that's easy to email or upload. Portrait photos are rotated upright, and each page keeps a small margin so nothing is cut off when printed.",
    },
    preset: { pageSize: "a4", margin: "narrow", qualityLevel: "standard", targetSizeKB: 0 },
    notes: [
      {
        zh: "這個工具不會自動裁掉背景，也不會把拍歪的文件拉直。拍的時候盡量正對文件、讓文件填滿畫面，效果最好。",
        en: "This tool doesn't crop the background or straighten skewed pages. For the best result, hold the phone straight above the document and fill the frame.",
      },
      {
        zh: "網站有檔案大小規定時（例如 5MB 以下），在「目標檔案大小」填入上限。",
        en: "If the site has a file size limit (for example, under 5MB), enter it under Target File Size.",
      },
    ],
    sources: [],
    // aws-v6.15.0：工具頁連回指南（60 天 SEO 計畫策略 C：工具頁與指南互相連結）
    guide: {
      path: JPG_TO_PDF_GUIDE_PATH,
      label: { zh: "完整教學：排順序、紙張大小、壓到指定大小", en: "Full guide: page order, page size and file size" },
    },
  },
  // aws-v6.24.0：超商雲端列印（決策紀錄 SE-LOG-174；Robert 2027/1/1 要求 ibon、FamiPort 分成兩張）
  // 數字的出處是兩家的雲端列印網，2027/1/1 查證；跟文章 /blog/ibon-famiport-print 綁在一起
  {
    id: "ibon-print",
    region: "TW",
    title: { zh: "7-11 ibon 列印：照片合成 A4 PDF", en: "7-Eleven ibon printing: photos as one A4 PDF" },
    description: {
      zh: "ibon 雲端列印網單筆最多 8 個檔案、總大小 15MB。把要印的照片或拍照的文件照順序合成一份 A4 PDF、壓到 15MB 以內，上傳一次就能在機台印完。",
      en: "ibon cloud printing takes up to 8 files and 15MB per upload. Combine the photos or photographed pages you want to print into one A4 PDF under 15MB, so a single upload prints everything at the kiosk.",
    },
    preset: { pageSize: "a4", margin: "narrow", qualityLevel: "standard", targetSizeKB: 15000 },
    notes: [
      {
        zh: "ibon 不支援 iPhone 的 HEIC 照片，這裡可以直接選 HEIC，轉出來的 PDF 就能上傳。",
        en: "ibon doesn't accept iPhone HEIC photos, but you can choose HEIC photos here and upload the resulting PDF.",
      },
      {
        zh: "ibon 建議單一文件 20 頁以內，機台下載和預覽比較順；張數多時可以分成幾份 PDF。",
        en: "ibon recommends 20 pages or fewer per document for smooth downloading and previewing at the kiosk; split into several PDFs if you have more.",
      },
    ],
    sources: [
      { label: { zh: "ibon 雲端列印網：檔案上傳說明", en: "ibon cloud printing: upload rules" }, url: SOURCE_URL_IBON_UPLOAD },
      { label: { zh: "ibon 雲端列印網：常見問題", en: "ibon cloud printing: FAQ" }, url: SOURCE_URL_IBON_FAQ },
    ],
    guide: {
      path: CONVENIENCE_PRINT_GUIDE_PATH,
      label: { zh: "完整教學：ibon、全家上傳限制與檔案準備", en: "Full guide: ibon and FamiPort limits and file preparation" },
    },
  },
  {
    id: "famiport-print",
    region: "TW",
    title: { zh: "全家 FamiPort 列印：照片合成 A4 PDF", en: "FamilyMart FamiPort printing: photos as one A4 PDF" },
    description: {
      zh: "FamiPort 雲端列印最多 30 個檔案、總大小 20MB。把要印的照片或拍照的文件照順序合成一份 A4 PDF、壓到 20MB 以內，再上傳取得列印碼。",
      en: "FamiPort cloud printing takes up to 30 files and 20MB in total. Combine the photos or photographed pages you want to print into one A4 PDF under 20MB, then upload it to get a print code.",
    },
    preset: { pageSize: "a4", margin: "narrow", qualityLevel: "standard", targetSizeKB: 20000 },
    notes: [
      {
        zh: "FamiPort 的圖檔格式沒有 iPhone 的 HEIC，這裡可以直接選 HEIC，轉出來的 PDF 就能上傳。",
        en: "FamiPort doesn't list iPhone HEIC photos as supported, but you can choose HEIC photos here and upload the resulting PDF.",
      },
      {
        zh: "上傳後檔案保留 5 天，請在期限內到門市列印。",
        en: "Uploaded files are kept for 5 days, so print them at a store within that time.",
      },
    ],
    sources: [
      { label: { zh: "FamiPort 雲端列印", en: "FamiPort cloud printing" }, url: SOURCE_URL_FAMIPORT_PRINT },
      { label: { zh: "FamiPort 雲端列印：列印 Q&A", en: "FamiPort cloud printing: Q&A" }, url: SOURCE_URL_FAMIPORT_FAQ },
    ],
    guide: {
      path: CONVENIENCE_PRINT_GUIDE_PATH,
      label: { zh: "完整教學：ibon、全家上傳限制與檔案準備", en: "Full guide: ibon and FamiPort limits and file preparation" },
    },
  },
  {
    id: "learning-portfolio-documents",
    region: "TW",
    title: { zh: "學習歷程：照片合成 PDF（4MB）", en: "Learning portfolio: photos as one PDF (4MB)" },
    description: {
      zh: "高中上傳學習歷程的文件限 pdf、jpg、png，每件上限 4MB。把學習單、作品每一頁的照片照順序合成一個 A4 PDF，壓到 4MB 以內。",
      en: "Taiwan's high school learning portfolio accepts pdf, jpg or png documents of up to 4MB each. Combine photos of each worksheet or project page, in order, into one A4 PDF under 4MB.",
    },
    preset: { pageSize: "a4", margin: "narrow", qualityLevel: "standard", targetSizeKB: 4000 },
    notes: [
      {
        zh: "iPhone 的 HEIC 照片不在可以上傳的格式裡，這裡可以直接選 HEIC，轉出來的 PDF 就能上傳。",
        en: "iPhone HEIC photos aren't an accepted format, but you can choose HEIC photos here and upload the resulting PDF.",
      },
      {
        zh: "上傳平台、時間、件數依各高中公告。",
        en: "Each high school announces its own upload platform, schedule and number of items.",
      },
    ],
    sources: [SOURCE_LEARNING_PORTFOLIO_LIMIT],
    guide: LEARNING_PORTFOLIO_GUIDE,
  },
  {
    id: "university-application-documents",
    region: "TW",
    title: { zh: "申請入學：照片合成備審 PDF（5MB）", en: "University application: photos as a review PDF (5MB)" },
    description: {
      zh: "116 學年度大學申請入學，自己做 PDF 上傳時，每一大項的檔案以 5MB 為限。把獎狀、證書、作品的照片照順序合成一個 A4 PDF，壓到 5MB 以內。",
      en: "For Taiwan's 2027 university application, each section you upload as your own PDF is limited to 5MB. Combine photos of certificates or projects, in order, into one A4 PDF under 5MB.",
    },
    preset: { pageSize: "a4", margin: "narrow", qualityLevel: "standard", targetSizeKB: 5000 },
    notes: [
      {
        zh: "「勾選」高中已上傳的學習歷程檔案不用壓縮；每個校系只能選勾選或 PDF 上傳其中一種。",
        en: "Selecting portfolio files your high school already uploaded needs no compressing. For each department, choose either selecting or uploading PDFs, not both.",
      },
      {
        zh: "正式上傳 116 年 4 月 29 日起，按下確認後不能修改，確認前請再檢查一次。",
        en: "Uploads open April 29, 2027 and can't be changed after you confirm, so check again before confirming.",
      },
    ],
    sources: [SOURCE_APPLY116_RULES],
    guide: LEARNING_PORTFOLIO_GUIDE,
  },
  // aws-v6.22.0：租屋補助（300 億元中央擴大租金補貼）線上申請的上傳文件（決策紀錄 SE-LOG-171）
  // 5MB 的出處是國土署的線上申請教學手冊，2027/1/1 查證；數字只寫在這裡和文章，官方改了兩邊一起改
  {
    id: "rent-subsidy-documents",
    region: "TW",
    title: { zh: "租屋補助：租約、存摺合成 PDF", en: "Taiwan rent subsidy: lease and passbook as one PDF" },
    description: {
      zh: "租屋補助（300 億元中央擴大租金補貼）線上申請要上傳存摺和當年度租賃契約，格式限 PNG、JPG、PDF，每份文件不得超過 5MB。把租約每一頁的照片照順序合成一個 A4 PDF，壓到 5MB 以內。",
      en: "Online applications for Taiwan's rent subsidy (the NT$30 billion Central Government Expanded Rent Subsidy) ask for your passbook and this year's lease, as PNG, JPG or PDF files of up to 5MB each. Combine a photo of each lease page, in order, into one A4 PDF under 5MB.",
    },
    preset: { pageSize: "a4", margin: "narrow", qualityLevel: "standard", targetSizeKB: 5000 },
    notes: [
      {
        zh: "5MB 會平均分給每一頁，頁數越多，小字越容易變模糊。每頁分到不到 170 KB（5MB 約 30 頁）時，工具會提醒你拆成幾個 PDF 分別上傳。",
        en: "The 5MB is shared evenly across the pages, so the more pages, the blurrier small text gets. When each page gets less than 170 KB (about 30 pages at 5MB), the tool will suggest splitting into several PDFs.",
      },
      {
        zh: "這個工具不會自動裁掉背景，也不會把拍歪的文件拉直。拍的時候正對文件、讓文件填滿畫面，字會比較清楚。",
        en: "This tool doesn't crop the background or straighten skewed pages. Hold the phone straight above the document and fill the frame for clearer text.",
      },
    ],
    sources: [
      {
        label: { zh: "內政部國土管理署：300 億元中央擴大租金補貼線上申請教學手冊（第 15 頁）", en: "National Land Management Agency: online application guide for the rent subsidy (page 15)" },
        url: RENT_SUBSIDY_MANUAL_URL,
      },
    ],
    guide: {
      path: RENT_SUBSIDY_GUIDE_PATH,
      label: { zh: "完整教學：官方規定、頁數多怎麼辦", en: "Full guide: official rules and long leases" },
    },
  },
];

// ── FAQ ──────────────────────────────────────────────────

// PDF 壓縮的情境卡（aws-v6.24.0，SE-LOG-175；Robert 2027/1/1 同意第一批：租屋補助 5MB、ibon 15MB、FamiPort 20MB）
// 數字跟上面 JPG 轉 PDF 的同名情境、文章綁在一起，官方改了要一起改
export const pdfCompressScenarios: Scenario<PdfCompressPreset>[] = [
  {
    id: "rent-subsidy-pdf",
    region: "TW",
    title: { zh: "租屋補助：PDF 壓到 5MB", en: "Taiwan rent subsidy: PDF under 5MB" },
    description: {
      zh: "租屋補助（300 億元中央擴大租金補貼）線上申請，每份文件不得超過 5MB。租約、存摺已經是 PDF 時，用這個設定壓到 5MB 以內。",
      en: "Online applications for Taiwan's rent subsidy accept documents of up to 5MB each. If your lease or passbook is already a PDF, use this to get it under 5MB.",
    },
    preset: { level: "standard", targetSizeKB: 5000 },
    notes: [
      {
        zh: "5MB 會分給每一頁，頁數越多小字越容易糊；每頁分到不到 170 KB（約 30 頁以上）時，頁面會提醒你分成幾個檔案上傳。",
        en: "The 5MB is shared across the pages, so small text blurs more as pages increase. Under 170 KB per page (about 30 pages or more), the page suggests splitting into several files.",
      },
    ],
    sources: [
      {
        label: { zh: "內政部國土管理署：300 億元中央擴大租金補貼線上申請教學手冊（第 15 頁）", en: "National Land Management Agency: online application guide for the rent subsidy (page 15)" },
        url: RENT_SUBSIDY_MANUAL_URL,
      },
    ],
    guide: {
      path: RENT_SUBSIDY_GUIDE_PATH,
      label: { zh: "完整教學：官方規定、頁數多怎麼辦", en: "Full guide: official rules and long leases" },
    },
  },
  {
    id: "learning-portfolio-pdf",
    region: "TW",
    title: { zh: "學習歷程：PDF 壓到 4MB", en: "Learning portfolio: PDF under 4MB" },
    description: {
      zh: "高中上傳學習歷程的文件限 pdf、jpg、png，每件上限 4MB。PDF 太大時，用高畫質當上限壓到 4MB 以內，文字不會變成圖片。",
      en: "Taiwan's high school learning portfolio accepts documents of up to 4MB each. If your PDF is too large, this compresses it under 4MB with High quality as the limit, and text stays as text.",
    },
    preset: { level: "high", targetSizeKB: 4000 },
    notes: [
      {
        zh: "上傳平台、時間、件數依各高中公告。",
        en: "Each high school announces its own upload platform, schedule and number of items.",
      },
    ],
    sources: [SOURCE_LEARNING_PORTFOLIO_LIMIT],
    guide: LEARNING_PORTFOLIO_GUIDE,
  },
  {
    id: "university-application-pdf",
    region: "TW",
    title: { zh: "申請入學：備審 PDF 壓到 5MB", en: "University application: review PDF under 5MB" },
    description: {
      zh: "116 學年度大學申請入學，自己做 PDF 上傳時，每一大項的檔案以 5MB 為限。Canva、Word 匯出的 PDF 太大時，用高畫質當上限壓到 5MB 以內。",
      en: "For Taiwan's 2027 university application, each section you upload as your own PDF is limited to 5MB. If a PDF exported from Canva or Word is too large, this compresses it under 5MB with High quality as the limit.",
    },
    preset: { level: "high", targetSizeKB: 5000 },
    notes: [
      {
        zh: "「勾選」高中已上傳的學習歷程檔案不用壓縮；每個校系只能選勾選或 PDF 上傳其中一種。",
        en: "Selecting portfolio files your high school already uploaded needs no compressing. For each department, choose either selecting or uploading PDFs, not both.",
      },
      {
        zh: "正式上傳 116 年 4 月 29 日起，按下確認後不能修改，確認前請再檢查一次。",
        en: "Uploads open April 29, 2027 and can't be changed after you confirm, so check again before confirming.",
      },
    ],
    sources: [SOURCE_APPLY116_RULES],
    guide: LEARNING_PORTFOLIO_GUIDE,
  },
  {
    id: "ibon-print-pdf",
    region: "TW",
    title: { zh: "7-11 ibon 列印：PDF 壓到 15MB", en: "7-Eleven ibon printing: PDF under 15MB" },
    description: {
      zh: "ibon 雲端列印網單筆最多 8 個檔案、總大小 15MB。要印的 PDF 太大時，用高畫質當上限壓到 15MB 以內，印出來還是清楚。",
      en: "ibon cloud printing takes up to 8 files and 15MB per upload. If your PDF is too large, this compresses it under 15MB with High quality as the limit, so it still prints clearly.",
    },
    preset: { level: "high", targetSizeKB: 15000 },
    notes: [
      {
        zh: "15MB 是 8 個檔案加起來的總大小；要一起上傳好幾個檔案時，請把目標再調小。ibon 也建議單一文件 20 頁以內。",
        en: "15MB is the total for up to 8 files; lower the target if you're uploading several files together. ibon also recommends 20 pages or fewer per document.",
      },
    ],
    sources: [
      { label: { zh: "ibon 雲端列印網：檔案上傳說明", en: "ibon cloud printing: upload rules" }, url: SOURCE_URL_IBON_UPLOAD },
      { label: { zh: "ibon 雲端列印網：常見問題", en: "ibon cloud printing: FAQ" }, url: SOURCE_URL_IBON_FAQ },
    ],
    guide: {
      path: CONVENIENCE_PRINT_GUIDE_PATH,
      label: { zh: "完整教學：ibon、全家上傳限制與檔案準備", en: "Full guide: ibon and FamiPort limits and file preparation" },
    },
  },
  {
    id: "famiport-print-pdf",
    region: "TW",
    title: { zh: "全家 FamiPort 列印：PDF 壓到 20MB", en: "FamilyMart FamiPort printing: PDF under 20MB" },
    description: {
      zh: "FamiPort 雲端列印最多 30 個檔案、總大小 20MB。要印的 PDF 太大時，用高畫質當上限壓到 20MB 以內。",
      en: "FamiPort cloud printing takes up to 30 files and 20MB in total. If your PDF is too large, this compresses it under 20MB with High quality as the limit.",
    },
    preset: { level: "high", targetSizeKB: 20000 },
    notes: [
      {
        zh: "20MB 是所有檔案加起來的總大小；要一起上傳好幾個檔案時，請把目標再調小。上傳後檔案保留 5 天。",
        en: "20MB is the total for all files; lower the target if you're uploading several files together. Uploaded files are kept for 5 days.",
      },
    ],
    sources: [
      { label: { zh: "FamiPort 雲端列印：列印 Q&A", en: "FamiPort cloud printing: Q&A" }, url: SOURCE_URL_FAMIPORT_FAQ },
    ],
    guide: {
      path: CONVENIENCE_PRINT_GUIDE_PATH,
      label: { zh: "完整教學：ibon、全家上傳限制與檔案準備", en: "Full guide: ibon and FamiPort limits and file preparation" },
    },
  },
];

export const faqItems: FaqItem[] = [
  {
    id: "which-bitrate",
    tools: ["music"],
    question: { zh: "kbps 要選多少？", en: "Which kbps should I choose?" },
    answer: [
      {
        zh: "kbps 是每秒的資料量。數字越大，聲音的細節越多，檔案也越大。不確定的話，用預設的 256 就可以。",
        en: "kbps is the amount of data per second. Higher numbers keep more detail but make larger files. If you're not sure, the default of 256 is a good choice.",
      },
      {
        zh: "原始檔案的音質比較低時，選再高也不會變清楚，只會讓檔案變大。",
        en: "If the original file is lower quality, choosing a higher number won't make it clearer. It only makes the file larger.",
      },
    ],
    guide: BITRATE_GUIDE,
  },
  {
    id: "do-i-need-to-convert",
    tools: ["music", "video"],
    question: { zh: "一定要轉檔嗎？什麼時候不需要？", en: "Do I really need to convert? When don't I?" },
    answer: [
      {
        zh: "不一定。如果檔案只在你自己的電腦上播放，安裝免費的 VLC 播放器通常比轉檔更快，它幾乎能播所有常見格式。",
        en: "Not always. If you'll only play the file on your own computer, installing the free VLC player is often faster than converting — it plays almost every common format.",
      },
      {
        zh: "這些情況才建議轉檔：檔案要給別人（你沒辦法確定對方有什麼播放器）、不能自己裝軟體的電腦（例如公司或學校的電腦）、電視、車用音響、手機內建 App 這類不能另外裝播放器的裝置，以及要上傳到有格式限制的網站。",
        en: "Converting makes sense when: you're sending the file to someone else, you're on a computer where you can't install software (e.g. at work or school), you're playing it on a TV, car stereo or a phone's built-in app, or you're uploading to a site with format rules.",
      },
    ],
  },
  {
    id: "compress-to-target-size",
    tools: ["image"],
    question: { zh: "怎麼把照片壓到 5MB 或 600KB 以下？", en: "How do I get a photo under 5MB or 600KB?" },
    answer: [
      {
        zh: "在「目標檔案大小」填入網站規定的上限，例如 5 MB 或 600 KB，上傳照片後按「全部處理」。網站會自動找出不超過這個大小的最高畫質，輸出成 JPEG。",
        en: "Enter the site's limit under Target File Size, such as 5 MB or 600 KB, then add your photos and click Process All. The tool finds the highest quality that fits and saves it as a JPEG.",
      },
      {
        zh: "目標設得很小時，只降低畫質還不夠，網站會等比例縮小圖片的寬和高。列表會顯示輸出的尺寸；如果網站有最低像素規定，請先確認再上傳。",
        en: "For very small targets, lowering quality isn't enough, so the width and height are scaled down too. The output dimensions are shown in the list — check them if the site has a minimum pixel requirement.",
      },
    ],
    article: {
      path: PHOTO_TOO_LARGE_GUIDE_PATH,
      label: { zh: "照片太大無法上傳：常見平台上限與壓不下去的原因", en: "Photo too large to upload: platform limits and common problems" },
    },
  },
  {
    id: "is-id-upload-safe",
    tools: ["image"],
    question: { zh: "照片會被上傳嗎？", en: "Are my photos uploaded?" },
    answer: [
      {
        zh: "一般不會。照片直接在你的手機或電腦上處理，不會傳到我們的伺服器。",
        en: "Normally, no. Photos are processed on your phone or computer and never reach our server.",
      },
      {
        zh: "少數情況這台裝置處理不了，例如圖片太大、瀏覽器太舊，這時會先問你要不要上傳。同意上傳的話，原始檔轉完就刪除，轉好的檔案最長約 90 分鐘後自動刪除。",
        en: "Occasionally your device can't process a photo, for example when it's too large or the browser is outdated. We ask before uploading those. If you agree, the original is deleted right after conversion and the converted file within about 90 minutes.",
      },
    ],
  },
  {
    id: "why-mp4",
    tools: ["video"],
    question: { zh: "為什麼影片建議轉成 MP4？", en: "Why do you recommend MP4 for videos?" },
    answer: [
      {
        zh: "MP4（H.264 編碼）是目前最多裝置能直接播放的格式。很多手機和相機用 HEVC（H.265）錄影，檔案比較小，但 Windows 要另外購買延伸模組才能播放。",
        en: "MP4 (H.264) plays on more devices than any other format. Many phones and cameras record in HEVC (H.265), which makes smaller files but needs a paid extension to play on Windows.",
      },
    ],
  },
  {
    id: "pdf-is-upload",
    tools: ["pdf"],
    question: { zh: "照片會上傳嗎？", en: "Are my photos uploaded?" },
    answer: [
      {
        zh: "不會。處理照片、組成 PDF，都在你的手機或電腦上完成，檔案不會傳到我們的伺服器。用 Ctrl+V 貼上的截圖也一樣。",
        en: "No. Processing the photos and building the PDF both happen on your phone or computer. Nothing is sent to our server. The same goes for screenshots you paste with Ctrl+V.",
      },
      {
        zh: "這台裝置處理不了某張圖片時（例如圖片太大），會顯示失敗，不會改成上傳。可以先把那張照片縮小，或換一張。",
        en: "If your device can't process a photo (for example, it's too large), it is marked as failed. It is never uploaded instead. Try shrinking that photo first, or use a different one.",
      },
    ],
  },
  {
    id: "pdf-target-size",
    tools: ["pdf"],
    question: { zh: "PDF 太大、上傳不了怎麼辦？", en: "The PDF is too large to upload. What can I do?" },
    answer: [
      {
        zh: "在「目標檔案大小」填入網站規定的上限，例如 2 MB，再按「產生 PDF」。網站會把這個大小平均分給每一頁，自動調整畫質，必要時縮小圖片。",
        en: "Enter the site's limit under Target File Size, such as 2 MB, then click Create PDF. The size is shared evenly across the pages, and quality (and, if needed, image size) is adjusted for you.",
      },
      {
        zh: "頁數多、目標又小時，每一頁能用的空間很少，字可能看不清楚。這時可以分成兩個 PDF，或確認網站是否允許比較大的檔案。",
        en: "With many pages and a small target, each page gets very little space and text may become hard to read. Split it into two PDFs, or check whether the site accepts larger files.",
      },
    ],
    article: {
      path: JPG_TO_PDF_GUIDE_PATH,
      label: { zh: "JPG 轉 PDF 怎麼做：排順序、紙張大小、壓到指定大小", en: "JPG to PDF guide: page order, page size and file size" },
    },
  },
  {
    id: "pdf-original-quality",
    tools: ["pdf"],
    question: { zh: "合成 PDF 會讓照片變模糊嗎？", en: "Will the PDF make my photos blurry?" },
    answer: [
      {
        zh: "選「原畫質」就不會：JPG 和 PNG 會原封不動放進 PDF，不重新壓縮，畫質跟原圖一樣。直拍的照片一樣會轉正。PDF 的大小大約是所有圖片加起來。",
        en: "Not if you choose Original. JPG and PNG files go into the PDF as they are, with no recompression, so quality stays the same. Portrait photos are still turned upright. The PDF will be about as large as all the images combined.",
      },
      {
        zh: "HEIC、WebP 不能直接放進 PDF，會轉成高畫質的 JPG。選「標準」以下的品質，或填了目標檔案大小時，照片會重新壓縮，PDF 會比較小；這時照片的長邊最多 3508 像素，是 A4 用 300 dpi 列印的大小，列印看不出差別。",
        en: "HEIC and WebP can't go into a PDF directly, so they're converted to high-quality JPG. With Standard or lower quality, or a target file size, photos are recompressed and the PDF is smaller. The long side is then capped at 3508 pixels, which is A4 printed at 300 dpi, so prints look the same.",
      },
    ],
  },
  {
    id: "pdf-order-and-limit",
    tools: ["pdf"],
    question: { zh: "可以調整頁面順序和方向嗎？一次最多幾張？", en: "Can I change the page order and rotation? How many photos at once?" },
    answer: [
      {
        zh: "可以。用每張圖片旁邊的上、下箭頭調整順序，PDF 會照列表由上到下排列。方向不對的照片按旋轉鈕，每按一次順時針轉 90 度；旋轉不會重新壓縮照片。",
        en: "Yes. Use the up and down arrows next to each photo. The PDF follows the list from top to bottom. If a photo is sideways, tap the rotate button to turn it 90° clockwise. Rotating doesn't recompress the photo.",
      },
      {
        zh: "一次最多 50 張。每一張都要先在你的裝置上處理好再組成 PDF，張數太多時手機的記憶體可能不夠。",
        en: "Up to 50 photos at a time. Each one is processed on your device before the PDF is built, so too many photos can run a phone out of memory.",
      },
    ],
  },
  // ── aws-v6.16.0：PDF 合併 ──
  {
    id: "pdfmerge-is-upload",
    tools: ["pdf_merge"],
    question: { zh: "PDF 會上傳嗎？", en: "Are my PDFs uploaded?" },
    answer: [
      {
        zh: "不會。檢查檔案、合併 PDF，都在你的手機或電腦上完成，檔案不會傳到我們的伺服器。",
        en: "No. Checking the files and merging them both happen on your phone or computer. Nothing is sent to our server.",
      },
    ],
  },
  {
    id: "pdfmerge-cannot-add",
    tools: ["pdf_merge"],
    question: { zh: "為什麼有些 PDF 不能合併？", en: "Why can't some PDFs be merged?" },
    answer: [
      {
        zh: "要輸入密碼才能打開的 PDF，目前不支援。請先用原本開啟它的軟體移除密碼，再加入。",
        en: "PDFs that need a password to open aren't supported yet. Remove the password in the app you normally open it with, then add it again.",
      },
      {
        zh: "有些 PDF 不用密碼就能打開，但製作的人設定了「不允許組合頁面」。我們會照這個設定，不合併這種檔案。",
        en: "Some PDFs open without a password, but their author has set them to not allow page assembly. We respect that setting and don't merge these files.",
      },
      {
        zh: "檔案損壞、副檔名是 .pdf 但其實不是 PDF，也會顯示無法加入。",
        en: "Damaged files, or files named .pdf that aren't really PDFs, are also marked as unable to add.",
      },
    ],
    // aws-v6.17.0：連到 PDF 合併指南
    article: {
      path: PDF_MERGE_GUIDE_PATH,
      label: { zh: "PDF 合併怎麼做：排順序、加不進去的原因、iPhone 存檔", en: "Merge PDF guide: ordering, files that can't be added, saving on iPhone" },
    },
  },
  {
    id: "pdfmerge-what-changes",
    tools: ["pdf_merge"],
    question: { zh: "合併後內容會變嗎？", en: "Does merging change the content?" },
    answer: [
      {
        zh: "頁面原封不動複製，不重新壓縮，文字、圖片的畫質跟原本一樣，合併後的大小大約是所有檔案加起來。",
        en: "Pages are copied as they are, with no recompression, so text and images look the same. The merged file is about as large as all the files combined.",
      },
      {
        zh: "有兩個地方不會保留：書籤（目錄）會消失；表單已經填好的內容還看得到，但欄位不能再修改。",
        en: "Two things aren't kept: bookmarks (the outline) are removed, and form fields still show what was filled in but can no longer be edited.",
      },
    ],
  },
  {
    id: "pdfmerge-order-and-limit",
    tools: ["pdf_merge"],
    question: { zh: "可以調整順序嗎？一次最多幾個？", en: "Can I change the order? How many files at once?" },
    answer: [
      {
        zh: "可以。用每個檔案旁邊的上、下箭頭調整順序，合併後的 PDF 會照清單由上到下排列。",
        en: "Yes. Use the up and down arrows next to each file. The merged PDF follows the list from top to bottom.",
      },
      {
        zh: "一次最多 20 個檔案、合計 200MB。檔案都要先放進手機或電腦的記憶體才能合併，太多太大時可能記憶體不夠。",
        en: "Up to 20 files and 200MB in total. All files have to fit in your device's memory to be merged, so too many or too large files may run out of memory.",
      },
    ],
  },
  // ── aws-v6.18.0：PDF 轉 JPG（數字跟 lib/pdfToJpg.ts 一致，改的時候要一起改）──
  {
    id: "pdftojpg-is-upload",
    tools: ["pdf_to_jpg"],
    question: { zh: "PDF 會上傳嗎？", en: "Is my PDF uploaded?" },
    answer: [
      {
        zh: "不會。打開 PDF、把每一頁轉成 JPG，都在你的手機或電腦上完成，PDF 和轉好的圖片都不會傳到我們的伺服器。",
        en: "No. Opening the PDF and turning each page into a JPG both happen on your phone or computer. Neither the PDF nor the images are sent to our server.",
      },
      {
        zh: "有密碼的 PDF，密碼也只用來在你的裝置上打開檔案，不會上傳，也不會保存。",
        en: "For password-protected PDFs, the password is only used to open the file on your device. It isn't uploaded or saved.",
      },
    ],
  },
  {
    id: "pdftojpg-dpi",
    tools: ["pdf_to_jpg"],
    question: { zh: "150 dpi 和 300 dpi 要選哪個？", en: "Should I choose 150 or 300 dpi?" },
    answer: [
      {
        zh: "在手機、電腦上看，或傳 LINE、Email，選 150 dpi 就夠清楚，檔案也小。要列印，或要放大看很小的字，選 300 dpi，圖片的長寬是 150 dpi 的 2 倍，檔案會大好幾倍（看內容而定，實測約 2～6 倍）。",
        en: "For viewing on a phone or computer, or sending by message or email, 150 dpi is clear enough and keeps files small. For printing, or zooming in on small text, choose 300 dpi: images are twice as wide and tall as at 150 dpi, and files are several times larger (about 2–6 times in our tests, depending on the content).",
      },
      {
        zh: "比 A4 大很多的頁面（例如 A3 用 300 dpi），圖片會超過手機能處理的大小，這時會自動降低解析度，讓整頁都放得進一張圖片。",
        en: "Pages much larger than A4 (such as A3 at 300 dpi) would be too big for phones to handle, so the resolution is lowered automatically to fit the whole page in one image.",
      },
    ],
    // aws-v6.20.0：連到 PDF 轉 JPG 指南
    article: {
      path: PDF_TO_JPG_GUIDE_PATH,
      label: { zh: "PDF 轉 JPG 怎麼做：解析度、指定頁碼、iPhone 存到照片", en: "PDF to JPG guide: resolution, page ranges, saving to Photos on iPhone" },
    },
  },
  {
    id: "pdftojpg-limit",
    tools: ["pdf_to_jpg"],
    question: { zh: "一次最多幾頁？檔案最大多大？", en: "How many pages and how large a file?" },
    answer: [
      {
        zh: "一次一個 PDF，最大 200MB，一次最多轉 200 頁。超過 200 頁的 PDF，選「全部」會轉第 1～200 頁；其他頁選「指定頁碼」，例如填 201-300 再轉一次。",
        en: "One PDF at a time, up to 200MB, and up to 200 pages per conversion. For longer PDFs, All pages converts pages 1–200; for the rest, use Choose pages, e.g. 201-300, and convert again.",
      },
      {
        zh: "轉好的圖片要先放在裝置的記憶體裡才能下載，所以全部加起來超過 500MB 時會停下來，請改用 150 dpi 再試一次。",
        en: "The images have to fit in your device's memory before you can download them, so conversion stops if they add up to more than 500MB. Try 150 dpi instead.",
      },
    ],
  },
  // aws-v6.19.0：指定頁碼（lib/pageRange.ts）
  {
    id: "pdftojpg-pages",
    tools: ["pdf_to_jpg"],
    question: { zh: "可以只轉其中幾頁嗎？", en: "Can I convert only some pages?" },
    answer: [
      {
        zh: "可以。選「指定頁碼」，填要轉的頁，用逗號分開，連續的頁用 - 連起來。例如「1-3, 8」會轉第 1、2、3、8 頁；只要第 5 頁就填「5」。",
        en: "Yes. Choose pages and enter the ones you want, separated by commas, with - for a run of pages. For example, 1-3, 8 converts pages 1, 2, 3 and 8; for just page 5, enter 5.",
      },
      {
        zh: "轉出來的圖片照頁碼排列，檔名也是原本的頁碼，例如第 8 頁是「原檔名-p008.jpg」。",
        en: "The images are in page order and named by their original page number, so page 8 is name-p008.jpg.",
      },
    ],
  },
  {
    id: "pdftojpg-cannot",
    tools: ["pdf_to_jpg"],
    question: { zh: "為什麼有些 PDF 轉不了，或轉出來跟原本不一樣？", en: "Why can't some PDFs be converted, or look different?" },
    answer: [
      {
        zh: "要密碼才能打開的 PDF，輸入正確的密碼就能轉。檔案損壞、副檔名是 .pdf 但其實不是 PDF，會顯示無法打開。",
        en: "PDFs that need a password can be converted once you enter the right password. Damaged files, or files named .pdf that aren't really PDFs, can't be opened.",
      },
      {
        zh: "PDF 裡沒有附上字型時，會用你裝置上的字型顯示，字的樣子可能跟原本稍微不同。少數用 XFA 格式做的動態表單，轉出來可能只有一頁提示文字，看不到表單內容。",
        en: "If a PDF doesn't include its fonts, your device's fonts are used, so text may look slightly different. A few dynamic forms made in the XFA format may come out as a single page of notice text instead of the form.",
      },
    ],
  },
  {
    id: "pdftojpg-save",
    tools: ["pdf_to_jpg"],
    question: { zh: "轉好的圖片怎麼存？", en: "How do I save the images?" },
    answer: [
      {
        zh: "只有一頁時直接下載 JPG；多頁時打包成一個 ZIP 下載，檔名是「原檔名-p001.jpg」這樣照頁碼排列。",
        en: "A single page downloads as a JPG. Several pages download as one ZIP, with files named like name-p001.jpg in page order.",
      },
      {
        zh: "iPhone、iPad 按「儲存圖片」會打開分享選單，選「儲存影像」就會把全部圖片存到照片；也可以改按「下載 ZIP」。圖片加起來超過 50MB 時分享選單打不開，會改成下載 ZIP，存到「檔案」App。",
        en: "On iPhone and iPad, Save Images opens the share menu; choose Save Image to put them all in Photos. You can also use Download ZIP. If the images add up to more than 50MB, the share menu can't open them, so they download as a ZIP to the Files app instead.",
      },
    ],
  },
  // ── aws-v6.21.0：PDF 壓縮（數字跟 lib/pdfCompress.ts、lib/pdfCompressCore.ts 一致，改的時候要一起改）──
  {
    id: "pdfcompress-is-upload",
    tools: ["pdf_compress"],
    question: { zh: "PDF 會上傳嗎？", en: "Is my PDF uploaded?" },
    answer: [
      {
        zh: "不會。檢查檔案、壓縮 PDF，都在你的手機或電腦上完成，原檔和壓縮後的檔案都不會傳到我們的伺服器。",
        en: "No. Checking and compressing both happen on your phone or computer. Neither the original nor the compressed file is sent to our server.",
      },
    ],
  },
  {
    id: "pdfcompress-what-changes",
    tools: ["pdf_compress"],
    question: { zh: "壓縮會改變什麼？文字還能選取嗎？", en: "What does compressing change? Can I still select text?" },
    answer: [
      {
        zh: "只重新壓縮 PDF 裡的照片和掃描頁：縮小尺寸、重新存成 JPG。文字、線條、字型都不動，壓縮後還能選取、搜尋文字；表單、書籤、連結也會保留。",
        en: "Only the photos and scanned pages inside the PDF are recompressed: they're resized and saved again as JPG. Text, lines, and fonts stay as they are, so you can still select and search text. Forms, bookmarks, and links are kept too.",
      },
      {
        zh: "圖片的畫質會稍微下降。「高畫質」圖片長邊最多 2400 像素，適合列印；「標準」1800 像素；「最小」1300 像素，掃描的小字可能比較模糊。黑白掃描的頁面會存成彩色 JPG，看起來一樣。",
        en: "Images lose a little quality. High quality keeps images up to 2400 pixels on the long side, good for printing; Standard keeps 1800; Smallest keeps 1300, where small scanned text may look softer. Black-and-white scans are saved as color JPGs but look the same.",
      },
    ],
  },
  // aws-v6.24.0：壓到指定大小（數字跟 lib/pdfCompressCore.ts 的 TARGET_MIN_EDGE、TARGET_MIN_QUALITY 一致）
  {
    id: "pdfcompress-target",
    tools: ["pdf_compress"],
    question: { zh: "可以壓到指定大小嗎？", en: "Can I compress to a specific size?" },
    answer: [
      {
        zh: "可以。選好 PDF 後，在「目標檔案大小」填網站規定的大小，例如 5 MB。壓縮程度會變成畫質上限：本來就在目標以內的不會壓得更小；超過才會降低圖片畫質、縮小圖片。",
        en: "Yes. After choosing a PDF, enter the size the site allows in Target File Size, such as 5 MB. The compression level becomes the quality limit: files already within the target aren't squeezed further, and larger ones get lower image quality and smaller images.",
      },
      {
        zh: "為了讓字還看得清楚，圖片最小只會縮到長邊 1000 像素（整頁約等於 A4 85 dpi）。到這個底線還超過目標、或文字和字型本身就超過目標時，會顯示壓不到，不會給你一個太糊的檔案。",
        en: "To keep text readable, images are never made smaller than 1000 pixels on the long side (about 85 dpi for a full A4 page). If the PDF is still over the target at that point, or its text and fonts alone exceed the target, you'll be told it can't be reached instead of getting a blurry file.",
      },
    ],
    article: {
      path: PDF_COMPRESS_GUIDE_PATH,
      label: { zh: "PDF 壓縮怎麼做：壓縮程度、壓到指定大小、壓不小的原因", en: "Compress PDF guide: levels, target sizes, and why some PDFs won't shrink" },
    },
  },
  {
    id: "pdfcompress-not-smaller",
    tools: ["pdf_compress"],
    question: { zh: "為什麼有些 PDF 壓不小？", en: "Why don't some PDFs get smaller?" },
    answer: [
      {
        zh: "PDF 的大小多半來自照片和掃描頁。內容主要是文字、表格、線條的 PDF 本來就很小，幾乎壓不小。",
        en: "A PDF's size mostly comes from its photos and scanned pages. PDFs that are mostly text, tables, or lines are already small and barely shrink.",
      },
      {
        zh: "圖片已經壓縮過、解析度不高的，也很難再變小。少數特殊格式的圖片（例如 JPEG 2000、JBIG2、印刷用的 CMYK 色彩）會照原樣保留。壓縮後沒有變小時，網頁會直接告訴你，建議使用原本的檔案。",
        en: "Images that are already compressed or low resolution won't shrink much either. A few special image formats (such as JPEG 2000, JBIG2, and CMYK print colors) are kept as they are. If the PDF doesn't get smaller, the page tells you and suggests using the original.",
      },
    ],
    // aws-v6.23.0：連到 PDF 壓縮指南
    article: {
      path: PDF_COMPRESS_GUIDE_PATH,
      label: { zh: "PDF 壓縮怎麼做：壓縮程度、壓不小的原因、還是太大怎麼辦", en: "Compress PDF guide: levels, why some PDFs won't shrink, and what to do next" },
    },
  },
  {
    id: "pdfcompress-cannot",
    tools: ["pdf_compress"],
    question: { zh: "哪些 PDF 不能壓縮？一次最多多大？", en: "Which PDFs can't be compressed? How large can a file be?" },
    answer: [
      {
        zh: "要輸入密碼才能打開的 PDF，目前不支援，請先用原本開啟它的軟體移除密碼。製作的人設定了「不允許修改」的 PDF，我們會照這個設定不壓縮；只限制其他功能（例如不能列印）的，壓縮後會保留原本的限制。",
        en: "PDFs that need a password to open aren't supported yet; remove the password in the app you normally use first. If the author doesn't allow changes, we respect that and don't compress the file. If only other things are restricted (such as printing), the compressed file keeps the same restrictions.",
      },
      {
        zh: "有數位簽章的 PDF 可以壓縮，但壓縮會改動檔案，簽章會失效，網頁會先提醒你確認。要送出有簽章的正式文件，請用原本的檔案。",
        en: "PDFs with a digital signature can be compressed, but compressing changes the file, so the signature will no longer be valid. The page asks you to confirm first. If you need to submit the signed document, use the original.",
      },
      {
        zh: "一次壓縮 1 個 PDF，最大 200MB。整個檔案都要先放進手機或電腦的記憶體才能處理。",
        en: "One PDF at a time, up to 200MB. The whole file has to fit in your device's memory to be processed.",
      },
    ],
  },
  // ── aws-v6.12.0：影片轉 GIF（影片工具）、影片轉 MP3 ──
  {
    id: "video-gif",
    tools: ["video"],
    question: { zh: "怎麼把影片做成 GIF？", en: "How do I turn a video into a GIF?" },
    answer: [
      {
        zh: "「輸出格式」選 GIF，填從第幾秒開始、要做幾秒（最多 10 秒），再按處理。GIF 每秒 12 張、寬度最多 480px，沒有聲音。",
        en: "Choose GIF under Output Format, enter where to start and how many seconds to use (up to 10), then process it. The GIF has 12 frames per second, is up to 480px wide, and has no sound.",
      },
      {
        zh: "GIF 每一張都是完整的圖片，幾秒鐘就可能比整支影片還大。想要小一點就縮短長度；需要聲音或比較長的片段，請改用 MP4。",
        en: "Every GIF frame is a full image, so a few seconds can be larger than the whole video. Use a shorter clip for a smaller file, or MP4 if you need sound or a longer clip.",
      },
    ],
  },
  {
    id: "mp3-is-upload",
    tools: ["mp3"],
    question: { zh: "影片會上傳嗎？", en: "Is my video uploaded?" },
    answer: [
      {
        zh: "通常不會。把影片的聲音轉成 MP3 或 M4A，是在你的手機或電腦上完成的，影片不會傳到我們的伺服器。",
        en: "Usually not. Converting the sound to MP3 or M4A happens on your phone or computer, and the video isn't sent to our server.",
      },
      {
        zh: "少數情況瀏覽器做不到，例如瀏覽器比較舊（像 iOS 26 以前的 Safari），或是 AVI、WMV 影片。這時會顯示「需要上傳」，你按下「上傳處理」後影片才會上傳；上傳的影片轉完就刪除，轉好的檔案最長約 90 分鐘後自動刪除。上傳處理的影片最大 200MB、最長 2 小時。",
        en: "In a few cases the browser can't do it, such as an older browser (like Safari before iOS 26) or an AVI or WMV video. You'll see Needs upload, and the video is uploaded only after you tap Upload. Uploaded videos are deleted right after conversion, and the result within about 90 minutes. Uploaded videos can be up to 200MB and 2 hours long.",
      },
    ],
    // aws-v6.17.0：工具頁連回 MP4 轉 MP3 指南（12/25 上線時只有指南連到工具頁）
    article: {
      path: MP4_TO_MP3_GUIDE_PATH,
      label: { zh: "MP4 轉 MP3 怎麼做：MP3、M4A 和音質怎麼選", en: "MP4 to MP3 guide: choosing MP3 or M4A and the quality" },
    },
  },
  {
    id: "mp3-or-m4a",
    tools: ["mp3"],
    question: { zh: "MP3 和 M4A 要選哪個？", en: "Should I choose MP3 or M4A?" },
    answer: [
      {
        zh: "要放進車用音響、舊的播放器，或不確定對方用什麼裝置，選 MP3，幾乎都能播放。",
        en: "For car stereos, older players, or when you don't know what device will play it, choose MP3. It plays almost everywhere.",
      },
      {
        zh: "用 iPhone、Apple 音樂，或想保留最好的音質，選 M4A。手機、相機拍的影片，聲音大多已經是 AAC，轉 M4A 時會直接取出、不重新壓縮，音質跟影片一樣，而且幾乎不用等。",
        en: "For iPhone, Apple Music, or the best quality, choose M4A. The sound in phone and camera videos is usually already AAC, so M4A copies it out without recompressing: same quality as the video, and almost instant.",
      },
    ],
  },
  {
    id: "mp3-quality",
    tools: ["mp3"],
    question: { zh: "音質（kbps）要選多少？", en: "Which quality (kbps) should I choose?" },
    answer: [
      {
        zh: "轉出來的音質不會比影片原本的聲音更好，選得比原本高只會讓檔案變大。不確定就用預設的 192 kbps；只有說話的內容（例如講座、會議）可以選 128 kbps，檔案更小。",
        en: "The result can't sound better than the video's original audio; choosing higher only makes the file bigger. If you're not sure, keep the default 192 kbps. For speech only (talks, meetings), 128 kbps makes a smaller file.",
      },
    ],
  },
];

export function getFaqForTool(tool: ToolKey): FaqItem[] {
  return faqItems.filter((item) => item.tools.includes(tool));
}
