// 部落格文章的唯一資料來源：/blog 列表、/blog/:slug 內文、sitemap 與分享卡片都讀這裡。
//
// 新增文章：在 blogPosts 加一筆就好。App.tsx 的路由不用改，seo.ts 也會自動把它加進 sitemap。
//
// ⚠️ 這個檔案會被 seo.ts 引用，而 seo.ts 在 build 時由 vite.config.ts 在 Node 裡讀取：
// - 只放純資料，不要 import React 或瀏覽器的東西
// - import 要用相對路徑（"./i18n"），不能用 "@/lib/i18n"，Node 那邊不認得 @ 別名
//
// 規定的數字只寫查得到官方來源的，並在文章裡標上查證日期。
import type { LocalizedText } from "./i18n";

export type BlogCategory = "story" | "devlog" | "guide";

export type BlogListItem = {
  // 粗體的開頭，可省略
  lead?: LocalizedText;
  text: LocalizedText;
};

export type BlogTableCell = {
  text: LocalizedText;
  // 有 url 就顯示成外部連結（例如官方網站）
  url?: string;
};

export type BlogBlock =
  | { type: "heading"; text: LocalizedText }
  | { type: "paragraph"; text: LocalizedText }
  | { type: "list"; ordered: boolean; items: BlogListItem[] }
  | { type: "table"; headers: LocalizedText[]; rows: BlogTableCell[][] }
  // 站內連結按鈕
  | { type: "link"; path: string; text: LocalizedText };

export type BlogPost = {
  slug: string;
  category: BlogCategory;
  // YYYY/MM/DD，跟更新日誌同一種寫法
  date: string;
  title: LocalizedText;
  // 瀏覽器分頁與搜尋結果的標題
  seoTitle: LocalizedText;
  // 列表卡片的摘要，也是搜尋結果的描述
  summary: LocalizedText;
  blocks: BlogBlock[];
};

export const blogCategories: Record<BlogCategory, { label: LocalizedText; className: string }> = {
  story: { label: { zh: "品牌故事", en: "Our Story" }, className: "bg-amber-50 text-amber-700 border-amber-100" },
  devlog: { label: { zh: "開發手記", en: "Dev Notes" }, className: "bg-indigo-50 text-indigo-700 border-indigo-100" },
  guide: { label: { zh: "工具指南", en: "Guides" }, className: "bg-emerald-50 text-emerald-700 border-emerald-100" },
};

export const TRAFFIC_REPORT_GUIDE_PATH = "/blog/traffic-report-video-limits";

// 由新到舊排列
export const blogPosts: BlogPost[] = [
  {
    slug: "why-i-built-studioerinn",
    category: "story",
    date: "2026/12/18",
    title: {
      zh: "StudioErinn開發日誌：踏上轉職後端工程師，將日常觀察轉變為開發需求",
      en: "StudioErinn Dev Journal: Becoming a Backend Engineer by Turning Everyday Problems into Features",
    },
    seoTitle: {
      zh: "StudioErinn開發日誌：踏上轉職後端工程師，將日常觀察轉變為開發需求",
      en: "StudioErinn Dev Journal: Becoming a Backend Engineer",
    },
    summary: {
      zh: "音樂放不進手機、行車紀錄器影片打不開、證件照不符規格。這篇記錄 Robert 為什麼把自己遇到的檔案問題做成工具，以及一個人怎麼維護這個網站。",
      en: "Music that won't import, dashcam videos that won't play, ID photos that get rejected. Why Robert turned his own file problems into tools, and how one person maintains the site.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "我是 Robert，正在轉職成為後端工程師。在開始學程式之前，我沒有軟體相關的學經歷。StudioErinn 是我邊學邊做出來的網站，需求大多來自我自己在日常生活裡遇到的問題。",
          en: "I'm Robert, and I'm changing careers to become a backend engineer. I had no software background before I started learning to code. I built StudioErinn while learning, and most of its features come from problems I ran into in everyday life.",
        },
      },
      { type: "heading", text: { zh: "我遇到的問題", en: "The problems I ran into" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "音樂放不進手機：", en: "Music that wouldn't import: " },
            text: {
              zh: "FLAC 檔沒辦法放進 iPhone 和 MacBook 的「音樂」App。",
              en: "FLAC files can't be added to the Music app on iPhone or MacBook.",
            },
          },
          {
            lead: { zh: "影片打不開：", en: "Videos that wouldn't play: " },
            text: {
              zh: "行車紀錄器錄的影片要先轉檔，電腦才能播放；比較舊的電腦還要另外下載播放器。",
              en: "Dashcam footage had to be converted before my computer could play it, and older computers needed a separate player.",
            },
          },
          {
            lead: { zh: "證件照不符規格：", en: "ID photos that didn't fit the rules: " },
            text: {
              zh: "在政府網站上傳證件照，格式和檔案大小都有規定，不符合就傳不上去。",
              en: "Government websites set rules for photo format and file size, and reject anything that doesn't match.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "這些都是小事，但每次遇到，都得重新找一次工具、重新搞懂一次設定。",
          en: "Each one is a small problem. But every time, I had to find a tool and work out the settings all over again.",
        },
      },
      { type: "heading", text: { zh: "為什麼想自己做", en: "Why I built my own" } },
      {
        type: "paragraph",
        text: {
          zh: "網路上已經有很多線上工具，可是有些網站看起來很久沒有更新，也看不出還有沒有人在管理。我不確定上面的說明是不是還正確，也不知道檔案上傳之後會怎麼處理。",
          en: "There are plenty of online tools, but some look like they haven't been updated in years, with no sign that anyone still looks after them. I couldn't tell whether their instructions were still correct, or what happened to my files after uploading.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "所以我想做一個改良版：介面清楚、說明跟得上現況，而且找得到負責的人。對正在學後端的我來說，這也是把課堂上學到的東西，變成真的有人能用的服務。",
          en: "So I set out to make a better version: a clear interface, up-to-date information, and a real person you can contact. For someone learning backend development, it was also a chance to turn lessons into a service people can actually use.",
        },
      },
      { type: "heading", text: { zh: "一個人怎麼維護", en: "How one person maintains it" } },
      {
        type: "paragraph",
        text: {
          zh: "StudioErinn 從設計、開發到上線後的維護，都由我一個人負責。人手少，就更不能只靠記憶，所以我把檢查變成固定的步驟：",
          en: "I handle StudioErinn on my own, from design and development to running it day to day. With no team behind me, I can't rely on memory, so checking is a fixed routine:",
        },
      },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "先讓程式檢查：", en: "Automated checks first: " },
            text: {
              zh: "上傳、轉檔、壓縮和下載都寫了自動測試。測試沒有全部通過，新版本就不會發布。",
              en: "Uploading, converting, compressing and downloading are all covered by automated tests. If any test fails, the new version isn't released.",
            },
          },
          {
            lead: { zh: "再自己走一遍：", en: "Then a manual run: " },
            text: {
              zh: "我會像使用者一樣上傳檔案、轉檔、下載，確認拿到的檔案可以用。",
              en: "I upload, convert and download files the way a visitor would, and make sure the result works.",
            },
          },
          {
            lead: { zh: "規定要回頭查：", en: "Rules get rechecked: " },
            text: {
              zh: "政府機關和平台的規定會改。我會記錄查證日期並定期複查；找不到官方資料的，就寫「待確認」，不用猜的。",
              en: "Government and platform rules change. I record when each one was checked and review them regularly. If I can't find an official source, I say so instead of guessing.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "最後一點是真的遇過。寫交通違規檢舉影片的指南時，我重新查了一次官方頁面，發現網站上原本寫的臺北市檔案上限已經不對，就一起改掉了。測試和複查沒辦法保證完全不出錯，但能讓我早一點發現問題。",
          en: "That last point comes from experience. While writing the guide to traffic report videos, I rechecked the official pages and found that the Taipei file limit shown on this site was no longer right, so I fixed it. Tests and reviews can't rule out every mistake, but they help me catch problems sooner.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "網站新增或改善了什麼，會寫在更新日誌。部落格則寫那些功能背後的原因，以及使用時要注意的限制。",
          en: "New features and improvements are listed in the changelog. The blog covers the reasons behind them and the limits to keep in mind.",
        },
      },
      { type: "link", path: "/changelog", text: { zh: "查看更新日誌", en: "View the changelog" } },
      { type: "heading", text: { zh: "我想守住的原則", en: "Principles I want to keep" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "免註冊：", en: "No sign-up: " },
            text: { zh: "打開網頁就能用，不需要先建立帳號。", en: "Open the page and start. No account needed." },
          },
          {
            lead: { zh: "尊重隱私與智慧財產權：", en: "Respect for privacy and intellectual property: " },
            text: {
              zh: "上傳的檔案只用來轉檔，最長約 90 分鐘內自動刪除。引用其他網站的規定時，會附上來源並用自己的話整理。也請你只上傳自己有權使用的檔案。",
              en: "Uploaded files are used only for conversion and are deleted automatically within about 90 minutes. When I refer to another site's rules, I link to the source and explain them in my own words. Please only upload files you have the right to use.",
            },
          },
          {
            lead: { zh: "簡單上手：", en: "Easy to start: " },
            text: {
              zh: "不懂格式和設定也沒關係，選一個最接近的情境，按「套用」就會自動調好。",
              en: "You don't need to understand formats or settings. Pick the closest scenario and click Apply.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "接下來想做什麼", en: "What's next" } },
      {
        type: "paragraph",
        text: {
          zh: "目前 StudioErinn 只處理圖片、音樂和影片。我會先把這三類做好，確認功能穩定，再從大多數人日常會遇到的問題裡，找出下一個值得做的工具。",
          en: "For now, StudioErinn handles images, music and video. I want to get these three right and stable first, then look at the everyday problems most people face to decide what to build next.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "如果你也有每次都要重新找工具的小麻煩，歡迎告訴我。",
          en: "If there's a small problem that sends you searching for a tool every time, I'd love to hear about it.",
        },
      },
      { type: "link", path: "/contact", text: { zh: "聯絡我", en: "Contact me" } },
    ],
  },
  {
    slug: "traffic-report-video-limits",
    category: "guide",
    date: "2026/12/18",
    title: {
      zh: "交通違規檢舉影片上傳限制：各縣市檔案大小與格式整理",
      en: "Taiwan Traffic Report Uploads: File Size and Format Limits by City",
    },
    seoTitle: {
      zh: "交通違規檢舉影片上傳限制：各縣市檔案大小與格式｜StudioErinn",
      en: "Taiwan Traffic Report Uploads: File Limits by City | StudioErinn",
    },
    summary: {
      zh: "行車紀錄器影片太大、格式不符，傳不上檢舉系統？整理臺北、新北、桃園、新竹市、臺中、臺南、高雄的檔案大小和格式限制，附官方來源。",
      en: "Dashcam video too large or in the wrong format? File size and format limits for Taipei, New Taipei, Taoyuan, Hsinchu City, Taichung, Tainan and Kaohsiung, with official sources.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "要上傳行車紀錄器影片，卻因為檔案太大或格式不符被擋下來？每個縣市的限制都不一樣，這裡整理成一張表。",
          en: "Is your dashcam video being rejected because it's too large or in the wrong format? Every city in Taiwan sets its own limits. Here they are in one table.",
        },
      },
      {
        type: "heading",
        text: { zh: "先說結論：能傳原始檔，就不要轉檔", en: "In short: upload the original if you can" },
      },
      {
        type: "paragraph",
        text: {
          zh: "臺北市、臺南市、高雄市的檢舉說明都要求提供原始檔案，承辦人員才能確認拍攝的日期和時間。轉檔會產生新的檔案，檔案裡的拍攝資訊可能改變。",
          en: "Taipei, Tainan and Kaohsiung all ask for the original file so that officers can confirm when it was recorded. Converting creates a new file, and the recording information stored inside it may change.",
        },
      },
      { type: "paragraph", text: { zh: "請依這個順序處理：", en: "Follow this order:" } },
      {
        type: "list",
        ordered: true,
        items: [
          {
            lead: { zh: "格式和大小都符合：", en: "Format and size both fit: " },
            text: { zh: "直接上傳原始檔。", en: "upload the original." },
          },
          {
            lead: { zh: "檔案太大：", en: "The file is too large: " },
            text: {
              zh: "先擷取需要的片段，多數縣市的系統也建議這樣做。",
              en: "cut out the part you need first. Most of these systems recommend this too.",
            },
          },
          {
            lead: { zh: "格式不符，或擷取後還是太大：", en: "The format isn't accepted, or the clip is still too large: " },
            text: {
              zh: "才轉成 MP4，並保留原始解析度，車牌才看得清楚。",
              en: "convert it to MP4 and keep the original resolution so the license plate stays readable.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: { zh: "不管有沒有轉檔，都要把原始檔留著。", en: "Whether or not you convert, always keep the original file." },
      },
      { type: "heading", text: { zh: "各縣市的檔案限制", en: "Limits by city" } },
      {
        type: "table",
        headers: [
          { zh: "縣市", en: "City" },
          { zh: "大小與數量", en: "Size and number of files" },
          { zh: "影片格式", en: "Video formats" },
          { zh: "圖片格式", en: "Image formats" },
        ],
        rows: [
          [
            { text: { zh: "臺北市", en: "Taipei" }, url: "https://prsweb.tcpd.gov.tw/" },
            { text: { zh: "合計 80MB，最多 5 個檔案", en: "80MB in total, up to 5 files" } },
            { text: { zh: "MP4、MOV、WMV、AVI、3GP、TS", en: "MP4, MOV, WMV, AVI, 3GP, TS" } },
            { text: { zh: "JPEG、PNG、BMP、TIFF", en: "JPEG, PNG, BMP, TIFF" } },
          ],
          [
            { text: { zh: "新北市", en: "New Taipei" }, url: "https://tvrs.ntpd.gov.tw/Home/Report_Add" },
            { text: { zh: "合計 80MB，建議 20MB 以內", en: "80MB in total, 20MB or less recommended" } },
            { text: { zh: "MP4、MOV、WMV、AVI、MPEG、MKV、FLV、TS", en: "MP4, MOV, WMV, AVI, MPEG, MKV, FLV, TS" } },
            { text: { zh: "JPG、JPEG、PNG、GIF", en: "JPG, JPEG, PNG, GIF" } },
          ],
          [
            { text: { zh: "桃園市", en: "Taoyuan" }, url: "https://tvrweb.typd.gov.tw:3444/" },
            { text: { zh: "合計 80MB，單檔 50MB，最多 5 個檔案", en: "80MB in total, 50MB per file, up to 5 files" } },
            { text: { zh: "MP4、MOV、AVI、MPEG、MKV", en: "MP4, MOV, AVI, MPEG, MKV" } },
            { text: { zh: "JPG、JPEG、PNG、GIF", en: "JPG, JPEG, PNG, GIF" } },
          ],
          [
            { text: { zh: "新竹市", en: "Hsinchu City" }, url: "https://tra6.hccp.gov.tw/new/new.php" },
            { text: { zh: "合計 100MB", en: "100MB in total" } },
            { text: { zh: "MP4、MOV、WMV、AVI、3GP", en: "MP4, MOV, WMV, AVI, 3GP" } },
            { text: { zh: "JPG、JPEG、PNG、BMP、GIF、TIFF", en: "JPG, JPEG, PNG, BMP, GIF, TIFF" } },
          ],
          [
            { text: { zh: "臺中市", en: "Taichung" }, url: "https://tvrweb.police.taichung.gov.tw/" },
            { text: { zh: "合計 100MB，最多 5 個檔案", en: "100MB in total, up to 5 files" } },
            { text: { zh: "MP4、MOV、WMV、AVI、3GP", en: "MP4, MOV, WMV, AVI, 3GP" } },
            { text: { zh: "JPEG、PNG、BMP、TIFF", en: "JPEG, PNG, BMP, TIFF" } },
          ],
          [
            { text: { zh: "臺南市", en: "Tainan" }, url: "https://tr.tnpd.gov.tw/" },
            { text: { zh: "合計 60MB，最多 6 個檔案", en: "60MB in total, up to 6 files" } },
            { text: { zh: "MP4、MOV、WMV、AVI、3GP", en: "MP4, MOV, WMV, AVI, 3GP" } },
            { text: { zh: "JPG、JPEG、PNG、BMP", en: "JPG, JPEG, PNG, BMP" } },
          ],
          [
            { text: { zh: "高雄市", en: "Kaohsiung" }, url: "https://policemail.kcg.gov.tw/Statement.aspx" },
            { text: { zh: "合計 60MB，不限檔案數量", en: "60MB in total, any number of files" } },
            { text: { zh: "MP4、MOV、WMV、AVI", en: "MP4, MOV, WMV, AVI" } },
            { text: { zh: "JPG、JPEG、PNG、BMP、GIF", en: "JPG, JPEG, PNG, BMP, GIF" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "臺南市另外規定：檔名請用半形英文和數字，不要有 +、#、% 這類符號。",
          en: "Tainan also asks for file names with only half-width letters and numbers, and no symbols such as +, # or %.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "查證日期：2026 年 12 月 18 日。規定可能會改，上傳前請以各警察局網站為準。",
          en: "Last checked: December 18, 2026. Rules may change, so check the police department's website before uploading.",
        },
      },
      { type: "heading", text: { zh: "需要轉檔時，選 MP4", en: "If you need to convert, choose MP4" } },
      {
        type: "paragraph",
        text: {
          zh: "這 7 個縣市都接受 MP4。使用本站的影片工具時，請留意這些限制：",
          en: "All seven cities accept MP4. If you use our video tool, keep these limits in mind:",
        },
      },
      {
        type: "list",
        ordered: false,
        items: [
          { text: { zh: "單檔最大 200MB。", en: "Up to 200MB per file." } },
          {
            text: {
              zh: "可以上傳 MP4、MOV、WebM、AVI、MKV、WMV；目前不支援 .TS，也不能剪輯長度。",
              en: "It accepts MP4, MOV, WebM, AVI, MKV and WMV. It doesn't support .TS files or trimming yet.",
            },
          },
          {
            text: {
              zh: "檔案會上傳到我們的伺服器處理，最長約 90 分鐘內自動刪除。",
              en: "Files are uploaded to our server for processing and deleted automatically within about 90 minutes.",
            },
          },
        ],
      },
      { type: "link", path: "/video", text: { zh: "前往影片轉檔工具", en: "Open the video converter" } },
    ],
  },
];

export function blogPostPath(post: BlogPost): string {
  return `/blog/${post.slug}`;
}

export function findBlogPost(slug: string): BlogPost | null {
  const found = blogPosts.find((post) => post.slug === slug);
  if (found) {
    return found;
  }
  return null;
}
