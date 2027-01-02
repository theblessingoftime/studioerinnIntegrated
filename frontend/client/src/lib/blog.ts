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
export const PHOTO_TOO_LARGE_GUIDE_PATH = "/blog/photo-too-large-to-upload";
export const HEIC_GUIDE_PATH = "/blog/heic-to-jpg-iphone-photos";

// 文章裡「一鍵帶入設定」的連結：工具頁會讀網址參數（lib/toolLinks.ts）
// ⚠️ scenario 的值要跟 scenarios.ts 的情境 id 一樣，改 id 時這裡要一起改
const COMPRESS_PATH = "/compress";

// 文章引用的官方來源（2026/12/23 查證）
const SOURCE_URL_GMAIL = "https://support.google.com/mail/answer/6584";
const SOURCE_URL_DISCORD = "https://support.discord.com/hc/en-us/articles/25444343291031";
const SOURCE_URL_LINE_OA_IMAGE =
  "https://help2.line.me/official_account_tw/android/categoryId/20006390/pc?lang=zh-Hant&contentId=200001327";
const HEIC_TO_JPG_LINK = `${COMPRESS_PATH}?scenario=heic-to-jpeg`;

// 影片轉 MP3 指南（aws-v6.13.0）。官方來源 2026/12/25 查證
// aws-v6.17.0：匯出給 scenarios.ts，讓影片轉 MP3 的常見問題連到這篇
export const MP4_TO_MP3_GUIDE_PATH = "/blog/mp4-to-mp3";
const VIDEO_TO_MP3_PATH = "/video-to-mp3";
const SOURCE_URL_SPOTIFY_AUDIO_EPISODES = "https://support.spotify.com/creators/article/12584546836507";

// JPG 轉 PDF 指南（aws-v6.15.0）。官方來源 2026/12/27 查證
// ⚠️ scenario 的值要跟 scenarios.ts 的情境 id 一樣
export const JPG_TO_PDF_GUIDE_PATH = "/blog/jpg-to-pdf";
const JPG_TO_PDF_PATH = "/jpg-to-pdf";
const SOURCE_URL_APPLE_HEIF = "https://support.apple.com/116944";

// 交通檢舉影片文章的官方來源（aws-v6.21.1，2026/12/30 查證）：手機上怎麼剪影片、保留原始影片
// ⚠️ scenario 的值要跟 scenarios.ts 的情境 id 一樣
const DASHCAM_SCENARIO_LINK = "/video?scenario=dashcam-traffic-report";
const SOURCE_URL_APPLE_EDIT_VIDEO = "https://support.apple.com/104968";
const SOURCE_URL_GOOGLE_PHOTOS_EDIT_VIDEO = "https://support.google.com/photos/answer/10729480?hl=zh-Hant";

// PDF 合併指南（aws-v6.17.0）。內容只寫工具本身的行為（pages/PdfMerge.tsx、lib/pdfMerge.ts），沒有引用外部規定
// ⚠️ 上限（20 個、200MB）、iPhone 50MB 的說法跟程式綁在一起，改程式時這裡要一起改
export const PDF_MERGE_GUIDE_PATH = "/blog/pdf-merge";
const PDF_MERGE_PATH = "/pdf-merge";

// PDF 轉 JPG 指南（aws-v6.20.0）。內容只寫工具本身的行為（pages/PdfToJpg.tsx、lib/pdfToJpg.ts、lib/pageRange.ts），沒有引用外部規定
// ⚠️ 上限（200MB、200 頁、500MB）、150／300 dpi 的像素、iPhone 50MB 的說法跟程式綁在一起，改程式時這裡要一起改
export const PDF_TO_JPG_GUIDE_PATH = "/blog/pdf-to-jpg";
const PDF_TO_JPG_PATH = "/pdf-to-jpg";

// PDF 壓縮指南（aws-v6.23.0）。內容只寫工具本身的行為（pages/PdfCompress.tsx、lib/pdfCompress.ts、lib/pdfCompressCore.ts），沒有引用外部規定
// ⚠️ 2400／1800／1300 像素、小一成才換、200MB、iOS 16.4、iPhone 50MB 的說法跟程式綁在一起，改程式時這裡要一起改
// aws-v6.24.0：加上壓到指定大小（長邊最少 1000 像素＝pdfCompressCore.ts 的 TARGET_MIN_EDGE、170 KB 提醒＝lib/pdfSplitHint.ts）
const RENT_SUBSIDY_PDF_COMPRESS_LINK = "/pdf-compress?scenario=rent-subsidy-pdf";
const IBON_PDF_COMPRESS_LINK = "/pdf-compress?scenario=ibon-print-pdf";
const FAMIPORT_PDF_COMPRESS_LINK = "/pdf-compress?scenario=famiport-print-pdf";
export const PDF_COMPRESS_GUIDE_PATH = "/blog/pdf-compress";
const PDF_COMPRESS_PATH = "/pdf-compress";

// 超商雲端列印指南（aws-v6.24.0）。官方來源 2027/1/1 查證（ibon 主站 www.ibon.com.tw 當天維護中，規格在 print.ibon.com.tw 查到）
// ⚠️ 15MB、20MB、8／30 個檔案跟 scenarios.ts 的 ibon-print、famiport-print 情境卡綁在一起，官方改了兩邊一起改
// ⚠️ scenario 的值要跟 scenarios.ts 的情境 id 一樣
export const CONVENIENCE_PRINT_GUIDE_PATH = "/blog/ibon-famiport-print";
export const SOURCE_URL_IBON_UPLOAD = "https://print.ibon.com.tw/ibonprinter";
export const SOURCE_URL_IBON_FAQ = "https://print.ibon.com.tw/faq";
export const SOURCE_URL_FAMIPORT_PRINT = "https://print.famiport.com.tw/";
export const SOURCE_URL_FAMIPORT_FAQ = "https://print.famiport.com.tw/q-and-a";
const IBON_SCENARIO_LINK = `${JPG_TO_PDF_PATH}?scenario=ibon-print`;
const FAMIPORT_SCENARIO_LINK = `${JPG_TO_PDF_PATH}?scenario=famiport-print`;

// 租屋補助上傳文件指南（aws-v6.22.0）。官方來源 2027/1/1 查證；SE-LOG-170 決定每 3 個月重新查證一次（下次約 2027/4/1）
// ⚠️ 5MB、格式、必要證明跟 scenarios.ts 的 rent-subsidy-documents 情境卡綁在一起，官方改了兩邊一起改
// ⚠️ 170 KB、30 頁的說法跟 lib/pdfSplitHint.ts 綁在一起
// ⚠️ scenario 的值要跟 scenarios.ts 的情境 id 一樣
export const RENT_SUBSIDY_GUIDE_PATH = "/blog/rent-subsidy-upload";
export const RENT_SUBSIDY_MANUAL_URL =
  "https://pip.moi.gov.tw/Upload/HouSubsidy/File2/20261109115Y_300%E5%84%84%E5%85%83%E4%B8%AD%E5%A4%AE%E6%93%B4%E5%A4%A7%E7%A7%9F%E9%87%91%E8%A3%9C%E8%B2%BC%E5%B0%88%E6%A1%88_%E7%B7%9A%E4%B8%8A%E7%94%B3%E8%AB%8B%E6%95%99%E5%AD%B8%E6%89%8B%E5%86%8A_%E5%A4%A7%E6%A9%A1.pdf";
const RENT_SUBSIDY_SCENARIO_LINK = `${JPG_TO_PDF_PATH}?scenario=rent-subsidy-documents`;
const RENT_SUBSIDY_COMPRESS_LINK = `${COMPRESS_PATH}?target=5MB`;
const SOURCE_URL_RENT_SUBSIDY_HOME = "https://has.nlma.gov.tw/house300e/";
const SOURCE_URL_RENT_SUBSIDY_FAQ = "https://has.nlma.gov.tw/house300e/front/faq";
const SOURCE_URL_RENT_SUBSIDY_INSTRUCTION = "https://has.nlma.gov.tw/house300e/front/instruction";
const SOURCE_URL_LEASE_TEMPLATE = "https://www.ey.gov.tw/File/5E3A0378DE78B213?A=C";
const SOURCE_URL_SOCIAL_HOUSING_NOTICE = "https://www.mnd.gov.tw/File/53942";

// 學習歷程、申請入學備審資料指南（aws-v6.25.0，決策紀錄 SE-LOG-176）。官方來源 2027/1/2 查證
// - 高中 4MB／10MB：教育部全球資訊網即時新聞（發布單位：國教署）。國教署自己網站的同一則會轉到過期頁，不要改用
// - 申請入學 5MB、時程：甄選會「簡章總則」頁 → 116 學年度簡章總則 PDF 第 10～11 頁
// ⚠️ 4MB、10MB、5MB 跟 scenarios.ts 的 learning-portfolio-*、university-application-* 情境卡綁在一起，官方改了兩邊一起改
// ⚠️ 影片長度與解析度的換算來自 backend/services/videoTargetPlan.js（目標 9000 KB、1080p 30fps），改演算法時這裡要一起改
// ⚠️ scenario 的值要跟 scenarios.ts 的情境 id 一樣
export const LEARNING_PORTFOLIO_GUIDE_PATH = "/blog/learning-portfolio-pdf";
export const SOURCE_URL_LEARNING_PORTFOLIO_LIMIT =
  "https://www.edu.tw/News_Content.aspx?n=9E7AC85F1954DDA8&sms=169B8E91BB75571F&s=E0FF27716EE01024";
export const SOURCE_URL_APPLY116_RULES = "https://www.cac.edu.tw/apply116/appform_1.php";
const PORTFOLIO_PDF_COMPRESS_LINK = "/pdf-compress?scenario=learning-portfolio-pdf";
const PORTFOLIO_JPG_TO_PDF_LINK = `${JPG_TO_PDF_PATH}?scenario=learning-portfolio-documents`;
const PORTFOLIO_IMAGE_COMPRESS_LINK = `${COMPRESS_PATH}?target=4MB`;
const PORTFOLIO_VIDEO_LINK = "/video?scenario=learning-portfolio-video";
const APPLICATION_PDF_COMPRESS_LINK = "/pdf-compress?scenario=university-application-pdf";
const APPLICATION_JPG_TO_PDF_LINK = `${JPG_TO_PDF_PATH}?scenario=university-application-documents`;

// 由新到舊排列
export const blogPosts: BlogPost[] = [
  {
    slug: "learning-portfolio-pdf",
    category: "guide",
    date: "2027/01/02",
    // 標題 Robert 2027/1/2 選定 B（Google Trends 過去 12 個月換算 pdf合併＝76：學習歷程 約 41、備審資料 約 8；
    // 學習歷程 1 月最高、4 月下旬第二高）。四技二專先不寫（Robert 決定），決策紀錄 SE-LOG-176
    title: {
      zh: "學習歷程、備審資料 PDF 太大？高中上傳 4MB、申請入學 5MB 的壓縮教學",
      en: "Learning Portfolio or Application PDF Too Large? How to Get Under Taiwan's 4MB and 5MB Upload Limits",
    },
    seoTitle: {
      zh: "學習歷程上傳檔案太大｜文件 4MB、影片 10MB、備審 PDF 5MB｜StudioErinn",
      en: "Learning Portfolio Upload Too Large: 4MB Documents, 10MB Videos, 5MB Application PDFs | StudioErinn",
    },
    summary: {
      zh: "高中上傳學習歷程檔案，文件每件 4MB、影片每件 10MB；116 學年度大學申請入學自己做的備審 PDF，每一大項 5MB。教你用手機或電腦把 PDF、照片、影片壓到規定大小以內。",
      en: "Taiwan's high school learning portfolio accepts documents of up to 4MB and videos of up to 10MB each, and for the 2027 university application, each section of a self-made review PDF is limited to 5MB. Learn how to get PDFs, photos and videos under these limits on your phone or computer.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "學習歷程要上傳兩次：高中每學期把檔案傳到學校的平台，升大學時再把審查資料傳到甄選會。兩邊的檔案大小上限不一樣，常見的卡關是 PDF 或手機照片太大、iPhone 的 HEIC 照片格式不符，還有影片超過 10MB。這篇先整理官方規定，再說明怎麼處理。",
          en: "In Taiwan, learning portfolio files get uploaded twice: to your high school's platform every semester, and then as review materials to the university admissions committee. The two stages have different size limits. Common snags are PDFs or phone photos that are too large, iPhone HEIC photos in a format that isn't accepted, and videos over 10MB. This guide sums up the official rules first, then shows how to handle each case.",
        },
      },
      { type: "heading", text: { zh: "官方怎麼規定", en: "The official rules" } },
      {
        type: "table",
        headers: [
          { zh: "規定", en: "Rule" },
          { zh: "出處", en: "Source" },
        ],
        rows: [
          [
            { text: { zh: "高中的文件（pdf、jpg、png）：每件 4MB", en: "High school documents (pdf, jpg, png): 4MB each" } },
            { text: { zh: "教育部即時新聞（國教署發布）", en: "Ministry of Education news release" }, url: SOURCE_URL_LEARNING_PORTFOLIO_LIMIT },
          ],
          [
            { text: { zh: "高中的影音（mp3、mp4）：每件 10MB", en: "High school audio and video (mp3, mp4): 10MB each" } },
            { text: { zh: "教育部即時新聞（國教署發布）", en: "Ministry of Education news release" }, url: SOURCE_URL_LEARNING_PORTFOLIO_LIMIT },
          ],
          [
            { text: { zh: "申請入學自己做 PDF 上傳：每一大項 5MB", en: "University application, your own PDFs: 5MB per section" } },
            { text: { zh: "簡章總則 PDF 第 11 頁", en: "General rules PDF, page 11" }, url: SOURCE_URL_APPLY116_RULES },
          ],
          [
            { text: { zh: "每個校系選「勾選」或「PDF 上傳」其中一種", en: "Each department: select files or upload PDFs, not both" } },
            { text: { zh: "簡章總則 PDF 第 10 頁", en: "General rules PDF, page 10" }, url: SOURCE_URL_APPLY116_RULES },
          ],
          [
            { text: { zh: "部分校系另外要求郵寄", en: "Some departments also ask for materials by mail" } },
            { text: { zh: "簡章總則 PDF 第 10 頁", en: "General rules PDF, page 10" }, url: SOURCE_URL_APPLY116_RULES },
          ],
          [
            { text: { zh: "測試版：116 年 4 月 9 日至 4 月 14 日", en: "Test system: April 9–14, 2027" } },
            { text: { zh: "簡章總則 PDF 第 11 頁", en: "General rules PDF, page 11" }, url: SOURCE_URL_APPLY116_RULES },
          ],
          [
            { text: { zh: "正式上傳 116 年 4 月 29 日起，確認後不能修改", en: "Uploads open April 29, 2027; no changes after confirming" } },
            { text: { zh: "簡章總則 PDF 第 11 頁", en: "General rules PDF, page 11" }, url: SOURCE_URL_APPLY116_RULES },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "上傳平台、開放時間、每學期可以傳幾件，由各高中自己公告（例如臺北市用酷課雲），請看學校的通知；容量上限是全國統一的規定。",
          en: "Each high school announces its own upload platform, schedule and number of items per semester (Taipei, for example, uses CooC-Cloud), so follow your school's notices. The size limits are the same nationwide.",
        },
      },
      { type: "heading", text: { zh: "高中上傳：文件壓到 4MB", en: "High school uploads: documents under 4MB" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "已經是 PDF、超過 4MB：", en: "A PDF over 4MB: " },
            text: {
              zh: "用 PDF 壓縮套用「學習歷程 4MB」情境。只縮小裡面的圖片，文字不會變成圖片。",
              en: "Use Compress PDF with the learning portfolio 4MB preset. Only the images inside are shrunk; text stays as text.",
            },
          },
          {
            lead: { zh: "一張照片（作品、獎狀）：", en: "A single photo (a project or certificate): " },
            text: {
              zh: "用圖片壓縮填 4MB。iPhone 的 HEIC 不在可以上傳的格式裡，壓縮時會一起轉成 JPG。",
              en: "Use Compress Image with a 4MB target. iPhone HEIC photos aren't an accepted format, and they're converted to JPG as they're compressed.",
            },
          },
          {
            lead: { zh: "好幾張照片（學習單、作品的每一頁）：", en: "Several photos (worksheets, pages of a project): " },
            text: {
              zh: "用 JPG 轉 PDF 照順序合成一個 PDF，套用「學習歷程 4MB」情境。",
              en: "Use JPG to PDF to combine them in order into one PDF with the learning portfolio 4MB preset.",
            },
          },
        ],
      },
      { type: "link", path: PORTFOLIO_PDF_COMPRESS_LINK, text: { zh: "用學習歷程情境打開 PDF 壓縮（4MB）", en: "Open Compress PDF with the learning portfolio preset (4MB)" } },
      { type: "link", path: PORTFOLIO_IMAGE_COMPRESS_LINK, text: { zh: "用 4MB 打開圖片壓縮", en: "Open Compress Image with a 4MB target" } },
      { type: "link", path: PORTFOLIO_JPG_TO_PDF_LINK, text: { zh: "用學習歷程情境打開 JPG 轉 PDF（4MB）", en: "Open JPG to PDF with the learning portfolio preset (4MB)" } },
      {
        type: "paragraph",
        text: {
          zh: "PDF 壓縮、圖片壓縮、JPG 轉 PDF 都在你的手機或電腦上處理，檔案不會傳到我們的伺服器。",
          en: "Compress PDF, Compress Image and JPG to PDF all run on your phone or computer, and your files aren't sent to our server.",
        },
      },
      { type: "heading", text: { zh: "多元表現的影片：壓到 10MB 以內", en: "Achievement videos: under 10MB" } },
      {
        type: "paragraph",
        text: {
          zh: "用影片壓縮套用「學習歷程影片」情境，會轉成 MP4、壓到 9MB。留 1MB 是因為影片的大小沒辦法壓得剛剛好。",
          en: "Use the video tool with the learning portfolio video preset. It converts to MP4 and compresses to 9MB, leaving 1MB to spare because a video's final size can't be hit exactly.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "10MB 是固定的，影片越長，每一秒分到的空間越少，畫面就會縮得越小。用 1080p 的影片換算：",
          en: "The 10MB is fixed, so the longer the video, the less room each second gets and the smaller the picture becomes. Starting from a 1080p video:",
        },
      },
      {
        type: "table",
        headers: [
          { zh: "影片長度", en: "Length" },
          { zh: "壓完大約的解析度", en: "Approximate resolution after compressing" },
        ],
        rows: [
          [{ text: { zh: "約 30 秒", en: "About 30 seconds" } }, { text: { zh: "720p", en: "720p" } }],
          [{ text: { zh: "1～2 分鐘", en: "1–2 minutes" } }, { text: { zh: "480p", en: "480p" } }],
          [{ text: { zh: "3 分鐘", en: "3 minutes" } }, { text: { zh: "360p", en: "360p" } }],
          [{ text: { zh: "5 分鐘", en: "5 minutes" } }, { text: { zh: "240p，已經很難看清楚", en: "240p, which is hard to watch" } }],
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          {
            text: {
              zh: "這個工具不能剪輯長度，影片太長請先用手機剪短：iPhone 用「照片」App、Android 用 Google 相簿，都能另存剪好的片段。原始影片請留著。",
              en: "This tool can't trim videos, so shorten long ones on your phone first: Photos on iPhone or Google Photos on Android can both save the trimmed clip separately. Keep the original.",
            },
          },
          {
            text: {
              zh: "影片會上傳到我們的伺服器處理，最長約 90 分鐘內自動刪除。",
              en: "Videos are uploaded to our server for processing and deleted automatically within about 90 minutes.",
            },
          },
        ],
      },
      { type: "link", path: PORTFOLIO_VIDEO_LINK, text: { zh: "用學習歷程影片情境打開影片壓縮", en: "Open the video tool with the learning portfolio video preset" } },
      { type: "heading", text: { zh: "大學申請入學：備審 PDF 每一大項 5MB", en: "University application: 5MB per section of your review PDF" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "「勾選」不用壓縮：", en: "Selecting existing files needs no compressing: " },
            text: {
              zh: "勾選是直接用高中已經上傳的學習歷程檔案；只有自己做 PDF 上傳時，才有每一大項 5MB 的限制。",
              en: "Selecting uses the portfolio files your high school already uploaded. The 5MB-per-section limit only applies when you upload PDFs you made yourself.",
            },
          },
          {
            lead: { zh: "Canva、Word 匯出的 PDF 太大：", en: "PDFs exported from Canva or Word are too large: " },
            text: {
              zh: "通常是放了很多照片。用 PDF 壓縮套用「申請入學 5MB」情境，會用高畫質當上限，壓不到時才自動往下調。",
              en: "Usually because of the photos in them. Use Compress PDF with the university application 5MB preset. It starts from High quality and only goes lower when it has to.",
            },
          },
          {
            lead: { zh: "獎狀、證書、作品照片要合成一個大項：", en: "Certificates and project photos for one section: " },
            text: {
              zh: "用 JPG 轉 PDF 套用「申請入學 5MB」情境，照順序合成一個 PDF。",
              en: "Use JPG to PDF with the university application 5MB preset to combine them in order into one PDF.",
            },
          },
          {
            lead: { zh: "要交哪些項目：", en: "Which sections to submit: " },
            text: {
              zh: "看各校系的分則。測試版期間可以先試傳一次，熟悉上傳流程。",
              en: "Check each department's requirements. Try an upload during the test period to get used to the process.",
            },
          },
        ],
      },
      { type: "link", path: APPLICATION_PDF_COMPRESS_LINK, text: { zh: "用申請入學情境打開 PDF 壓縮（5MB）", en: "Open Compress PDF with the university application preset (5MB)" } },
      { type: "link", path: APPLICATION_JPG_TO_PDF_LINK, text: { zh: "用申請入學情境打開 JPG 轉 PDF（5MB）", en: "Open JPG to PDF with the university application preset (5MB)" } },
      { type: "link", path: PDF_COMPRESS_GUIDE_PATH, text: { zh: "PDF 壓縮怎麼選程度、為什麼壓不小", en: "Compress PDF guide: levels and why some PDFs won't shrink" } },
      { type: "heading", text: { zh: "上傳前檢查", en: "Before you upload" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            text: {
              zh: "格式、大小符合：高中的文件 4MB、影片 10MB；申請入學每一大項 5MB。",
              en: "Format and size fit: 4MB for high school documents, 10MB for videos, and 5MB per section for the university application.",
            },
          },
          { text: { zh: "打開壓好的檔案，確認每一頁都在、字看得清楚。", en: "Open the compressed file and check that every page is there and the text is readable." } },
          { text: { zh: "申請入學按下確認後就不能改，確認前再看一次。", en: "University application uploads can't be changed after you confirm, so check once more before confirming." } },
          { text: { zh: "特殊選才、四技二專等其他管道的規定不一樣，請看各自的簡章。", en: "Other admission routes, such as special talent admission and vocational college admission, have different rules. Check their own guides." } },
          {
            text: {
              zh: "檔案在我們的 PDF 和圖片工具裡不會上傳，但最後還是要上傳到學校或甄選會的系統。審查結果由學校決定，這些工具沒辦法保證。",
              en: "Our PDF and image tools don't upload your files, but you'll still upload them to your school's or the admissions committee's system. Review results are up to the schools, and these tools can't guarantee them.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "資料來源", en: "Sources" } },
      {
        type: "table",
        headers: [
          { zh: "來源", en: "Source" },
          { zh: "這篇用到的內容", en: "What we used" },
        ],
        rows: [
          [
            {
              text: {
                zh: "教育部：學習歷程檔案容量上限調增（國教署發布）",
                en: "Ministry of Education: learning portfolio size limits (Chinese)",
              },
              url: SOURCE_URL_LEARNING_PORTFOLIO_LIMIT,
            },
            { text: { zh: "文件 4MB、影音 10MB、可以上傳的格式", en: "4MB for documents, 10MB for audio and video, accepted formats" } },
          ],
          [
            {
              text: {
                zh: "甄選會：116 學年度申請入學簡章總則",
                en: "College Admission Committee: 2027 general rules (Chinese)",
              },
              url: SOURCE_URL_APPLY116_RULES,
            },
            { text: { zh: "PDF 第 10～11 頁：繳交方式、每一大項 5MB、測試版與上傳時間", en: "PDF pages 10–11: submission methods, 5MB per section, test and upload dates" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "查證日期：2027 年 1 月 2 日。規定可能會改，上傳前請以學校的通知和甄選會的簡章為準。影片長度與解析度的對照是依我們工具的計算方式換算，實際結果會因為影片內容而不同。",
          en: "Last checked: January 2, 2027. Rules may change, so follow your school's notices and the admissions committee's guide before uploading. The length-to-resolution figures are worked out from how our tool calculates its settings; real results vary with the video.",
        },
      },
    ],
  },
  {
    slug: "ibon-famiport-print",
    category: "guide",
    date: "2027/01/01",
    // 標題 Robert 2027/1/1 選 A（Google Trends 台灣、過去 12 個月，pdf合併＝76：ibon列印 約 89、7-11列印 約 46、
    // 全家列印 約 41、超商列印 約 5、ibon列印pdf 約 1、ibon檔案太大 0）。決策紀錄 SE-LOG-173、SE-LOG-174
    title: {
      zh: "ibon、全家雲端列印怎麼上傳？手機檔案準備教學",
      en: "How to Upload Files for ibon and FamilyMart Cloud Printing: Preparing Files on Your Phone",
    },
    seoTitle: {
      zh: "ibon 列印、全家列印教學｜雲端上傳檔案大小、格式、照片合成 PDF｜StudioErinn",
      en: "ibon and FamiPort Printing Guide: Upload Size Limits, Formats, and Combining Photos into a PDF | StudioErinn",
    },
    summary: {
      zh: "到 7-11 ibon 或全家 FamiPort 列印前，先把手機裡的檔案準備好：整理兩家官方的檔案數量、大小、格式限制，iPhone 的 HEIC 照片、好幾張照片、好幾個 PDF 和檔案太大時怎麼處理。",
      en: "Before printing at a 7-Eleven ibon or FamilyMart FamiPort kiosk in Taiwan, get the files on your phone ready: the official limits on number of files, size and formats, and what to do with iPhone HEIC photos, several photos, several PDFs, or files that are too large.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "家裡沒有印表機時，很多人會用超商的雲端列印：先用手機或電腦上傳檔案、拿到取件碼或 QR Code，再到門市的機台列印、到櫃檯付款。上傳時常遇到的問題是格式不支援、檔案太多或太大。這篇整理 7-11 ibon 和全家 FamiPort 官方的限制，以及上傳前怎麼把檔案準備好。",
          en: "Without a printer at home, many people in Taiwan use convenience store cloud printing: upload a file from a phone or computer, get a pickup code or QR code, then print at the store's kiosk and pay at the counter. The usual problems are unsupported formats and too many or too large files. This guide sums up the official limits for 7-Eleven ibon and FamilyMart FamiPort, and how to prepare your files before uploading.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "StudioErinn 跟 7-11、全家沒有合作關係。我們的工具只幫你在手機或電腦上把檔案整理好；列印時，檔案還是要上傳到 ibon 或 FamiPort 的系統。",
          en: "StudioErinn isn't affiliated with 7-Eleven or FamilyMart. Our tools only help you prepare files on your phone or computer; to print, you still upload them to the ibon or FamiPort system.",
        },
      },
      { type: "heading", text: { zh: "兩家的官方上傳限制", en: "Official upload limits" } },
      {
        type: "table",
        headers: [
          { zh: "項目", en: "Item" },
          { zh: "7-11 ibon 雲端列印網", en: "7-Eleven ibon cloud printing" },
          { zh: "全家 FamiPort 雲端列印", en: "FamilyMart FamiPort cloud printing" },
        ],
        rows: [
          [
            { text: { zh: "檔案數量與大小", en: "Files and size" } },
            { text: { zh: "單筆最多 8 個檔案，總大小 15MB 以內", en: "Up to 8 files per upload, 15MB in total" }, url: SOURCE_URL_IBON_UPLOAD },
            { text: { zh: "最多 30 個檔案，總大小不得超過 20MB", en: "Up to 30 files, 20MB in total" }, url: SOURCE_URL_FAMIPORT_FAQ },
          ],
          [
            { text: { zh: "圖檔格式", en: "Image formats" } },
            { text: { zh: "jpg、jpeg、bmp、gif、png；HEIC、WebP 不支援", en: "jpg, jpeg, bmp, gif, png; HEIC and WebP aren't supported" }, url: SOURCE_URL_IBON_FAQ },
            { text: { zh: "jpg、jpeg、bmp、gif、png、tif", en: "jpg, jpeg, bmp, gif, png, tif" }, url: SOURCE_URL_FAMIPORT_FAQ },
          ],
          [
            { text: { zh: "文件格式", en: "Document formats" } },
            { text: { zh: "Microsoft Office 系列、txt、ini、pdf", en: "Microsoft Office files, txt, ini, pdf" }, url: SOURCE_URL_IBON_UPLOAD },
            { text: { zh: "doc、docx、ppt、pptx、xls、xlsx、txt、ini、csv、pdf", en: "doc, docx, ppt, pptx, xls, xlsx, txt, ini, csv, pdf" }, url: SOURCE_URL_FAMIPORT_FAQ },
          ],
          [
            { text: { zh: "檔案保留多久", en: "How long files are kept" } },
            { text: { zh: "3 天（72 小時）", en: "3 days (72 hours)" }, url: SOURCE_URL_IBON_FAQ },
            { text: { zh: "產生列印碼後 5 天", en: "5 days after the print code is created" }, url: SOURCE_URL_FAMIPORT_FAQ },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "ibon 用 Email 上傳時，附件總容量限制是 10MB；官方也建議單一文件控制在 20 頁以內，機台下載和預覽才會順暢。兩家都建議 Word、PowerPoint 這類文件先存成 PDF 再上傳，避免跑版。列印價錢會調整，請以機台顯示和官網為準。",
          en: "For ibon uploads by email, attachments are limited to 10MB in total, and ibon recommends keeping a single document within 20 pages so the kiosk can download and preview it smoothly. Both services suggest saving Word and PowerPoint files as PDF before uploading to keep the layout intact. Prices change, so check the kiosk and the official sites.",
        },
      },
      { type: "heading", text: { zh: "常見卡關和處理方法", en: "Common problems and fixes" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "iPhone 照片是 HEIC：", en: "iPhone photos are HEIC: " },
            text: {
              zh: "ibon 官方寫明不支援 HEIC，全家的支援格式也沒有 HEIC。用下面的 HEIC 轉 JPG 轉一下就能上傳；要合成 PDF 的話，JPG 轉 PDF 可以直接選 HEIC 照片，不用先轉。",
              en: "ibon says HEIC isn't supported, and FamiPort doesn't list it either. Convert with HEIC to JPG below; if you're making a PDF, JPG to PDF accepts HEIC photos directly.",
            },
          },
          {
            lead: { zh: "好幾張照片或拍照的文件：", en: "Several photos or photographed pages: " },
            text: {
              zh: "用 JPG 轉 PDF 照順序合成一份 A4 PDF，在機台上一次印完，也不會超過 ibon 的 8 個檔案。下面兩個按鈕會分別套用 ibon（15MB）和 FamiPort（20MB）的情境。",
              en: "Combine them in order into one A4 PDF with JPG to PDF, so you print everything at once and stay within ibon's 8-file limit. The two buttons below apply the ibon (15MB) and FamiPort (20MB) presets.",
            },
          },
          {
            lead: { zh: "好幾個 PDF：", en: "Several PDFs: " },
            text: {
              zh: "用 PDF 合併照順序合成一個，合併後確認大小沒有超過限制。",
              en: "Combine them in order with Merge PDF, then check the size is still within the limit.",
            },
          },
          {
            lead: { zh: "檔案太大：", en: "Files too large: " },
            text: {
              zh: "PDF 用 PDF 壓縮，可以直接套用 ibon（15MB）或 FamiPort（20MB）的情境，壓到限制以內；照片用圖片壓縮，或放進 JPG 轉 PDF 填目標檔案大小。",
              en: "For a PDF, use Compress PDF with the ibon (15MB) or FamiPort (20MB) preset to get it within the limit; for photos, use Compress Image or JPG to PDF with a target file size.",
            },
          },
          {
            lead: { zh: "Word、PowerPoint 跑版：", en: "Word or PowerPoint layout problems: " },
            text: {
              zh: "照官方建議，先在 Word、PowerPoint 或手機的 Office App 另存成 PDF 再上傳。本站沒有 Office 轉 PDF 的工具。",
              en: "As both services suggest, save the file as PDF in Word, PowerPoint or the Office app first. StudioErinn doesn't convert Office files to PDF.",
            },
          },
          {
            lead: { zh: "文件超過 20 頁：", en: "Documents over 20 pages: " },
            text: {
              zh: "ibon 建議單一文件 20 頁以內，頁數多的文件可以分成幾個檔案上傳。本站目前還沒有 PDF 分割工具。",
              en: "ibon recommends 20 pages or fewer per document, so split longer ones into several files. StudioErinn doesn't have a PDF split tool yet.",
            },
          },
        ],
      },
      { type: "link", path: IBON_SCENARIO_LINK, text: { zh: "用 ibon 情境打開 JPG 轉 PDF（15MB）", en: "Open JPG to PDF with the ibon preset (15MB)" } },
      { type: "link", path: FAMIPORT_SCENARIO_LINK, text: { zh: "用 FamiPort 情境打開 JPG 轉 PDF（20MB）", en: "Open JPG to PDF with the FamiPort preset (20MB)" } },
      { type: "link", path: HEIC_TO_JPG_LINK, text: { zh: "一鍵把 HEIC 轉成 JPG", en: "Convert HEIC to JPG" } },
      { type: "link", path: PDF_MERGE_PATH, text: { zh: "打開 PDF 合併", en: "Open Merge PDF" } },
      { type: "link", path: IBON_PDF_COMPRESS_LINK, text: { zh: "PDF 太大：用 ibon 情境打開 PDF 壓縮（15MB）", en: "PDF too large: open Compress PDF with the ibon preset (15MB)" } },
      { type: "link", path: FAMIPORT_PDF_COMPRESS_LINK, text: { zh: "PDF 太大：用 FamiPort 情境打開 PDF 壓縮（20MB）", en: "PDF too large: open Compress PDF with the FamiPort preset (20MB)" } },
      { type: "heading", text: { zh: "上傳前檢查、保護隱私", en: "Before uploading, and privacy" } },
      {
        type: "list",
        ordered: false,
        items: [
          { text: { zh: "打開整理好的檔案，確認每一頁都在、順序正確、字看得清楚。", en: "Open the prepared file and check every page is there, in order and readable." } },
          {
            text: {
              zh: "JPG 轉 PDF、PDF 合併、PDF 壓縮都在你的手機或電腦上處理，不會傳到我們的伺服器；但要列印，還是得上傳到 ibon 或 FamiPort。",
              en: "JPG to PDF, Merge PDF and Compress PDF run on your phone or computer and don't send files to our server, but to print you still upload them to ibon or FamiPort.",
            },
          },
          {
            text: {
              zh: "取件碼和 QR Code 就是下載憑證，拿到的人都能印出你的檔案。有個人資料的文件不要把取件碼貼到公開的地方；ibon 上傳時也可以勾選「不開放 ibon 下載權限」。",
              en: "The pickup code and QR code work as download keys: anyone who has them can print your file. Don't post codes for documents with personal information anywhere public; ibon also lets you turn off download permission when uploading.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "資料來源", en: "Sources" } },
      {
        type: "table",
        headers: [
          { zh: "來源", en: "Source" },
          { zh: "這篇用到的內容", en: "What we used" },
        ],
        rows: [
          [
            { text: { zh: "ibon 雲端列印網：檔案上傳", en: "ibon cloud printing: file upload (Chinese)" }, url: SOURCE_URL_IBON_UPLOAD },
            { text: { zh: "8 個檔案、15MB、支援格式、建議轉 PDF", en: "8 files, 15MB, formats, saving as PDF" } },
          ],
          [
            { text: { zh: "ibon 雲端列印網：常見問題", en: "ibon cloud printing: FAQ (Chinese)" }, url: SOURCE_URL_IBON_FAQ },
            { text: { zh: "不支援 HEIC、WebP；Email 10MB；建議 20 頁以內；保留 72 小時；取件碼與下載權限", en: "No HEIC or WebP; 10MB by email; 20 pages recommended; kept 72 hours; pickup codes and download permission" } },
          ],
          [
            { text: { zh: "FamiPort 雲端列印", en: "FamiPort cloud printing (Chinese)" }, url: SOURCE_URL_FAMIPORT_PRINT },
            { text: { zh: "可使用容量 20MB、支援格式", en: "20MB capacity, formats" } },
          ],
          [
            { text: { zh: "FamiPort 雲端列印：列印 Q&A", en: "FamiPort cloud printing: Q&A (Chinese)" }, url: SOURCE_URL_FAMIPORT_FAQ },
            { text: { zh: "保留 5 天、最多 30 個檔案、支援格式、建議轉 PDF", en: "Kept 5 days, up to 30 files, formats, saving as PDF" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "查證日期：2027 年 1 月 1 日。規定可能會改，上傳前請以 ibon 和 FamiPort 官網的說明為準。",
          en: "Last checked: January 1, 2027. Rules may change, so check the ibon and FamiPort sites before uploading.",
        },
      },
    ],
  },
  {
    slug: "pdf-compress",
    category: "guide",
    date: "2027/01/01",
    // 標題 Robert 2027/1/1 選 A（Google Trends 台灣、過去 12 個月，pdf合併＝77：pdf壓縮 38、pdf縮小 4、
    // pdf太大 1、pdf壓縮 免費 1、pdf檔案太大 0、pdf壓縮 線上 0、pdf壓縮 手機 0）。
    // 跟工具頁 /pdf-compress 分工：工具頁接「直接要壓縮」，這篇接「怎麼做、壓不小怎麼辦」；升學上傳留給另一篇（Robert 12/30 同意）
    title: {
      zh: "PDF 壓縮怎麼做？縮小 PDF 檔案大小、文字還能選取的免上傳教學",
      en: "How to Compress a PDF: Reduce the File Size and Keep Text Selectable, Without Uploading",
    },
    seoTitle: {
      zh: "PDF 壓縮教學｜縮小 PDF 檔案大小、選壓縮程度、壓不小的原因｜StudioErinn",
      en: "Compress PDF Guide: Reduce File Size, Choose a Level, and Why Some PDFs Won't Shrink | StudioErinn",
    },
    summary: {
      zh: "PDF 太大傳不上去、寄不出去？只重新壓縮裡面的照片和掃描頁，文字還能選取，在你的手機或電腦上處理、不用上傳。說明三種壓縮程度怎麼選、怎麼壓到網站規定的大小，以及為什麼有些 PDF 壓不小。",
      en: "PDF too large to upload or email? Recompress only the photos and scanned pages inside, keep text selectable, and do it on your phone or computer with no upload. Covers choosing a compression level, reaching the size a site requires, and why some PDFs won't shrink.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "申請表、掃描的證件、拍照存成的 PDF，常常一份就好幾 MB，上傳網站時超過限制，Email 也寄不出去。PDF 的大小多半來自裡面的照片和掃描頁；文字和表格本身很小。所以要讓 PDF 變小，重點是把這些圖片壓小。",
          en: "Application forms, scanned IDs and PDFs made from photos are often several megabytes, too large for upload forms or email. Most of a PDF's size comes from the photos and scanned pages inside it; text and tables take up very little. So the way to make a PDF smaller is to shrink those images.",
        },
      },
      { type: "heading", text: { zh: "三個步驟壓縮 PDF", en: "Compress a PDF in three steps" } },
      {
        type: "list",
        ordered: true,
        items: [
          {
            text: {
              zh: "點下面的連結打開 PDF 壓縮，選擇一個 PDF。網頁會先檢查頁數和裡面有幾張可以壓縮的圖片。",
              en: "Use the link below to open Compress PDF and choose a PDF. The page first checks how many pages and compressible images it has.",
            },
          },
          {
            text: {
              zh: "選壓縮程度（不確定就用「標準」）。網站有規定大小時，在「目標檔案大小」填進去，例如 5 MB。按「壓縮 PDF」。",
              en: "Choose a compression level (Standard if you're not sure). If the site has a size limit, enter it in Target File Size, such as 5 MB. Then tap Compress PDF.",
            },
          },
          {
            text: {
              zh: "看壓縮前後的大小，按「下載 PDF」。下載後打開檢查一下，小字還看得清楚再使用。",
              en: "Check the size before and after, then tap Download PDF. Open the file to make sure small text is still readable before you use it.",
            },
          },
        ],
      },
      { type: "link", path: PDF_COMPRESS_PATH, text: { zh: "打開 PDF 壓縮", en: "Open Compress PDF" } },
      { type: "heading", text: { zh: "三種壓縮程度怎麼選", en: "Choosing a compression level" } },
      {
        type: "table",
        headers: [
          { zh: "壓縮程度", en: "Level" },
          { zh: "圖片長邊最多", en: "Longest image side" },
          { zh: "適合", en: "Best for" },
        ],
        rows: [
          [
            { text: { zh: "高畫質", en: "High quality" } },
            { text: { zh: "2400 像素", en: "2400 pixels" } },
            { text: { zh: "要列印，檔案小得比較少", en: "Printing; saves less space" } },
          ],
          [
            { text: { zh: "標準（建議）", en: "Standard (recommended)" } },
            { text: { zh: "1800 像素", en: "1800 pixels" } },
            { text: { zh: "在手機、電腦上看或上傳都清楚", en: "Viewing on phones and computers, and uploading" } },
          ],
          [
            { text: { zh: "最小", en: "Smallest" } },
            { text: { zh: "1300 像素", en: "1300 pixels" } },
            { text: { zh: "檔案最小；掃描的小字可能比較模糊", en: "The smallest file; small scanned text may look softer" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "比較小的圖片本來就在上限以內，不會被放大，只會重新存成 JPG；新的圖片要比原本小一成以上才會換掉，不然保留原本的圖片。",
          en: "Images already within the limit aren't enlarged; they're only saved again as JPG. A new image replaces the original only if it's at least 10% smaller; otherwise the original is kept.",
        },
      },
      { type: "heading", text: { zh: "壓縮會改變什麼", en: "What compressing changes" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "不變：", en: "Unchanged: " },
            text: {
              zh: "文字、線條、字型都不動，壓縮後還能選取、搜尋文字；表單、書籤、連結也會保留。",
              en: "Text, lines and fonts stay as they are, so you can still select and search text. Forms, bookmarks and links are kept too.",
            },
          },
          {
            lead: { zh: "會變：", en: "Changed: " },
            text: {
              zh: "照片和掃描頁縮小尺寸、重新存成 JPG，畫質會稍微下降。黑白掃描的頁面會存成彩色 JPG，看起來一樣。",
              en: "Photos and scanned pages are resized and saved again as JPG, losing a little quality. Black-and-white scans become color JPGs but look the same.",
            },
          },
          {
            lead: { zh: "為什麼不整頁轉成圖片：", en: "Why not turn every page into an image: " },
            text: {
              zh: "那樣文字就不能選取了，而且純文字的 PDF 反而會變大很多，所以我們只壓縮裡面的圖片。",
              en: "Text would no longer be selectable, and text-only PDFs would actually get much larger, so we only compress the images inside.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "為什麼有些 PDF 壓不小", en: "Why some PDFs won't shrink" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            text: {
              zh: "內容主要是文字、表格、線條的 PDF 本來就很小，幾乎壓不小。這種檔案選好後，網頁會直接告訴你沒有找到可以壓縮的圖片。",
              en: "PDFs that are mostly text, tables or lines are already small and barely shrink. When you choose one, the page tells you it found no images to compress.",
            },
          },
          {
            text: {
              zh: "圖片已經壓縮過、解析度不高的，也很難再變小。",
              en: "Images that are already compressed or low resolution won't shrink much either.",
            },
          },
          {
            text: {
              zh: "少數特殊格式的圖片（例如 JPEG 2000、JBIG2、印刷用的 CMYK 色彩）會照原樣保留。",
              en: "A few special image formats (such as JPEG 2000, JBIG2 and CMYK print colors) are kept as they are.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "壓縮後沒有變小時，網頁不會給你下載，會建議直接使用原本的檔案。",
          en: "If the PDF doesn't get smaller, the page won't offer a download and suggests using the original file.",
        },
      },
      { type: "heading", text: { zh: "壓到網站規定的大小", en: "Reaching a required size" } },
      {
        type: "paragraph",
        text: {
          zh: "上傳的網站寫「5MB 以下」這類規定時，在「目標檔案大小」填 5 MB。這時上面選的壓縮程度就是畫質上限：",
          en: "If the upload site says something like \"under 5MB\", enter 5 MB in Target File Size. The compression level you chose then becomes the quality limit:",
        },
      },
      {
        type: "list",
        ordered: false,
        items: [
          {
            text: {
              zh: "用那個程度壓完就在目標以內，畫質就停在那個程度，不會壓得更小。",
              en: "If the PDF is within the target at that level, it stays at that quality and isn't squeezed further.",
            },
          },
          {
            text: {
              zh: "還超過目標，會先降低圖片畫質、再縮小圖片，最多重做三輪。",
              en: "If it's still over, image quality is lowered first and then images are made smaller, for up to three rounds.",
            },
          },
          {
            text: {
              zh: "為了讓字還看得清楚，圖片最小只縮到長邊 1000 像素（整頁約等於 A4 85 dpi）。到這個底線還壓不到，或文字、字型本身就超過目標時，網頁會告訴你壓不到，不會給你一個太糊的檔案。",
              en: "To keep text readable, images are never made smaller than 1000 pixels on the long side (about 85 dpi for a full A4 page). If that still isn't enough, or the text and fonts alone exceed the target, the page tells you it can't be reached instead of giving you a blurry file.",
            },
          },
          {
            text: {
              zh: "目標會分給每一頁：每頁分到不到 170 KB 時，掃描或拍照的小字可能會糊，網頁會提醒你分成幾份。",
              en: "The target is shared across the pages. When each page gets less than 170 KB, small text in scans or photos may blur, and the page suggests splitting into several parts.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "壓不到目標時，可以這樣做：",
          en: "If the target can't be reached, try these:",
        },
      },
      {
        type: "list",
        ordered: true,
        items: [
          {
            text: {
              zh: "如果上傳的地方可以選多個檔案，把文件分成幾個 PDF 分別上傳。",
              en: "If the upload form accepts several files, split the document into a few PDFs and upload them separately.",
            },
          },
          {
            text: {
              zh: "如果是掃描或拍照的文件，手邊也有紙本，可以用手機把每一頁重新拍，再用 JPG 轉 PDF 填「目標檔案大小」。拍的時候讓文件填滿畫面，同樣大小下字會比較清楚。",
              en: "If it's a scanned or photographed document and you have the paper copy, photograph each page again and use JPG to PDF with a target file size. Fill the frame with the page so text stays clearer at the same size.",
            },
          },
        ],
      },
      { type: "link", path: JPG_TO_PDF_GUIDE_PATH, text: { zh: "JPG 轉 PDF 怎麼壓到指定大小", en: "How JPG to PDF reaches a target size" } },
      { type: "heading", text: { zh: "哪些 PDF 不能壓縮", en: "PDFs that can't be compressed" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "要密碼才能打開：", en: "Needs a password to open: " },
            text: {
              zh: "目前不支援，請先用原本開啟它的軟體移除密碼。",
              en: "Not supported yet. Remove the password in the app you normally use first.",
            },
          },
          {
            lead: { zh: "不允許修改：", en: "Changes not allowed: " },
            text: {
              zh: "製作的人設定了不允許修改內容，我們會照這個設定不壓縮。只限制其他功能（例如不能列印）的，壓縮後會保留原本的限制。",
              en: "If the author doesn't allow changes, we respect that and don't compress it. If only other things are restricted (such as printing), the compressed file keeps the same restrictions.",
            },
          },
          {
            lead: { zh: "有數位簽章：", en: "Digitally signed: " },
            text: {
              zh: "可以壓縮，但壓縮會改動檔案，簽章會失效，網頁會先請你確認。要送出有簽章的正式文件，請用原本的檔案。",
              en: "It can be compressed, but compressing changes the file, so the signature will no longer be valid. The page asks you to confirm first. To submit a signed document, use the original.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "會上傳嗎？一次可以多大？", en: "Is it uploaded? How large can it be?" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            text: {
              zh: "不會上傳。檢查檔案、壓縮 PDF，都在你的手機或電腦上完成，原檔和壓縮後的檔案都不會傳到我們的伺服器。",
              en: "Nothing is uploaded. Checking and compressing both happen on your phone or computer, and neither the original nor the compressed file is sent to our server.",
            },
          },
          {
            text: {
              zh: "一次壓縮 1 個 PDF，最大 200MB。整個檔案都要先放進手機或電腦的記憶體，太大時可能處理不完。",
              en: "One PDF at a time, up to 200MB. The whole file has to fit in your device's memory, so very large files may not finish.",
            },
          },
          {
            text: {
              zh: "需要比較新的瀏覽器，iPhone 要 iOS 16.4 以上。",
              en: "It needs a recent browser; on iPhone, iOS 16.4 or later.",
            },
          },
          {
            text: {
              zh: "iPhone、iPad 按「下載 PDF」會打開分享選單，選「儲存到檔案」；超過 50MB 時會問你「要下載…嗎？」，下載後到「檔案」App 的「下載項目」找。",
              en: "On iPhone and iPad, Download PDF opens the share menu; choose Save to Files. Over 50MB, you'll be asked whether to download it; then find it in Downloads in the Files app.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "要上傳租屋補助的文件？官方規定每份文件不得超過 5MB，做法整理在另一篇。",
          en: "Uploading documents for Taiwan's rent subsidy? The official limit is 5MB per document; see our separate guide.",
        },
      },
      { type: "link", path: RENT_SUBSIDY_GUIDE_PATH, text: { zh: "租屋補助上傳文件教學", en: "Rent subsidy upload guide" } },
    ],
  },
  {
    slug: "rent-subsidy-upload",
    category: "guide",
    date: "2027/01/01",
    // 標題 Robert 2027/1/1 選定（Google Trends：租屋補助 約 162、租補 約 62、租金補貼 約 35，pdf合併＝76；
    // 組合字「租屋補助 上傳」最高）。標題不放年度，年度寫在摘要與內文，決策紀錄 SE-LOG-171
    title: {
      zh: "租屋補助上傳失敗？租約、存摺照片太大或太多頁的處理方法",
      en: "Rent Subsidy Upload Failed? What to Do When Your Lease or Passbook Photos Are Too Large or Too Many",
    },
    seoTitle: {
      zh: "租屋補助上傳文件教學｜租約、存摺壓到 5MB、多頁合成一個 PDF｜StudioErinn",
      en: "Taiwan Rent Subsidy Upload Guide: Lease and Passbook Under 5MB, Many Pages in One PDF | StudioErinn",
    },
    summary: {
      zh: "116 年度租屋補助（300 億元中央擴大租金補貼）線上申請要上傳存摺和租約，每份文件不得超過 5MB。教你用手機把租約每一頁的照片合成一個 PDF、壓到 5MB，頁數太多時怎麼拆，照片在你的裝置上處理。",
      en: "Online applications for Taiwan's 2027 rent subsidy (the NT$30 billion Central Government Expanded Rent Subsidy) ask for your passbook and lease, up to 5MB per document. Learn how to combine photos of every lease page into one PDF under 5MB on your phone, and what to do when there are too many pages. Photos are processed on your device.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "116 年度的租屋補助（300 億元中央擴大租金補貼）從 2027 年 1 月 1 日開始受理。線上申請時要上傳存摺和租約，常見的卡關有兩個：手機拍的照片太大傳不上去，還有租約一頁一張照片、不知道怎麼一次上傳。這篇整理官方的規定，再說明怎麼用手機處理。",
          en: "Applications for Taiwan's 2027 (ROC year 116) rent subsidy, the NT$30 billion Central Government Expanded Rent Subsidy, opened on January 1, 2027. The online form asks you to upload your passbook and lease, and people usually get stuck in two places: phone photos that are too large to upload, and a lease photographed one page at a time with no obvious way to upload it all at once. This guide sums up the official rules and then shows how to handle both on your phone.",
        },
      },
      { type: "heading", text: { zh: "官方怎麼規定", en: "The official rules" } },
      {
        type: "table",
        headers: [
          { zh: "規定", en: "Rule" },
          { zh: "出處", en: "Source" },
        ],
        rows: [
          [
            { text: { zh: "檔案格式限 PNG、JPG、PDF，每份文件檔案大小不得超過 5MB", en: "PNG, JPG or PDF only; each document may not exceed 5MB" } },
            { text: { zh: "線上申請教學手冊，第 15 頁「步驟 3、上傳文件」", en: "Online application guide, page 15, \"Step 3: Upload documents\"" }, url: RENT_SUBSIDY_MANUAL_URL },
          ],
          [
            { text: { zh: "必要證明：本人存摺（或補貼撥入指定人之存摺）、當年度租賃契約", en: "Required: your passbook (or the passbook of the person receiving the subsidy) and this year's lease" } },
            { text: { zh: "線上申請教學手冊，第 15 頁", en: "Online application guide, page 15" }, url: RENT_SUBSIDY_MANUAL_URL },
          ],
          [
            { text: { zh: "身分資格證明：只有勾選「孕有胎兒」或「災民」才要上傳", en: "Proof of status: only if you ticked \"pregnant\" or \"disaster victim\"" } },
            { text: { zh: "線上申請教學手冊，第 15 頁", en: "Online application guide, page 15" }, url: RENT_SUBSIDY_MANUAL_URL },
          ],
          [
            { text: { zh: "上傳區可以「點擊複選檔案按鈕選擇文件」，一次選多個檔案", en: "The upload area lets you pick several files at once" } },
            { text: { zh: "線上申請教學手冊，第 15 頁", en: "Online application guide, page 15" }, url: RENT_SUBSIDY_MANUAL_URL },
          ],
          [
            { text: { zh: "請勿以更改附檔名方式上傳，避免審核階段無法開啟", en: "Don't just rename the file extension; reviewers may not be able to open the file" } },
            { text: { zh: "租金補貼網站：申請教學", en: "Rent subsidy website: How to apply" }, url: SOURCE_URL_RENT_SUBSIDY_INSTRUCTION },
          ],
          [
            { text: { zh: "受理期間：116 年 1 月 1 日上午 9 時至 116 年 12 月 31 日下午 5 時", en: "Application period: 9 a.m. January 1 to 5 p.m. December 31, 2027" } },
            { text: { zh: "租金補貼網站首頁", en: "Rent subsidy website home page" }, url: SOURCE_URL_RENT_SUBSIDY_HOME },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "申請資格、補貼金額每年可能會變，這篇不整理，請直接看租金補貼網站。",
          en: "Eligibility and amounts can change every year, so this guide doesn't cover them. Check the rent subsidy website instead.",
        },
      },
      { type: "heading", text: { zh: "兩種卡關：太大、太多頁", en: "Two snags: too large, too many pages" } },
      {
        type: "paragraph",
        text: {
          zh: "租金補貼網站的常見問題也有這兩題：「附件檔案太大，上傳失敗？」和「文件太多頁面（如：租賃契約）如何一次上傳？」。官方的教學建議在電腦安裝 XnConvert（壓縮圖片）和 PDFCreator（合併成一個 PDF）。如果你手邊只有手機，或不想另外裝軟體，可以用下面的方法在瀏覽器裡完成。",
          en: "The rent subsidy website's FAQ covers both: \"The attachment is too large and the upload failed\" and \"How do I upload a document with many pages, such as a lease, at once?\" The official guides suggest installing XnConvert (to shrink images) and PDFCreator (to combine them into one PDF) on a computer. If you only have a phone, or don't want to install software, you can do the same in your browser.",
        },
      },
      { type: "heading", text: { zh: "租約：每一頁的照片合成一個 PDF", en: "Lease: combine a photo of every page into one PDF" } },
      {
        type: "list",
        ordered: true,
        items: [
          {
            text: {
              zh: "每一頁正對著拍，讓文件填滿畫面，光線均勻、不要有手的陰影。",
              en: "Photograph each page straight on, filling the frame, in even light without your hand's shadow.",
            },
          },
          {
            text: {
              zh: "點下面的按鈕打開 JPG 轉 PDF，會自動套用「租屋補助」情境：A4、窄邊界、目標檔案大小 5MB。",
              en: "Use the button below to open JPG to PDF with the rent subsidy preset applied: A4, narrow margins and a 5MB target size.",
            },
          },
          {
            text: {
              zh: "選擇租約的照片，照頁碼排好順序（可以上下移動、旋轉），按「產生 PDF」。",
              en: "Choose the lease photos, put them in page order (you can move and rotate them), and tap Create PDF.",
            },
          },
          {
            text: {
              zh: "下載後打開 PDF，確認每一頁都在、順序對、小字看得清楚，再上傳到申請網站。",
              en: "Open the downloaded PDF and check that every page is there, in order, with small text still readable. Then upload it to the application site.",
            },
          },
        ],
      },
      { type: "link", path: RENT_SUBSIDY_SCENARIO_LINK, text: { zh: "用租屋補助情境打開 JPG 轉 PDF", en: "Open JPG to PDF with the rent subsidy preset" } },
      {
        type: "paragraph",
        text: {
          zh: "照片在你的手機或電腦上處理，不會傳到我們的伺服器；iPhone 拍的 HEIC 照片也可以直接選。一次最多 50 張。",
          en: "Photos are processed on your phone or computer and aren't sent to our server. You can choose HEIC photos from an iPhone directly. Up to 50 images at a time.",
        },
      },
      { type: "heading", text: { zh: "頁數多的租約：分成幾個 PDF", en: "Long leases: split into several PDFs" } },
      {
        type: "paragraph",
        text: {
          zh: "5MB 會平均分給每一頁，頁數越多，每一頁能用的空間越少，小字就越模糊。我們用模擬的手機照片實測：內政部的住宅租賃契約書範本是 23 頁，壓成一個 5MB 的 PDF 跟原照片差不多清楚；到 30 頁左右小字開始變糊；40 頁以上要很用力才看得清楚。",
          en: "The 5MB is shared evenly across the pages, so the more pages there are, the less room each page gets and the blurrier small text becomes. We tested this with simulated phone photos: the Ministry of the Interior's standard residential lease template has 23 pages, and as one 5MB PDF it looked about as clear as the original photos. Small text started to blur at around 30 pages, and at 40 pages or more it was hard to read.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "所以每一頁分到不到 170 KB 時（目標 5MB 大約是 30 頁以上），工具會提醒你，並算好可以分成幾份、每份幾張。手冊寫到上傳區可以一次選多個檔案，所以把租約拆成 2 個 PDF、每個都在 5MB 以內，分別上傳就可以，不用為了塞進一個檔案把字壓糊。",
          en: "So when each page would get less than 170 KB (about 30 pages or more at a 5MB target), the tool warns you and works out how many parts to split into and how many images go in each. The guide shows that the upload area accepts several files, so you can split the lease into two PDFs of under 5MB each and upload both, instead of squeezing everything into one file and blurring the text.",
        },
      },
      { type: "heading", text: { zh: "存摺：照片太大就壓小", en: "Passbook: shrink photos that are too large" } },
      {
        type: "paragraph",
        text: {
          zh: "存摺通常只有一兩張照片。照片超過 5MB 時，用圖片壓縮填「5MB」壓小再上傳；也可以跟租約一樣放進 JPG 轉 PDF。照片在你的裝置上處理，少數情況裝置處理不了，會先問你要不要上傳，你可以選擇不要。",
          en: "A passbook is usually just one or two photos. If a photo is over 5MB, shrink it with Compress Image using a 5MB target before uploading, or put it into JPG to PDF like the lease. Photos are processed on your device; in rare cases the device can't handle one and you'll be asked whether to upload it, which you can decline.",
        },
      },
      { type: "link", path: RENT_SUBSIDY_COMPRESS_LINK, text: { zh: "用 5MB 打開圖片壓縮", en: "Open Compress Image with a 5MB target" } },
      { type: "heading", text: { zh: "已經是 PDF 的檔案", en: "Files that are already PDFs" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "太大：", en: "Too large: " },
            text: {
              zh: "用下面的按鈕打開 PDF 壓縮，會自動套用租屋補助情境、目標 5MB，只縮小裡面的圖片，文字不會變成圖片。",
              en: "Use the button below to open Compress PDF with the rent subsidy preset and a 5MB target. Only the images inside are shrunk; text stays as text.",
            },
          },
          {
            lead: { zh: "分成好幾個檔：", en: "Several files: " },
            text: {
              zh: "用 PDF 合併照順序合成一個，合併後也請確認大小。",
              en: "Use Merge PDF to combine them in order, then check the size too.",
            },
          },
        ],
      },
      { type: "link", path: RENT_SUBSIDY_PDF_COMPRESS_LINK, text: { zh: "用租屋補助情境打開 PDF 壓縮（5MB）", en: "Open Compress PDF with the rent subsidy preset (5MB)" } },
      // aws-v6.23.0：連到 PDF 壓縮指南（壓縮程度、壓不小的原因）
      { type: "link", path: PDF_COMPRESS_GUIDE_PATH, text: { zh: "PDF 壓縮怎麼選程度、為什麼壓不小", en: "Compress PDF guide: levels and why some PDFs won't shrink" } },
      { type: "link", path: PDF_MERGE_PATH, text: { zh: "打開 PDF 合併", en: "Open Merge PDF" } },
      { type: "heading", text: { zh: "上傳前檢查", en: "Before you upload" } },
      {
        type: "list",
        ordered: false,
        items: [
          { text: { zh: "格式是 PNG、JPG 或 PDF，每個檔案在 5MB 以內。", en: "The file is PNG, JPG or PDF, and each one is under 5MB." } },
          { text: { zh: "每一頁都在、順序正確，字看得清楚。", en: "Every page is there, in order, and the text is readable." } },
          {
            text: {
              zh: "不要只把副檔名改掉（例如把 .heic 改成 .jpg），官方提醒這樣審核時可能打不開。用工具轉出來的檔案沒有這個問題。",
              en: "Don't just rename the extension (for example .heic to .jpg); the official site warns reviewers may not be able to open it. Files converted by the tools don't have this problem.",
            },
          },
          {
            text: {
              zh: "檔案在我們的工具裡不會上傳，但最後還是要上傳到政府的申請系統。能不能通過由主管機關審查，這個工具沒辦法保證。",
              en: "Our tools don't upload your files, but you'll still upload them to the government's application system. Approval is up to the authorities, and these tools can't guarantee it.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "申請中央社會住宅也會用到", en: "Also useful for central social housing" } },
      {
        type: "paragraph",
        text: {
          zh: "國家住宅及都市更新中心的中央社會住宅（安居好室）線上申請，也要上傳應備文件的電子檔。申請須知寫的是「頁面完整、無設定開啟密碼且清晰可供判讀之掃描檔或照片」，我們沒有查到檔案大小的上限，請以各期招租的申請須知為準。",
          en: "Online applications for central social housing run by the National Housing and Urban Regeneration Center (the Anjuhaoshi portal) also ask for electronic copies of documents. Its application notices require complete, legible scans or photos with no open password. We didn't find a file size limit, so follow the notice for the round you apply to.",
        },
      },
      { type: "heading", text: { zh: "資料來源", en: "Sources" } },
      {
        type: "table",
        headers: [
          { zh: "來源", en: "Source" },
          { zh: "這篇用到的內容", en: "What we used" },
        ],
        rows: [
          [
            { text: { zh: "內政部國土管理署：300 億元中央擴大租金補貼專案 線上申請教學手冊", en: "National Land Management Agency: online application guide for the rent subsidy (Chinese)" }, url: RENT_SUBSIDY_MANUAL_URL },
            { text: { zh: "第 15 頁：格式、5MB、必要證明、複選檔案", en: "Page 15: formats, 5MB, required documents, choosing several files" } },
          ],
          [
            { text: { zh: "300 億元中央擴大租金補貼專案：常見問題", en: "Rent subsidy website: FAQ (Chinese)" }, url: SOURCE_URL_RENT_SUBSIDY_FAQ },
            { text: { zh: "檔案太大、文件太多頁的問題", en: "The too-large and too-many-pages questions" } },
          ],
          [
            { text: { zh: "300 億元中央擴大租金補貼專案：申請教學", en: "Rent subsidy website: How to apply (Chinese)" }, url: SOURCE_URL_RENT_SUBSIDY_INSTRUCTION },
            { text: { zh: "官方建議的軟體、不要更改附檔名", en: "Recommended software; don't rename extensions" } },
          ],
          [
            { text: { zh: "300 億元中央擴大租金補貼專案：首頁", en: "Rent subsidy website: home page (Chinese)" }, url: SOURCE_URL_RENT_SUBSIDY_HOME },
            { text: { zh: "116 年度受理期間", en: "The 2027 application period" } },
          ],
          [
            { text: { zh: "行政院：住宅租賃契約書範本", en: "Executive Yuan: standard residential lease template (Chinese)" }, url: SOURCE_URL_LEASE_TEMPLATE },
            { text: { zh: "範本頁數（23 頁）", en: "Page count of the template (23 pages)" } },
          ],
          [
            { text: { zh: "國家住宅及都市更新中心：林口世大運選手村社會住宅婚育戶申請須知（114 年 10 月）", en: "National Housing and Urban Regeneration Center: an application notice for Linkou social housing (Chinese, October 2025)" }, url: SOURCE_URL_SOCIAL_HOUSING_NOTICE },
            { text: { zh: "電子檔要是完整、無開啟密碼、清晰的掃描檔或照片", en: "Files must be complete, legible scans or photos without an open password" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "查證日期：2027 年 1 月 1 日。規定可能會改，上傳前請以租金補貼網站和申請系統的說明為準。頁數與清晰度是我們用模擬照片在電腦上測的，實際結果會因為拍照的光線、手機而不同。",
          en: "Last checked: January 1, 2027. Rules may change, so check the rent subsidy website and the application system before uploading. The page-count results come from our own test with simulated photos on a computer; real results depend on your lighting and phone.",
        },
      },
    ],
  },
  {
    slug: "pdf-to-jpg",
    category: "guide",
    date: "2026/12/29",
    // 標題 Robert 2026/12/29 選定（Google Trends 2026/12/28，pdf合併＝76：pdf轉jpg 58、pdf to jpg 12、pdf轉圖片 9、pdf轉png 5、pdf轉jpeg 0）
    title: {
      zh: "PDF 轉 JPG 怎麼做？每一頁存成圖片免上傳教學",
      en: "How to Convert PDF to JPG: Save Every Page as an Image Without Uploading",
    },
    seoTitle: {
      zh: "PDF 轉 JPG 教學｜每一頁轉成圖片、選解析度、指定頁碼｜StudioErinn",
      en: "PDF to JPG Guide: Every Page as an Image, Resolution and Page Ranges | StudioErinn",
    },
    summary: {
      zh: "把 PDF 的每一頁轉成 JPG 圖片，在你的手機或電腦上處理，不用上傳。說明 150 和 300 dpi 怎麼選、怎麼只轉其中幾頁、有密碼的 PDF 怎麼辦，以及在 iPhone 上怎麼存到照片。",
      en: "Turn every page of a PDF into a JPG on your phone or computer, with no upload. Covers choosing 150 or 300 dpi, converting only some pages, password-protected PDFs, and saving to Photos on iPhone.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "有些網站的上傳欄位只收圖片，不收 PDF；想把文件的某一頁傳到 LINE 讓對方直接看，或放進簡報、貼文裡，也都要先變成圖片。PDF 轉 JPG 會把每一頁存成一張 JPG，一頁一個檔案。",
          en: "Some upload forms only accept images, not PDFs. If you want to send one page of a document in a chat so it opens right away, or put it in slides or a post, it also needs to be an image first. PDF to JPG saves every page as its own JPG file.",
        },
      },
      { type: "heading", text: { zh: "三個步驟轉成 JPG", en: "Three steps to JPG" } },
      {
        type: "list",
        ordered: true,
        items: [
          {
            text: {
              zh: "點下面的連結，打開 PDF 轉 JPG 工具，選擇一個 PDF。",
              en: "Use the link below to open the PDF to JPG tool and choose a PDF.",
            },
          },
          {
            text: {
              zh: "選解析度（150 dpi 或 300 dpi）；只要其中幾頁的話，在「要轉哪些頁」選「指定頁碼」。",
              en: "Pick a resolution (150 or 300 dpi). If you only need some pages, select Choose pages under Pages to convert.",
            },
          },
          {
            text: {
              zh: "按「轉成 JPG」。完成後，只有一頁時按「下載 JPG」，多頁時按「下載 ZIP」。",
              en: "Click Convert to JPG. When it's done, use Download JPG for a single page or Download ZIP for several.",
            },
          },
        ],
      },
      { type: "link", path: PDF_TO_JPG_PATH, text: { zh: "前往 PDF 轉 JPG", en: "Open PDF to JPG" } },
      { type: "heading", text: { zh: "PDF 會上傳嗎？", en: "Is my PDF uploaded?" } },
      {
        type: "paragraph",
        text: {
          zh: "不會。打開 PDF、把每一頁畫成圖片，都在你的手機或電腦上完成，PDF 和轉好的圖片都不會傳到我們的伺服器。",
          en: "No. Opening the PDF and drawing each page as an image both happen on your phone or computer. Neither the PDF nor the images are sent to our server.",
        },
      },
      { type: "heading", text: { zh: "解析度要選 150 還是 300 dpi？", en: "150 or 300 dpi?" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "150 dpi（建議）：", en: "150 dpi (recommended): " },
            text: {
              zh: "A4 一頁大約 1240×1753 像素，在手機、電腦上看，或傳 LINE、Email 都夠清楚，檔案也小。",
              en: "An A4 page comes out at about 1240×1753 pixels, clear enough for phones, computers, messaging and email, with small files.",
            },
          },
          {
            lead: { zh: "300 dpi（列印）：", en: "300 dpi (printing): " },
            text: {
              zh: "A4 一頁大約 2480×3507 像素，適合列印或要放大看很小的字。長寬是 150 dpi 的 2 倍，檔案會大好幾倍（看內容而定，實測約 2～6 倍）。",
              en: "An A4 page comes out at about 2480×3507 pixels, for printing or zooming in on small text. It's twice as wide and tall as 150 dpi, and files are several times larger (about 2–6 times in our tests, depending on the content).",
            },
          },
          {
            lead: { zh: "比 A4 大很多的頁面：", en: "Pages much larger than A4: " },
            text: {
              zh: "例如 A3、海報用 300 dpi，圖片會超過手機能處理的大小，這時會自動降低解析度，讓整頁都放得進一張圖片。",
              en: "Such as A3 or posters at 300 dpi, the image would be too large for phones, so the resolution is lowered automatically to fit the whole page in one image.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "只轉其中幾頁", en: "Converting only some pages" } },
      {
        type: "paragraph",
        text: {
          zh: "選「指定頁碼」，填要轉的頁，用逗號分開，連續的頁用 - 連起來：",
          en: "Choose pages and enter the ones you want, separated by commas, with - for a run of pages:",
        },
      },
      {
        type: "list",
        ordered: false,
        items: [
          { lead: { zh: "「5」：", en: "5: " }, text: { zh: "只轉第 5 頁。", en: "only page 5." } },
          { lead: { zh: "「1-3, 8」：", en: "1-3, 8: " }, text: { zh: "轉第 1、2、3、8 頁。", en: "pages 1, 2, 3 and 8." } },
          {
            lead: { zh: "「201-400」：", en: "201-400: " },
            text: {
              zh: "一次最多轉 200 頁。超過 200 頁的 PDF，選「全部」會轉第 1～200 頁，剩下的再用指定頁碼轉一次。",
              en: "up to 200 pages are converted at a time. For longer PDFs, All pages converts pages 1–200; convert the rest with a page range.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "轉出來的圖片照頁碼排列，檔名用原本的頁碼，例如第 8 頁是「原檔名-p008.jpg」，之後比較好找。",
          en: "The images are in page order and named by their original page number, so page 8 is name-p008.jpg and easy to find later.",
        },
      },
      { type: "heading", text: { zh: "有密碼的 PDF", en: "Password-protected PDFs" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "要密碼才能打開：", en: "Needs a password to open: " },
            text: {
              zh: "選好檔案後會出現密碼欄，輸入正確的密碼就能轉。密碼只用來在你的裝置上打開這個 PDF，不會上傳，也不會保存。",
              en: "A password box appears after you choose the file; enter the right password to convert it. The password is only used to open the PDF on your device. It isn't uploaded or saved.",
            },
          },
          {
            lead: { zh: "不用密碼就能打開，但限制列印或編輯：", en: "Opens without a password but limits printing or editing: " },
            text: {
              zh: "可以直接轉，不用輸入密碼。",
              en: "It converts directly, no password needed.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "轉好的圖片怎麼存", en: "Saving the images" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "電腦：", en: "Computer: " },
            text: {
              zh: "一頁時下載一張 JPG；多頁時下載一個 ZIP，解壓縮後就是每一頁的 JPG。",
              en: "One page downloads as a JPG; several pages download as one ZIP, which unzips into a JPG per page.",
            },
          },
          {
            lead: { zh: "iPhone、iPad：", en: "iPhone and iPad: " },
            text: {
              zh: "按「儲存圖片」會打開分享選單，選「儲存影像」就會把全部圖片存到照片；也可以改按「下載 ZIP」存到「檔案」App。",
              en: "Save Images opens the share menu; choose Save Image to put them all in Photos. You can also use Download ZIP to save to the Files app.",
            },
          },
          {
            lead: { zh: "圖片加起來超過 50MB：", en: "Images over 50MB in total: " },
            text: {
              zh: "分享選單打不開這麼大的檔案，會改成下載 ZIP。想直接存到照片，可以改用 150 dpi，或用指定頁碼分幾次轉。",
              en: "The share menu can't open files that large, so they download as a ZIP instead. To save straight to Photos, use 150 dpi or convert in a few batches with page ranges.",
            },
          },
          {
            lead: { zh: "在 LINE 等 App 裡打開時：", en: "Inside apps like LINE: " },
            text: {
              zh: "按了沒有反應的話，請改用 Safari 或 Chrome 打開這個網頁再下載。",
              en: "If nothing happens, open this page in Safari or Chrome and download again.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "這個工具做不到的事", en: "What this tool can't do" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            text: {
              zh: "不能轉成 Word 或可以編輯的文字。轉出來的是圖片，圖片裡的字不能選取、複製或搜尋。",
              en: "It can't convert to Word or editable text. The output is images, so the text in them can't be selected, copied or searched.",
            },
          },
          {
            text: {
              zh: "只輸出 JPG，不能選 PNG 或其他格式。",
              en: "It only outputs JPG, not PNG or other formats.",
            },
          },
          {
            text: {
              zh: "掃描或拍照做成的 PDF，清晰度取決於原本掃描的品質，選 300 dpi 也不會比原檔清楚。",
              en: "For PDFs made from scans or photos, sharpness depends on the original scan; 300 dpi won't make it clearer than the source.",
            },
          },
          {
            text: {
              zh: "一次一個 PDF、最大 200MB、一次最多 200 頁；轉好的圖片全部加起來超過 500MB 時會停下來，請改用 150 dpi 再試一次。",
              en: "One PDF at a time, up to 200MB and 200 pages per conversion. If the images add up to more than 500MB, conversion stops; try 150 dpi instead.",
            },
          },
          {
            text: {
              zh: "PDF 裡沒有附上字型時，會用你裝置上的字型顯示，字的樣子可能跟原本稍微不同；少數用 XFA 格式做的動態表單，轉出來可能只看到一頁提示文字。",
              en: "If a PDF doesn't include its fonts, your device's fonts are used, so text may look slightly different. A few dynamic forms made in the XFA format may come out as a single page of notice text.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "相關工具", en: "Related tools" } },
      {
        type: "paragraph",
        text: {
          zh: "要反過來把照片做成 PDF，用 JPG 轉 PDF；要把好幾個 PDF 合成一個檔案，用 PDF 合併。",
          en: "To go the other way and turn photos into a PDF, use JPG to PDF. To combine several PDFs into one file, use Merge PDF.",
        },
      },
      { type: "link", path: JPG_TO_PDF_GUIDE_PATH, text: { zh: "JPG 轉 PDF 怎麼做（教學）", en: "How to convert JPG to PDF (guide)" } },
      { type: "link", path: PDF_MERGE_GUIDE_PATH, text: { zh: "PDF 合併怎麼做（教學）", en: "How to merge PDFs (guide)" } },
      { type: "link", path: PDF_TO_JPG_PATH, text: { zh: "前往 PDF 轉 JPG 工具", en: "Open the PDF to JPG tool" } },
    ],
  },
  {
    slug: "pdf-merge",
    category: "guide",
    date: "2026/12/28",
    // 標題 Robert 2026/12/28 選定 A（Google Trends 2026/12/27：pdf合併／合併pdf 約 449，Google 視為同一個字；
    // pdf合併免費 約 4；多個pdf合併、pdf合併線上、pdf合併手機、iphone pdf合併、pdf合併軟體 都是 0）
    title: {
      zh: "PDF 合併怎麼做？多個 PDF 合成一個檔案免上傳教學",
      en: "How to Merge PDFs: Combine Several PDFs into One File Without Uploading",
    },
    seoTitle: {
      zh: "PDF 合併教學｜多個 PDF 合成一個、排順序、不重新壓縮｜StudioErinn",
      en: "Merge PDF Guide: Combine, Reorder, No Recompression | StudioErinn",
    },
    summary: {
      zh: "把申請表、證明文件、收據等多個 PDF 照順序合成一個檔案，在你的手機或電腦上處理，不用上傳。也說明哪些 PDF 加不進去、合併後什麼會變，以及 iPhone 怎麼存檔。",
      en: "Combine forms, certificates and receipts into one PDF in the order you choose, processed on your phone or computer with no upload. Plus which PDFs can't be added, what changes after merging, and how to save on iPhone.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "報名、申請或報帳時，手上常常有好幾份 PDF：申請表、證明文件、收據各一個檔案，但網站或收件的人只收一個檔案。把它們照順序合成一個 PDF，上傳、寄信、列印都比較方便。",
          en: "When you apply, register or file expenses, you often have several PDFs: a form, a certificate, a receipt, each in its own file. But the site or the person receiving them wants a single file. Merging them in order into one PDF makes uploading, emailing and printing easier.",
        },
      },
      { type: "heading", text: { zh: "三個步驟合併 PDF", en: "Three steps to merge PDFs" } },
      {
        type: "list",
        ordered: true,
        items: [
          {
            text: {
              zh: "點下面的連結，打開 PDF 合併工具。",
              en: "Use the link below to open the Merge PDF tool.",
            },
          },
          {
            text: {
              zh: "選擇 PDF（可以一次選很多個），再用箭頭排好順序。",
              en: "Choose your PDFs (you can pick several at once), then use the arrows to put them in order.",
            },
          },
          {
            text: {
              zh: "按「合併 PDF」，再按「下載 PDF」。",
              en: "Click Merge PDF, then Download PDF.",
            },
          },
        ],
      },
      { type: "link", path: PDF_MERGE_PATH, text: { zh: "前往 PDF 合併", en: "Open Merge PDF" } },
      { type: "heading", text: { zh: "PDF 會上傳嗎？", en: "Are my PDFs uploaded?" } },
      {
        type: "paragraph",
        text: {
          zh: "不會。檢查檔案、合併 PDF，都在你的手機或電腦上完成，檔案不會傳到我們的伺服器。",
          en: "No. Checking the files and merging them both happen on your phone or computer. Nothing is sent to our server.",
        },
      },
      { type: "heading", text: { zh: "排順序和合併結果", en: "Ordering and the merged file" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "順序：", en: "Order: " },
            text: {
              zh: "合併後的 PDF 照清單由上到下排列，用每個檔案旁邊的上、下箭頭調整。",
              en: "The merged PDF follows the list from top to bottom. Use the up and down arrows next to each file.",
            },
          },
          {
            lead: { zh: "結果：", en: "Result: " },
            text: {
              zh: "合併完成後會顯示總頁數和檔案大小。下載的檔名是「第一個檔案的名稱-merged.pdf」。",
              en: "When it's done, you'll see the total pages and file size. The download is named after the first file, followed by -merged.pdf.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "合併後什麼不變、什麼會變", en: "What stays the same and what changes" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "不變：", en: "Unchanged: " },
            text: {
              zh: "頁面原封不動複製，不重新壓縮，文字和圖片的畫質跟原本一樣。合併後的大小，大約是所有檔案加起來。",
              en: "Pages are copied as they are, with no recompression, so text and images look the same. The merged file is about as large as all the files combined.",
            },
          },
          {
            lead: { zh: "會變：", en: "Changed: " },
            text: {
              zh: "書籤（目錄）會消失；表單已經填好的內容還看得到，但欄位不能再修改。",
              en: "Bookmarks (the outline) are removed, and form fields still show what was filled in but can no longer be edited.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "為什麼有些 PDF 加不進去？", en: "Why can't some PDFs be added?" } },
      {
        type: "paragraph",
        text: {
          zh: "選好檔案後，工具會先檢查每個 PDF。加不進去的檔案會標成紅色，要先移除才能合併。",
          en: "After you choose your files, each PDF is checked first. Files that can't be added are marked in red and need to be removed before you can merge.",
        },
      },
      // 手機上表格第二欄會被截斷（12/25 MP4 指南也遇過），改成清單
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "要密碼才能打開：", en: "Needs a password to open: " },
            text: { zh: "目前不支援。請先用原本開啟它的軟體移除密碼，再加入。", en: "Not supported yet. Remove the password in the app you normally open it with, then add it again." },
          },
          {
            lead: { zh: "不允許組合頁面：", en: "Page assembly not allowed: " },
            text: { zh: "這個 PDF 不用密碼就能打開，但製作的人設定了不允許組合頁面。我們照這個設定，不合併這種檔案。", en: "The PDF opens without a password, but its author doesn't allow page assembly. We respect that setting and don't merge it." },
          },
          {
            lead: { zh: "檔案損壞、沒有任何頁面、不是 PDF：", en: "Damaged, no pages, or not a PDF: " },
            text: { zh: "這個檔案打不開，或副檔名是 .pdf 但其實不是 PDF。請移除它，換一個檔案。", en: "The file can't be opened, or it's named .pdf but isn't really a PDF. Remove it and use another file." },
          },
          {
            lead: { zh: "檢查太久沒有完成：", en: "Checking took too long: " },
            text: { zh: "檔案可能有問題。請移除它再試一次。", en: "The file may have a problem. Remove it and try again." },
          },
        ],
      },
      { type: "heading", text: { zh: "一次可以合併多少？", en: "How many files at once?" } },
      {
        type: "paragraph",
        text: {
          zh: "一次最多 20 個檔案、合計 200MB，至少要 2 個才能合併。所有檔案都要先放進手機或電腦的記憶體，太多太大時可能記憶體不夠。如果合併很久都沒有完成，畫面會告訴你，這時請減少檔案再試一次。",
          en: "Up to 20 files and 200MB in total, and at least 2 to merge. All files have to fit in your device's memory, so too many or too large files may run out of memory. If merging takes too long, you'll be told; try again with fewer files.",
        },
      },
      { type: "heading", text: { zh: "在 iPhone 上存檔", en: "Saving on iPhone" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "50MB 以下：", en: "Up to 50MB: " },
            text: {
              zh: "按「下載 PDF」會打開分享選單，選「儲存到檔案」。",
              en: "Download PDF opens the share menu; choose Save to Files.",
            },
          },
          {
            lead: { zh: "超過 50MB：", en: "Over 50MB: " },
            text: {
              zh: "畫面會問你要不要下載這個檔案，按「下載」後，到「檔案」App 的「下載項目」找。",
              en: "You'll be asked whether to download the file. Tap Download, then find it in Downloads in the Files app.",
            },
          },
          {
            lead: { zh: "在 LINE 等 App 裡打開時：", en: "Inside apps like LINE: " },
            text: {
              zh: "按了沒有反應的話，請改用 Safari 或 Chrome 打開這個網頁再下載。",
              en: "If nothing happens, open this page in Safari or Chrome and download again.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "這個工具做不到的事", en: "What this tool can't do" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            text: {
              zh: "不能壓縮 PDF。合併後的大小大約是所有檔案加起來，如果超過網站規定的上限，目前沒有辦法用這個工具縮小。",
              en: "It can't compress PDFs. The merged file is about as large as all the files combined, and if that's over a site's limit, this tool can't make it smaller yet.",
            },
          },
          {
            text: {
              zh: "不能刪除、旋轉或調整單一頁面的順序，只能調整整個檔案的順序。",
              en: "It can't delete, rotate or reorder individual pages. You can only reorder whole files.",
            },
          },
          {
            text: {
              zh: "不能直接加入照片。要把照片和 PDF 合在一起，請先用 JPG 轉 PDF 把照片做成 PDF，再回來合併。",
              en: "It doesn't accept photos. To combine photos with PDFs, turn the photos into a PDF with JPG to PDF first, then merge.",
            },
          },
        ],
      },
      { type: "link", path: JPG_TO_PDF_PATH, text: { zh: "前往 JPG 轉 PDF", en: "Open JPG to PDF" } },
      { type: "link", path: JPG_TO_PDF_GUIDE_PATH, text: { zh: "JPG 轉 PDF 怎麼做（教學）", en: "How to convert JPG to PDF (guide)" } },
      { type: "link", path: PDF_MERGE_PATH, text: { zh: "前往 PDF 合併工具", en: "Open the Merge PDF tool" } },
    ],
  },
  {
    slug: "jpg-to-pdf",
    category: "guide",
    date: "2026/12/27",
    // 標題 Robert 2026/12/27 從三個選項選定 A（Google Trends：jpg轉pdf 約 342、圖片轉pdf 約 52、照片轉pdf 約 43；
    // iphone照片轉pdf、多張照片轉pdf 都是 0，所以 iPhone 寫成文章裡的一節）
    title: {
      zh: "JPG 轉 PDF 怎麼做？多張照片合併成一個 PDF 免上傳教學",
      en: "How to Convert JPG to PDF: Combine Photos into One PDF Without Uploading",
    },
    seoTitle: {
      zh: "JPG 轉 PDF 教學｜多張照片合併、排順序、壓到指定大小｜StudioErinn",
      en: "JPG to PDF Guide: Combine, Reorder and Resize Photos | StudioErinn",
    },
    summary: {
      zh: "把拍照的申請表、收據、作業合成一個 PDF，照片在你的手機或電腦上處理，不用上傳。也說明怎麼排順序、紙張選 A4 還是跟圖片一樣大，以及怎麼壓到網站規定的大小。",
      en: "Combine photos of forms, receipts or homework into one PDF, processed on your phone or computer with no upload. Plus how to order the pages, choose A4 or image-sized pages, and fit a site's size limit.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "要交申請表、報名資料、收據或作業時，常常是用手機一頁一頁拍下來，但網站或收件的人只收一個 PDF 檔。把這些照片照順序合成一個 PDF，寄信、上傳、列印都比較方便。",
          en: "When you need to hand in a form, an application, receipts or homework, you often photograph it page by page with your phone, but the site or the person receiving it wants a single PDF. Combining the photos in order into one PDF makes it easier to email, upload or print.",
        },
      },
      { type: "heading", text: { zh: "三個步驟合成 PDF", en: "Three steps to one PDF" } },
      {
        type: "list",
        ordered: true,
        items: [
          {
            text: {
              zh: "點下面的連結，打開 JPG 轉 PDF 工具。「拍照文件合成 PDF」已經選好 A4 和窄邊界。",
              en: "Use a link below to open the JPG to PDF tool. \"Turn document photos into one PDF\" already selects A4 with a narrow margin.",
            },
          },
          {
            text: {
              zh: "選擇照片（可以一次選很多張），再用箭頭排好順序。",
              en: "Choose your photos (you can pick several at once), then use the arrows to put them in order.",
            },
          },
          {
            text: {
              zh: "按「產生 PDF」，再按「下載 PDF」。iPhone 會打開分享選單，選「儲存到檔案」。",
              en: "Click Create PDF, then Download PDF. On iPhone, a share menu opens; choose Save to Files.",
            },
          },
        ],
      },
      {
        type: "link",
        path: `${JPG_TO_PDF_PATH}?scenario=photo-documents-to-pdf`,
        text: { zh: "拍照文件合成 PDF（A4、窄邊界）", en: "Turn document photos into one PDF (A4, narrow margin)" },
      },
      { type: "link", path: JPG_TO_PDF_PATH, text: { zh: "直接打開 JPG 轉 PDF", en: "Open JPG to PDF" } },
      { type: "heading", text: { zh: "照片會上傳嗎？", en: "Are my photos uploaded?" } },
      {
        type: "paragraph",
        text: {
          zh: "不會。處理照片、組成 PDF，都在你的手機或電腦上完成，照片不會傳到我們的伺服器。支援 JPG、PNG、WebP、HEIC，一次最多 50 張。",
          en: "No. Processing the photos and building the PDF both happen on your phone or computer, and your photos aren't sent to our server. JPG, PNG, WebP and HEIC are supported, up to 50 at a time.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "這台裝置處理不了某張照片時（例如解析度太大），那一張會顯示失敗，不會改成上傳。可以先把那張照片縮小，或換一張。",
          en: "If your device can't process a photo (for example, its resolution is too high), that photo is marked as failed. It is never uploaded instead. Shrink that photo first, or use a different one.",
        },
      },
      { type: "heading", text: { zh: "排順序、轉方向", en: "Ordering and rotating pages" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "順序：", en: "Order: " },
            text: {
              zh: "PDF 照列表由上到下排列，用每張照片旁邊的上、下箭頭調整。",
              en: "The PDF follows the list from top to bottom. Use the up and down arrows next to each photo.",
            },
          },
          {
            lead: { zh: "方向：", en: "Rotation: " },
            text: {
              zh: "手機直拍的照片會自動轉正。方向還是不對的話按旋轉鈕，每按一次順時針轉 90 度，旋轉不會重新壓縮照片。",
              en: "Portrait phone photos are turned upright automatically. If a page is still sideways, tap the rotate button to turn it 90° clockwise. Rotating doesn't recompress the photo.",
            },
          },
          {
            lead: { zh: "截圖：", en: "Screenshots: " },
            text: {
              zh: "在電腦上可以按 Ctrl+V（Mac 是 ⌘+V），直接貼上剛截的圖。",
              en: "On a computer, press Ctrl+V (⌘+V on Mac) to paste a screenshot you just took.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "紙張大小和邊界怎麼選？", en: "Which page size and margin?" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "A4：", en: "A4: " },
            text: {
              zh: "要列印，或上傳申請文件時選這個。每張照片放一頁，橫的照片會用橫式頁面。",
              en: "Choose this for printing or submitting documents. Each photo gets its own page, and landscape photos get a landscape page.",
            },
          },
          {
            lead: { zh: "跟圖片一樣大：", en: "Same as the image: " },
            text: {
              zh: "每一頁的大小跟照片一樣，適合截圖、只在螢幕上看的文件。",
              en: "Each page matches its photo. Good for screenshots and documents read on screen.",
            },
          },
          {
            lead: { zh: "邊界：", en: "Margin: " },
            text: {
              zh: "選 A4 時，用「窄（1 公分）」比較不會在列印時切到字。",
              en: "With A4, the Narrow (1 cm) margin makes it less likely that text is cut off when printed.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "這些是本站的建議。如果收件的單位有規定紙張大小或格式，請照他們的規定。",
          en: "These are our suggestions. If the place you're submitting to sets a page size or format, follow their rules.",
        },
      },
      { type: "heading", text: { zh: "畫質和檔案大小", en: "Quality and file size" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "原畫質：", en: "Original: " },
            text: {
              zh: "JPG 和 PNG 原封不動放進 PDF，不重新壓縮，畫質跟原圖一樣，PDF 大小約等於所有照片加起來。HEIC、WebP 會轉成高畫質的 JPG。",
              en: "JPG and PNG files go into the PDF as they are, with no recompression, so quality stays the same and the PDF is about as large as all the photos combined. HEIC and WebP are converted to high-quality JPG.",
            },
          },
          {
            lead: { zh: "標準、較小、最小：", en: "Standard, Smaller, Smallest: " },
            text: {
              zh: "照片會重新壓縮，長邊最多 3508 像素（A4 用 300 dpi 列印的大小），PDF 比較小。「拍照文件合成 PDF」預設用「標準」。",
              en: "Photos are recompressed with the long side capped at 3508 pixels (A4 printed at 300 dpi), so the PDF is smaller. \"Turn document photos into one PDF\" uses Standard.",
            },
          },
          {
            lead: { zh: "目標檔案大小：", en: "Target file size: " },
            text: {
              zh: "網站寫「2MB 以下」時，填 2 MB。這個大小會平均分給每一頁，自動調整畫質，必要時縮小圖片；可以填 20KB 到 20MB。",
              en: "If a site says \"under 2MB\", enter 2 MB. The size is shared evenly across the pages, and quality (and, if needed, image size) is adjusted for you. You can enter 20KB to 20MB.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "張數多、目標又小時，每一頁分到的空間太少，字會看不清楚，畫面會提醒你目標太小。這時可以把目標調高，或分成兩個 PDF。",
          en: "With many pages and a small target, each page gets too little room to stay readable, and you'll be told the target is too small. Raise the target or split it into two PDFs.",
        },
      },
      { type: "heading", text: { zh: "iPhone 拍的照片", en: "Photos taken on iPhone" } },
      {
        type: "paragraph",
        text: {
          zh: "iPhone 的相機格式設成「高效率」時，照片會存成 HEIF（副檔名 .heic）。Apple 的說明寫，在「設定 → 相機 → 格式」改成「最相容」，新拍的照片才會是 JPEG。用這個工具不用改設定，HEIC 照片可以直接選，會轉成高畫質的 JPG 放進 PDF。",
          en: "When the iPhone camera format is set to High Efficiency, photos are saved as HEIF (.heic files). Apple explains that choosing Most Compatible under Settings > Camera > Formats makes new photos JPEG. You don't need to change this for our tool: pick your HEIC photos directly and they're converted to high-quality JPG inside the PDF.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "在 iPhone 上按「下載 PDF」會打開分享選單，選「儲存到檔案」。PDF 超過 50MB 時，畫面會問你要不要下載這個檔案，按「下載」後到「檔案」App 的「下載項目」找。",
          en: "On iPhone, Download PDF opens the share menu; choose Save to Files. If the PDF is over 50MB, you'll be asked whether to download it; tap Download, then find it in Downloads in the Files app.",
        },
      },
      { type: "heading", text: { zh: "這個工具做不到的事", en: "What this tool can't do" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            text: {
              zh: "不會自動裁掉背景，也不會把拍歪的文件拉直。拍的時候盡量正對文件、讓文件填滿畫面，效果最好。",
              en: "It doesn't crop the background or straighten skewed pages. For the best result, hold the phone straight above the document and fill the frame.",
            },
          },
          {
            text: {
              zh: "只能把圖片做成 PDF。要把現成的 PDF 合成一個檔案，請用下面的 PDF 合併；目前還不能壓縮已經做好的 PDF。",
              en: "It only turns images into a PDF. To combine existing PDFs into one file, use Merge PDF below. Compressing a PDF you already have isn't possible yet.",
            },
          },
        ],
      },
      // aws-v6.16.0：PDF 合併上線，原本寫「目前不能合併現成的 PDF」改成連過去
      { type: "link", path: "/pdf-merge", text: { zh: "前往 PDF 合併", en: "Open Merge PDF" } },
      // aws-v6.17.0：PDF 合併指南上線，一起連過去
      { type: "link", path: PDF_MERGE_GUIDE_PATH, text: { zh: "PDF 合併怎麼做（教學）", en: "How to merge PDFs (guide)" } },
      // aws-v6.20.0：反方向的 PDF 轉 JPG 指南
      { type: "link", path: PDF_TO_JPG_GUIDE_PATH, text: { zh: "PDF 轉 JPG 怎麼做（教學）", en: "How to convert PDF to JPG (guide)" } },
      { type: "heading", text: { zh: "資料來源", en: "Sources" } },
      {
        type: "table",
        headers: [
          { zh: "來源", en: "Source" },
          { zh: "這篇用到的內容", en: "What we used" },
        ],
        rows: [
          [
            { text: { zh: "Apple：在 Apple 裝置上使用 HEIF 或 HEVC 媒體", en: "Apple: Using HEIF or HEVC media on Apple devices" }, url: SOURCE_URL_APPLE_HEIF },
            { text: { zh: "「高效率」與「最相容」的設定位置，以及各自存成的格式", en: "Where to find High Efficiency and Most Compatible, and the formats each saves" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "查證日期：2026 年 12 月 27 日。手機的設定名稱可能會隨系統更新改變。",
          en: "Last checked: December 27, 2026. Setting names may change with system updates.",
        },
      },
      { type: "link", path: JPG_TO_PDF_PATH, text: { zh: "前往 JPG 轉 PDF 工具", en: "Open the JPG to PDF tool" } },
    ],
  },
  {
    slug: "mp4-to-mp3",
    category: "guide",
    date: "2026/12/25",
    // 標題 Robert 2026/12/25 從三個選項選定 A（Google Trends：mp4轉mp3 73、影片轉mp3 30、影片轉音檔 17）
    title: {
      zh: "MP4 轉 MP3 怎麼做？影片轉音檔免上傳教學（MP3、M4A 怎麼選）",
      en: "How to Convert MP4 to MP3: Extract Audio from Video Without Uploading",
    },
    seoTitle: {
      zh: "MP4 轉 MP3 教學｜影片轉音檔免上傳、MP3 和 M4A 怎麼選｜StudioErinn",
      en: "MP4 to MP3 Guide: Extract Audio Without Uploading | StudioErinn",
    },
    summary: {
      zh: "把錄影、講座、會議影片的聲音存成 MP3 或 M4A，影片在你的手機或電腦上處理，不用上傳。也整理了 MP3、M4A 和音質要怎麼選。",
      en: "Save the sound from recordings, talks or meetings as MP3 or M4A, processed on your phone or computer with no upload. Plus how to choose between MP3, M4A and audio quality.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "想把錄好的影片變成 Podcast 音檔、把講座或會議錄影存成音檔通勤時聽，或拿去做逐字稿，只需要影片裡的聲音。轉成 MP3 或 M4A，檔案小很多，也比較好分享。",
          en: "To turn a recording into a podcast episode, listen to a talk or meeting on the go, or get a transcript, you only need the sound. Saving it as MP3 or M4A makes the file much smaller and easier to share.",
        },
      },
      { type: "heading", text: { zh: "三個步驟轉成音檔", en: "Three steps to an audio file" } },
      {
        type: "list",
        ordered: true,
        items: [
          {
            text: {
              zh: "點下面的連結，打開影片轉 MP3 工具，格式已經選好。",
              en: "Use a link below to open the Video to MP3 tool with the format already selected.",
            },
          },
          {
            text: {
              zh: "選擇影片（可以一次選很多支），按「轉換」。",
              en: "Choose your videos (you can pick several) and click Convert.",
            },
          },
          {
            text: {
              zh: "轉好後按「下載」。iPhone 會打開分享選單，選「儲存到檔案」。",
              en: "Click Download when it's done. On iPhone, a share menu opens; choose Save to Files.",
            },
          },
        ],
      },
      { type: "link", path: `${VIDEO_TO_MP3_PATH}?format=mp3`, text: { zh: "轉成 MP3", en: "Convert to MP3" } },
      { type: "link", path: `${VIDEO_TO_MP3_PATH}?format=m4a`, text: { zh: "轉成 M4A", en: "Convert to M4A" } },
      { type: "heading", text: { zh: "影片會上傳嗎？", en: "Is my video uploaded?" } },
      {
        type: "paragraph",
        text: {
          zh: "MP4、MOV、WebM、MKV 影片是在你的手機或電腦上處理，不會上傳到我們的伺服器。需要新版的瀏覽器，例如電腦上的 Chrome、Edge、Firefox，或 iOS 26 以後的 Safari。",
          en: "MP4, MOV, WebM and MKV videos are processed on your phone or computer and aren't uploaded to our server. This needs a recent browser, such as Chrome, Edge or Firefox on a computer, or Safari on iOS 26 or later.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "少數情況瀏覽器做不到，例如 AVI、WMV 影片，或是瀏覽器比較舊。這時畫面會顯示「需要上傳」，你按下「上傳處理」後影片才會上傳。上傳的影片最大 200MB、最長 2 小時，轉完就刪除，轉好的檔案最長約 90 分鐘後自動刪除。",
          en: "In a few cases the browser can't do it, such as AVI or WMV videos or an older browser. You'll see Needs upload, and the video is uploaded only after you tap Upload. Uploaded videos can be up to 200MB and 2 hours long; they're deleted right after conversion, and the result within about 90 minutes.",
        },
      },
      { type: "heading", text: { zh: "MP3 和 M4A 要選哪個？", en: "MP3 or M4A?" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "MP3：", en: "MP3: " },
            text: {
              zh: "車用音響、舊的播放器，或不確定對方用什麼裝置時選它，幾乎都能播放。",
              en: "For car stereos, older players, or when you don't know the other device. It plays almost everywhere.",
            },
          },
          {
            lead: { zh: "M4A：", en: "M4A: " },
            text: {
              zh: "用 iPhone、Apple 音樂，或想保留影片原本的音質時選它。",
              en: "For iPhone, Apple Music, or keeping the video's original sound quality.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "手機、相機拍的影片，聲音大多已經是 AAC。轉成 M4A 時會直接取出、不重新壓縮，音質跟影片一樣，而且幾乎不用等。",
          en: "The sound in phone and camera videos is usually already AAC. M4A copies it out without recompressing, so the quality matches the video and it's almost instant.",
        },
      },
      { type: "heading", text: { zh: "音質（kbps）要選多少？", en: "Which quality (kbps)?" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "不確定：", en: "Not sure: " },
            text: { zh: "用預設的 192 kbps。", en: "Keep the default 192 kbps." },
          },
          {
            lead: { zh: "只有說話（講座、會議、Podcast）：", en: "Speech only (talks, meetings, podcasts): " },
            text: { zh: "128 kbps 就夠，檔案更小。", en: "128 kbps is enough and makes a smaller file." },
          },
          {
            lead: { zh: "選更高沒有用的情況：", en: "When higher doesn't help: " },
            text: {
              zh: "轉出來的音質不會比影片原本的聲音更好，選得比原本高只會讓檔案變大。",
              en: "The result can't sound better than the video's original audio; going higher only makes the file bigger.",
            },
          },
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "這些是本站的建議，不是平台規定。",
          en: "These are our suggestions, not platform rules.",
        },
      },
      { type: "heading", text: { zh: "要上架 Podcast 的話", en: "If you're publishing a podcast" } },
      {
        type: "paragraph",
        text: {
          zh: "Spotify for Creators 的說明寫，上傳單集支援 MP3、M4A 和 WAV 檔案，聲道要是單聲道或立體聲。用這個工具轉出來的 MP3 或 M4A 都能直接上傳。其他平台請以它們的說明為準。",
          en: "Spotify for Creators says episode uploads support MP3, M4A and WAV files in mono or stereo. MP3 or M4A files from this tool can be uploaded as they are. For other platforms, check their own instructions.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "請只轉換你自己拍的、或有權使用的影片。Spotify 的說明也提醒，上傳屬於別人的音訊違反他們的服務條款。",
          en: "Only convert videos you made or have the right to use. Spotify also notes that uploading audio that belongs to someone else is against its Terms of Service.",
        },
      },
      { type: "heading", text: { zh: "資料來源", en: "Sources" } },
      {
        type: "table",
        headers: [
          { zh: "來源", en: "Source" },
          { zh: "這篇用到的內容", en: "What we used" },
        ],
        rows: [
          [
            { text: { zh: "Spotify for Creators：發布音訊單集", en: "Spotify for Creators: Publishing audio episodes" }, url: SOURCE_URL_SPOTIFY_AUDIO_EPISODES },
            { text: { zh: "支援的檔案格式；上傳別人的音訊違反服務條款", en: "Supported file types; uploading others' audio is against the Terms" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "查證日期：2026 年 12 月 25 日。規定可能會改，上傳前請以官方網站為準。",
          en: "Last checked: December 25, 2026. Rules may change, so check the official site before uploading.",
        },
      },
      { type: "link", path: VIDEO_TO_MP3_PATH, text: { zh: "前往影片轉 MP3 工具", en: "Open the Video to MP3 tool" } },
    ],
  },
  {
    slug: "heic-to-jpg-iphone-photos",
    category: "guide",
    date: "2026/12/23",
    title: {
      zh: "iPhone 照片是 HEIC？網站不收、Windows 打不開的解法",
      en: "iPhone Photos in HEIC? What to Do When Websites or Windows Won't Take Them",
    },
    seoTitle: {
      zh: "iPhone 照片 HEIC 轉 JPG｜網站不收、Windows 打不開解法｜StudioErinn",
      en: "iPhone HEIC to JPG: Fix Upload and Windows Problems | StudioErinn",
    },
    summary: {
      zh: "iPhone 拍的照片常是 HEIC 格式，有些網站不收，Windows 也可能打不開。一鍵轉成 JPG，照片在你的裝置上處理；也教你以後直接拍成 JPG。",
      en: "iPhone photos are often saved as HEIC, which some websites reject and Windows may not open. Convert them to JPG in one click, right on your device, and learn how to shoot JPG from now on.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "用 iPhone 拍的照片，副檔名常常是 .heic。有些網站上傳時不接受這種格式，傳到 Windows 電腦也可能打不開。轉成 JPG 的話，幾乎哪裡都能用。",
          en: "Photos taken on an iPhone often have the .heic extension. Some websites won't accept this format, and Windows computers may not open it. JPG works almost everywhere.",
        },
      },
      { type: "heading", text: { zh: "為什麼 iPhone 照片是 HEIC", en: "Why iPhone photos are HEIC" } },
      {
        type: "paragraph",
        text: {
          zh: "從 iOS 11 開始，iPhone 可以用 HEIF 格式拍照，副檔名是 .heic。Apple 說明這種格式比 JPEG 壓得更小，畫質一樣、占用的空間更少。iPhone「設定 → 相機 → 格式」選「高效率」時，照片就會存成這種格式。",
          en: "Since iOS 11, iPhones can take photos in the HEIF format, saved with the .heic extension. Apple says it compresses better than JPEG, using less space at the same visual quality. When Settings → Camera → Formats is set to High Efficiency, photos are saved this way.",
        },
      },
      { type: "heading", text: { zh: "常見的兩種狀況", en: "Two common problems" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "網站不收：", en: "Websites won't accept it: " },
            text: {
              zh: "有些上傳系統只收 JPG、PNG。例如 LINE 官方帳號的多頁訊息，上傳圖片只接受 JPG、JPEG、PNG，不收 HEIC。",
              en: "Some upload forms only take JPG or PNG. For example, rich card messages on LINE Official Accounts accept only JPG, JPEG and PNG images, not HEIC.",
            },
          },
          {
            lead: { zh: "Windows 打不開：", en: "Windows won't open it: " },
            text: {
              zh: "Windows 的「相片」App 要另外從 Microsoft Store 安裝延伸模組，才看得到 HEIC 照片。Microsoft 的 Windows 10 說明頁寫要裝兩個：HEIF Image Extensions（免費）和 HEVC Video Extensions（US$0.99），只看照片也兩個都要。",
              en: "The Windows Photos app needs extensions from the Microsoft Store to show HEIC photos. Microsoft's Windows 10 help page says you need both HEIF Image Extensions (free) and HEVC Video Extensions (US$0.99), even if you only view photos.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "一鍵轉成 JPG", en: "Convert to JPG in one click" } },
      {
        type: "paragraph",
        text: {
          zh: "點下面的連結，會打開圖片工具，並套用「iPhone 照片（HEIC）上傳表單」的設定（輸出 JPEG）。選好照片再按「處理」就好，可以一次選很多張。",
          en: "The link below opens the image tool with the \"iPhone photos (HEIC) for web forms\" settings applied, which save as JPEG. Choose your photos and click Process. You can pick many at once.",
        },
      },
      { type: "link", path: HEIC_TO_JPG_LINK, text: { zh: "一鍵把 HEIC 轉成 JPG", en: "Convert HEIC to JPG" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            text: {
              zh: "照片在你的裝置上處理，HEIC 照片也一樣，不會上傳到我們的伺服器。",
              en: "Photos, including HEIC photos, are processed on your device and not uploaded to our server.",
            },
          },
          {
            text: {
              zh: "超過 3,000 萬像素的 HEIC 照片目前處理不了。",
              en: "HEIC photos over 30 megapixels can't be processed yet.",
            },
          },
          {
            text: {
              zh: "網站也限制檔案大小的話，可以再填「目標檔案大小」，做法請看下面的連結。",
              en: "If the site also limits file size, fill in Target File Size too. The guide below explains how.",
            },
          },
        ],
      },
      { type: "link", path: PHOTO_TOO_LARGE_GUIDE_PATH, text: { zh: "照片太大無法上傳的解法", en: "What to do when a photo is too large" } },
      { type: "heading", text: { zh: "以後直接拍成 JPG", en: "Shoot JPG from now on" } },
      {
        type: "paragraph",
        text: {
          zh: "到 iPhone 的「設定 → 相機 → 格式」，選「最相容」。iPhone 的說明寫「最相容」會永遠使用 JPEG/H.264，之後新拍的照片就是 JPG。",
          en: "On your iPhone, go to Settings → Camera → Formats and choose Most Compatible. The iPhone explains that Most Compatible always uses JPEG/H.264, so new photos will be JPG.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "代價是檔案比較大。另外，iPhone 的說明也寫 4K/60 fps、1080p/240 fps 和 HDR 影片需要使用「高效率」。",
          en: "The trade-off is larger files. The iPhone also notes that 4K/60 fps, 1080p/240 fps and HDR video require High Efficiency.",
        },
      },
      { type: "heading", text: { zh: "傳到電腦或分享時，可能會自動轉檔", en: "Transfers and sharing may convert automatically" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "用 USB 線匯入電腦：", en: "Importing over USB: " },
            text: {
              zh: "由「設定 → App → 照片 → 傳到 Mac 或 PC」控制。選「自動」會以相容格式傳送；選「保留原始檔」則不檢查相容性，總是以原始檔格式傳送。",
              en: "This is controlled by Settings → Apps → Photos → Transfer to Mac or PC. Automatic sends photos in a compatible format; Keep Originals always sends the original format.",
            },
          },
          {
            lead: { zh: "用 AirDrop、訊息或電子郵件分享：", en: "Sharing by AirDrop, Messages or email: " },
            text: {
              zh: "如果對方的裝置不支援，照片可能會自動改用相容的格式。Apple 寫的是「可能」，所以不一定每次都會轉。",
              en: "If the other device doesn't support HEIF, the photo might be sent in a more compatible format. Apple says \"might\", so it doesn't always happen.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "官方來源", en: "Official sources" } },
      {
        type: "table",
        headers: [
          { zh: "來源", en: "Source" },
          { zh: "這篇用到的內容", en: "What we used" },
        ],
        rows: [
          [
            { text: { zh: "Apple：在 Apple 裝置上使用 HEIF 或 HEVC 媒體", en: "Apple: Using HEIF or HEVC media on Apple devices" }, url: "https://support.apple.com/116944" },
            { text: { zh: "HEIF 格式、「最相容」設定、匯入與分享時的轉檔", en: "HEIF, the Most Compatible setting, conversion on import and sharing" } },
          ],
          [
            { text: { zh: "Microsoft：相片 App 錯誤「無法檢視這種檔案類型」", en: "Microsoft: Photos app error \"Can't view this file type\"" }, url: "https://support.microsoft.com/help/4494024" },
            { text: { zh: "Windows 10 需要安裝的兩個延伸模組", en: "The two extensions Windows 10 needs" } },
          ],
          [
            { text: { zh: "LINE 官方帳號：多頁訊息上傳圖片之尺寸", en: "LINE Official Account: image sizes for rich card messages" }, url: SOURCE_URL_LINE_OA_IMAGE },
            { text: { zh: "只接受 JPG、JPEG、PNG", en: "Only JPG, JPEG and PNG are accepted" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "查證日期：2026 年 12 月 23 日。設定名稱以當時 iPhone 的繁體中文介面為準，其他 iOS 版本可能略有不同。",
          en: "Last checked: December 23, 2026. Setting names may differ slightly in other iOS versions.",
        },
      },
    ],
  },
  {
    slug: "photo-too-large-to-upload",
    category: "guide",
    date: "2026/12/23",
    title: {
      zh: "照片太大無法上傳？壓到 100KB、500KB、1MB、5MB 以下的方法",
      en: "Photo Too Large to Upload? How to Get It Under 100KB, 500KB, 1MB or 5MB",
    },
    seoTitle: {
      zh: "照片太大無法上傳？一鍵壓到 100KB/500KB/1MB/5MB｜StudioErinn",
      en: "Photo Too Large to Upload? Compress to 100KB–5MB | StudioErinn",
    },
    summary: {
      zh: "網站顯示檔案太大、傳不上去？先確認上限，再一鍵壓到 100KB、500KB、1MB 或 5MB，照片在你的裝置上處理。也整理了壓不下去的常見原因。",
      en: "Website says your photo is too large? Check the limit, then compress to 100KB, 500KB, 1MB or 5MB in one click, right on your device. Plus common reasons a photo won't shrink.",
    },
    blocks: [
      {
        type: "paragraph",
        text: {
          zh: "報名系統、申請網站常會限制照片的檔案大小，超過就傳不上去。手機照片很容易超過：iPhone 的設定畫面寫，一張照片大約 3 MB（1200 萬像素）到 4.8 MB（2400 萬像素）。",
          en: "Application and sign-up sites often limit photo file size and reject anything larger. Phone photos go over easily: the iPhone's own settings say a photo is about 3 MB at 12 MP and 4.8 MB at 24 MP.",
        },
      },
      { type: "heading", text: { zh: "先確認網站的上限", en: "First, check the site's limit" } },
      {
        type: "paragraph",
        text: {
          zh: "上限通常寫在上傳按鈕旁邊，或申請說明裡。幾個常見平台的官方規定：",
          en: "The limit is usually shown next to the upload button or in the instructions. Official limits on a few common platforms:",
        },
      },
      {
        type: "table",
        headers: [
          { zh: "平台", en: "Platform" },
          { zh: "上限", en: "Limit" },
        ],
        rows: [
          [
            { text: { zh: "Gmail", en: "Gmail" }, url: SOURCE_URL_GMAIL },
            { text: { zh: "附件合計 25 MB", en: "25 MB of attachments in total" } },
          ],
          [
            { text: { zh: "Discord（免費帳號）", en: "Discord (free accounts)" }, url: SOURCE_URL_DISCORD },
            { text: { zh: "單檔 20MB", en: "20MB per file" } },
          ],
          [
            { text: { zh: "LINE 官方帳號：多頁訊息", en: "LINE Official Account: rich card messages" }, url: SOURCE_URL_LINE_OA_IMAGE },
            { text: { zh: "JPG、JPEG 或 PNG，單檔 10MB 以下", en: "JPG, JPEG or PNG, up to 10MB per file" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "這些上限都比一張手機照片大，一次傳很多張時才容易超過。需要壓到 100KB～1MB 的，通常是報名系統或申請表單，請以該網站的說明為準。",
          en: "These limits are larger than a single phone photo, so they mostly matter when you send many at once. Limits of 100KB to 1MB usually come from application or sign-up forms, so check that site's instructions.",
        },
      },
      {
        type: "paragraph",
        text: {
          zh: "查證日期：2026 年 12 月 23 日。規定可能會改，上傳前請以官方網站為準。",
          en: "Last checked: December 23, 2026. Rules may change, so check the official site before uploading.",
        },
      },
      { type: "heading", text: { zh: "一鍵壓到指定大小", en: "Compress to a size in one click" } },
      {
        type: "paragraph",
        text: {
          zh: "點下面的連結，會打開圖片壓縮工具並填好目標大小。上傳照片後按「處理」就好。",
          en: "Each link below opens the image compressor with the target size filled in. Add your photos and click Process.",
        },
      },
      { type: "link", path: `${COMPRESS_PATH}?target=100KB`, text: { zh: "壓到 100KB 以下", en: "Compress to under 100KB" } },
      { type: "link", path: `${COMPRESS_PATH}?target=500KB`, text: { zh: "壓到 500KB 以下", en: "Compress to under 500KB" } },
      { type: "link", path: `${COMPRESS_PATH}?target=1MB`, text: { zh: "壓到 1MB 以下", en: "Compress to under 1MB" } },
      { type: "link", path: `${COMPRESS_PATH}?target=5MB`, text: { zh: "壓到 5MB 以下", en: "Compress to under 5MB" } },
      {
        type: "paragraph",
        text: {
          zh: "其他大小可以在「目標檔案大小」自己填，範圍是 20KB 到 20MB。",
          en: "For other sizes, type your own under Target File Size, anywhere from 20KB to 20MB.",
        },
      },
      { type: "heading", text: { zh: "工具會怎麼壓", en: "How the tool compresses" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "輸出成 JPEG：", en: "Saves as JPEG: " },
            text: {
              zh: "指定大小時一律輸出 JPEG，透明的地方會變成白色。",
              en: "With a target size, the output is always JPEG, and transparent areas turn white.",
            },
          },
          {
            lead: { zh: "先降畫質：", en: "Lowers quality first: " },
            text: {
              zh: "自動找出不超過目標大小的最高畫質。",
              en: "It finds the highest quality that fits the target.",
            },
          },
          {
            lead: { zh: "還是太大才縮小：", en: "Then shrinks if needed: " },
            text: {
              zh: "畫質降到下限還是太大，才會等比例縮小寬和高。",
              en: "Only if the lowest quality is still too large does it scale the width and height down.",
            },
          },
          {
            lead: { zh: "很大的照片會先縮小：", en: "Very large photos are scaled first: " },
            text: {
              zh: "長邊超過 5000 像素的照片，會先縮到 5000 像素，避免手機記憶體不夠。",
              en: "Photos with a long side over 5000 px are scaled to 5000 px first, so phones don't run out of memory.",
            },
          },
          {
            lead: { zh: "不用上傳：", en: "No upload: " },
            text: {
              zh: "照片在你的裝置上處理。少數情況裝置處理不了，會先問你要不要上傳，你可以選擇不要。",
              en: "Photos are processed on your device. If your device occasionally can't handle one, we ask before uploading, and you can say no.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "壓完要檢查兩件事", en: "Check two things afterwards" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "文字看不看得清楚：", en: "Is the text readable? " },
            text: {
              zh: "證明文件、表單的照片，字要能辨識，看不清楚的話對方可能沒辦法受理。",
              en: "Photos of documents and forms need legible text, or the other side may not be able to accept them.",
            },
          },
          {
            lead: { zh: "尺寸夠不夠：", en: "Is it big enough? " },
            text: {
              zh: "列表會顯示輸出的寬和高。網站有最低像素規定的話，上傳前先確認。",
              en: "The list shows the output width and height. Check them if the site has a minimum pixel size.",
            },
          },
        ],
      },
      { type: "heading", text: { zh: "常見問題", en: "Common questions" } },
      {
        type: "list",
        ordered: false,
        items: [
          {
            lead: { zh: "顯示「壓不到指定的大小」：", en: "\"Can't be compressed to that size\": " },
            text: {
              zh: "代表目標太小。工具最多縮小 6 次，長邊小於 200 像素就會停下來。請把目標大小調高，也確認網站寫的是 KB 還是 MB，兩者差 1000 倍。",
              en: "The target is too small. The tool shrinks the image up to 6 times and stops if the long side would drop below 200 px. Try a larger target, and check whether the site means KB or MB — they differ by 1,000 times.",
            },
          },
          {
            lead: { zh: "壓完變模糊：", en: "The result looks blurry: " },
            text: {
              zh: "目標越小，畫質越低。網站允許的話，選大一點的目標，例如 1MB 而不是 100KB。",
              en: "Smaller targets mean lower quality. If the site allows it, pick a larger target, such as 1MB instead of 100KB.",
            },
          },
          {
            lead: { zh: "一次要壓很多張：", en: "Lots of photos: " },
            text: {
              zh: "可以一次選多張，全部處理完按「全部下載」，會打包成一個 ZIP 檔。",
              en: "Select several at once. When they're done, click Download All to get them in one ZIP file.",
            },
          },
          {
            lead: { zh: "iPhone 的 HEIC 照片：", en: "iPhone HEIC photos: " },
            text: {
              zh: "也能直接壓，輸出一樣是 JPEG。",
              en: "These work too, and the output is JPEG as well.",
            },
          },
        ],
      },
      { type: "link", path: COMPRESS_PATH, text: { zh: "前往圖片壓縮工具", en: "Open the image compressor" } },
    ],
  },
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
              zh: "先擷取需要的片段，多數縣市的系統也建議這樣做。手機就能剪：iPhone 在「照片」App 打開影片，點「編輯」、拖動時間軸兩端、點「完成」，再選擇存成新的剪輯片段；Android 可以用 Google 相簿打開影片，點「編輯」、拖動剪輯控點，再點「儲存」（會另存一份副本）。這兩種做法都會留著原始影片；其他手機內建的相簿 App，按鈕名稱可能不同。",
              en: "cut out the part you need first. Most of these systems recommend this too. You can do it on your phone: on an iPhone, open the video in Photos, tap Edit, drag both ends of the timeline, tap Done, then choose to save it as a new clip. On Android, open the video in Google Photos, tap Edit, drag the trim handles, then tap Save (it saves a copy). Both keep the original video. Other phones' built-in gallery apps may use different button names.",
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
              zh: "檔案還是太大時，可以在「目標檔案大小」填 20MB（新北市建議）或 50MB（桃園市單檔上限）。工具會自動調整畫質，必要時降低解析度；壓完請先確認車牌還看得清楚，看不清楚就先剪短，不要再壓得更小。",
              en: "If the file is still too large, enter 20MB (New Taipei's recommendation) or 50MB (Taoyuan's per-file limit) in Target File Size. The tool adjusts the quality automatically and lowers the resolution if needed. Check that the license plate is still readable afterwards; if it isn't, trim the video first instead of compressing it further.",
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
      { type: "heading", text: { zh: "資料來源", en: "Sources" } },
      {
        type: "table",
        headers: [
          { zh: "來源", en: "Source" },
          { zh: "這篇用到的內容", en: "What we used" },
        ],
        rows: [
          [
            { text: { zh: "Apple：如何在 iPhone 上編輯影片", en: "Apple: How to edit videos on your iPhone" }, url: SOURCE_URL_APPLE_EDIT_VIDEO },
            { text: { zh: "在「照片」App 剪影片，存成新的剪輯片段時會保留原始影片", en: "Trimming in Photos; saving as a new clip keeps the original" } },
          ],
          [
            { text: { zh: "Google 相簿說明：編輯影片", en: "Google Photos Help: Edit videos" }, url: SOURCE_URL_GOOGLE_PHOTOS_EDIT_VIDEO },
            { text: { zh: "在 Android 上剪影片，儲存時會另存副本", en: "Trimming on Android; saving keeps a copy" } },
          ],
        ],
      },
      {
        type: "paragraph",
        text: {
          zh: "查證日期：2026 年 12 月 30 日（各縣市的限制是 12 月 18 日查證）。手機 App 的按鈕名稱可能會隨系統更新改變。",
          en: "Last checked: December 30, 2026 (city limits checked on December 18). Button names in phone apps may change with system updates.",
        },
      },
      // aws-v6.21.1：帶情境參數，工具頁自動套用檢舉情境，GA4 的 scenario_apply 也會記成 source = link
      { type: "link", path: DASHCAM_SCENARIO_LINK, text: { zh: "用檢舉情境打開影片工具", en: "Open the video tool with the traffic report preset" } },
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
