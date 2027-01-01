// 每一頁的標題與描述（SEO）。這裡是唯一的資料來源：
// - 前端：切換頁面時更新 <title>、description、canonical（components/PageMeta.tsx）
// - build：vite.config.ts 用它產生 sitemap.xml 與 seo-pages.json
// - 後端：送出 index.html 前，依 seo-pages.json 填入這一頁的標題與分享卡片（utils/seoHtml.js）
// ⚠️ 新增頁面時，除了 App.tsx 的路由，也要在這裡加一筆，否則後端會把它當成不存在的頁面回 404。
// 例外：部落格文章不用在這裡加，下面的 blogPages 會從 lib/blog.ts 自動產生。
// 這個檔案只放純資料，不要 import React 或瀏覽器的東西：vite.config.ts 在 Node 裡也會讀它
// （所以 import 用相對路徑，不能用 "@/"）
import { blogPostPath, blogPosts } from "./blog";

export const SITE_URL = "https://studioerinn.com";
export const SITE_NAME = "StudioErinn 愛爾琳冒險者工坊";
// 分享到 LINE、Facebook 時的預覽大圖（1200×630）
export const OG_IMAGE_PATH = "/og-image.png";

export interface LocalizedText {
  zh: string;
  en: string;
}

export interface PageMeta {
  path: string;
  title: LocalizedText;
  description: LocalizedText;
}

const blogPages: PageMeta[] = blogPosts.map((post) => ({
  path: blogPostPath(post),
  title: post.seoTitle,
  description: post.summary,
}));

export const seoPages: PageMeta[] = [
  {
    path: "/",
    title: {
      zh: "StudioErinn 愛爾琳冒險者工坊｜免費線上圖片壓縮、音樂與影片轉檔",
      en: "StudioErinn | Free Online Image Compressor, Audio & Video Converter",
    },
    description: {
      zh: "免費的線上工具網站：圖片壓縮、HEIC 轉 JPG、音樂與影片格式轉換，打開就能用。不用註冊、沒有廣告，圖片在你的裝置上處理、不用上傳，影音檔約 90 分鐘內自動刪除。",
      en: "Free online tools: image compression, HEIC to JPG, and audio & video conversion. No sign-up, no ads. Images stay on your device; audio and video files are deleted within about 90 minutes.",
    },
  },
  {
    path: "/compress",
    title: {
      zh: "線上圖片壓縮・照片縮小・HEIC 轉 JPG｜StudioErinn",
      en: "Online Image Compressor: Shrink Photos & HEIC to JPG | StudioErinn",
    },
    description: {
      zh: "免費線上壓縮圖片，可以指定壓到 5MB、600KB 以下，也支援 JPG、PNG、WebP、HEIC 互轉，iPhone 照片直接轉成 JPG。照片在你的裝置上處理，不用上傳，也不用註冊。",
      en: "Compress images online for free — down to a target size such as 5MB or 600KB. Supports JPG, PNG, WebP, and HEIC, including iPhone photos. Photos are processed on your device, with no upload and no sign-up.",
    },
  },
  {
    // aws-v6.11.0。標題是暫定版，等 Robert 和市場調查定稿後再換
    // 用「JPG 轉 PDF」不用「圖片轉 PDF」：Google 搜尋趨勢熱度 346 對 51（2026/12/23 查）
    path: "/jpg-to-pdf",
    title: {
      zh: "JPG 轉 PDF・多張照片合併成一個 PDF（免上傳）｜StudioErinn",
      en: "JPG to PDF: Combine Photos into One PDF (No Upload) | StudioErinn",
    },
    description: {
      zh: "免費把 JPG、PNG、HEIC 照片照順序合併成一個 PDF，可以選 A4 或原圖大小，也能把整份 PDF 壓到 2MB 這類指定大小以下。照片在你的裝置上處理，不用上傳、不用註冊，也沒有浮水印。",
      en: "Combine JPG, PNG, and HEIC photos into one PDF for free, in the order you choose. Pick A4 or the original image size, and even shrink the whole PDF under a target such as 2MB. Photos are processed on your device: no upload, no sign-up, no watermark.",
    },
  },
  {
    // aws-v6.16.0。網址與標題 Robert 2026/12/27 選定（Google Trends：pdf合併 453，是查過最大的字）
    path: "/pdf-merge",
    title: {
      zh: "PDF 合併・多個 PDF 合成一個檔案（免上傳）｜StudioErinn",
      en: "Merge PDF: Combine PDFs into One File (No Upload) | StudioErinn",
    },
    description: {
      zh: "免費把多個 PDF 照你排的順序合併成一個檔案，頁面原封不動、不重新壓縮，一次最多 20 個、合計 200MB。PDF 在你的裝置上處理，不用上傳、不用註冊，也沒有浮水印。",
      en: "Merge several PDFs into one file for free, in the order you choose. Pages are copied as they are, with no recompression — up to 20 files and 200MB at a time. PDFs are processed on your device: no upload, no sign-up, no watermark.",
    },
  },
  {
    // aws-v6.18.0。標題先照 JPG 轉 PDF、PDF 合併的寫法，等 Robert 確認後再定稿
    path: "/pdf-to-jpg",
    title: {
      zh: "PDF 轉 JPG・每一頁存成圖片（免上傳）｜StudioErinn",
      en: "PDF to JPG: Save Every Page as an Image (No Upload) | StudioErinn",
    },
    description: {
      zh: "免費把 PDF 每一頁轉成 JPG 圖片，可選 150 dpi（螢幕、傳 LINE）或 300 dpi（列印），有密碼的 PDF 輸入密碼也能轉，一次最多 200 頁。PDF 在你的裝置上處理，不用上傳、不用註冊，也沒有浮水印。",
      en: "Turn every page of a PDF into a JPG for free, at 150 dpi (screens, messaging) or 300 dpi (printing). Password-protected PDFs work once you enter the password, up to 200 pages at a time. Processed on your device: no upload, no sign-up, no watermark.",
    },
  },
  {
    // aws-v6.21.0 上線；標題 Robert 2026/12/29 選 B（Google Trends 台灣、過去 12 個月，pdf合併＝76：
    // pdf壓縮＝壓縮pdf 38、pdf縮小 4、pdf檔案大小 1、pdf變小 0，所以用「縮小…檔案大小」不用「變小」）
    path: "/pdf-compress",
    title: {
      zh: "PDF 壓縮・縮小 PDF 檔案大小（免上傳）｜StudioErinn",
      en: "Compress PDF: Reduce PDF File Size (No Upload) | StudioErinn",
    },
    description: {
      zh: "免費把 PDF 裡的照片和掃描頁重新壓縮，讓檔案變小，可選高畫質、標準、最小，也能壓到指定大小（例如 5MB）；文字不動，壓縮後還能選取。一次一個、最大 200MB。PDF 在你的裝置上處理，不用上傳、不用註冊，也沒有浮水印。",
      en: "Shrink a PDF for free by recompressing its photos and scanned pages, at High quality, Standard, or Smallest, or down to a target size such as 5MB. Text is left as it is and can still be selected. One file at a time, up to 200MB. Processed on your device: no upload, no sign-up, no watermark.",
    },
  },
  {
    path: "/music",
    title: {
      zh: "線上 MP3 轉檔・M4A 轉 MP3・音樂格式轉換｜StudioErinn",
      en: "Online MP3 Converter: M4A to MP3 & Audio Formats | StudioErinn",
    },
    description: {
      zh: "免費線上音樂轉檔，支援 MP3、AAC、ALAC、WAV、FLAC 互轉，可選 96～320 kbps 音質。不用註冊，單檔最大 300MB。",
      en: "Convert audio online for free between MP3, AAC, ALAC, WAV, and FLAC, at 96 to 320 kbps. No sign-up, up to 300MB per file.",
    },
  },
  {
    path: "/video",
    title: {
      zh: "線上影片壓縮與轉檔・MOV 轉 MP4｜StudioErinn",
      en: "Online Video Compressor & Converter: MOV to MP4 | StudioErinn",
    },
    description: {
      zh: "免費線上壓縮影片，可以指定壓到 20MB 這類大小以內，也能轉成 MP4、WebM、MOV、AVI、WMV，並選擇 1080p、720p 等解析度。不用註冊，單檔最大 200MB。",
      en: "Compress videos online for free, down to a target size such as 20MB, or convert them to MP4, WebM, MOV, AVI, or WMV, with resolutions such as 1080p and 720p. No sign-up, up to 200MB per file.",
    },
  },
  {
    // aws-v6.12.0。搜尋趨勢「mp4轉mp3」56、「影片轉mp3」30（2026/12/21 查，影片壓縮=65），標題兩個說法都放。
    // 標題 Robert 2026/12/25 定稿：「免上傳」放前面，手機搜尋結果被截斷時也看得到。
    // MOV 不放標題：2026/12/25 查 Google Trends（台灣、過去 12 個月）mp4轉mp3=73、mov轉mp4=23，mov轉mp3／mov to mp3／iphone影片轉mp3 都接近 0
    path: "/video-to-mp3",
    title: {
      zh: "影片轉 MP3・MP4 轉 MP3 免上傳線上提取音檔｜StudioErinn",
      en: "Video to MP3: MP4 to MP3 with No Upload, Extract Audio Online | StudioErinn",
    },
    description: {
      zh: "免費把 MP4、MOV（iPhone 影片）、WebM、MKV 影片的聲音存成 MP3 或 M4A，可選 96～320 kbps 音質。在你的裝置上處理，影片不用上傳、不用註冊；AVI、WMV 會先問你，同意後才上傳轉換。",
      en: "Save the sound from MP4, MOV (iPhone videos), WebM, or MKV videos as MP3 or M4A for free, at 96 to 320 kbps. Processed on your device: no upload, no sign-up. For AVI and WMV, we ask first and upload only if you agree.",
    },
  },
  {
    path: "/about",
    title: { zh: "關於｜StudioErinn 愛爾琳冒險者工坊", en: "About | StudioErinn" },
    description: {
      zh: "愛爾琳冒險者工坊是由 Robert Lin 獨立開發與維護的免費線上工具網站，提供圖片壓縮、音樂與影片轉檔，不用註冊、沒有廣告。",
      en: "StudioErinn is a free online toolkit independently built and maintained by Robert Lin, offering image compression and audio & video conversion. No sign-up, no ads.",
    },
  },
  {
    path: "/blog",
    title: { zh: "部落格｜StudioErinn", en: "Blog | StudioErinn" },
    description: {
      zh: "StudioErinn 的故事、開發過程，以及圖片、音樂、影片工具的使用指南。",
      en: "The story behind StudioErinn, how it's built, and guides to its image, audio and video tools.",
    },
  },
  ...blogPages,
  {
    path: "/changelog",
    title: { zh: "更新日誌｜StudioErinn", en: "Changelog | StudioErinn" },
    description: {
      zh: "StudioErinn 的更新紀錄：新功能與改善。",
      en: "StudioErinn's changelog: new features and improvements.",
    },
  },
  {
    path: "/contact",
    title: { zh: "聯絡我們｜StudioErinn", en: "Contact | StudioErinn" },
    description: {
      zh: "回報轉檔錯誤、建議新工具，歡迎寄信到 hello@studioerinn.com。",
      en: "Report a conversion problem or suggest a new tool — email hello@studioerinn.com.",
    },
  },
  {
    path: "/privacy",
    title: { zh: "隱私權政策｜StudioErinn", en: "Privacy Policy | StudioErinn" },
    description: {
      zh: "StudioErinn 如何處理你的檔案、伺服器紀錄與 Google Analytics 流量統計：圖片在你的裝置上處理，影音檔最長約 90 分鐘自動刪除，也說明如何拒絕統計。",
      en: "How StudioErinn handles your files, server logs and Google Analytics statistics: images are processed on your device, audio and video are deleted within about 90 minutes, and how to opt out of analytics.",
    },
  },
  {
    path: "/disclaimer",
    title: { zh: "免責聲明｜StudioErinn", en: "Disclaimer | StudioErinn" },
    description: {
      zh: "使用 StudioErinn 前請先閱讀：服務按原樣提供、使用限制、著作權與轉檔結果說明。",
      en: "Please read before using StudioErinn: services provided as is, usage limits, copyright, and conversion results.",
    },
  },
];

// 不存在的網址：顯示 404 頁，並告訴搜尋引擎不要收錄（noindex）
export const notFoundMeta: PageMeta = {
  path: "/404",
  title: { zh: "找不到頁面｜StudioErinn", en: "Page Not Found | StudioErinn" },
  description: {
    zh: "找不到這個頁面，請回到首頁使用 StudioErinn 的線上工具。",
    en: "This page could not be found. Return to the home page to use StudioErinn's online tools.",
  },
};

// 依網址找這一頁的資料；結尾多一個 / 也算同一頁（/about/ = /about）。找不到回傳 null
export function findPageMeta(pathname: string): PageMeta | null {
  let normalized = pathname;
  if (normalized.length > 1 && normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }
  const found = seoPages.find((page) => page.path === normalized);
  if (found) {
    return found;
  }
  return null;
}

// 網址的正式寫法（canonical）：一律是 https://studioerinn.com 開頭、不帶 www
export function canonicalUrl(path: string): string {
  if (path === "/") {
    return `${SITE_URL}/`;
  }
  return `${SITE_URL}${path}`;
}
