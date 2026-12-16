// 更新日誌的資料。每次發版，在陣列「最前面」加一筆（由新到舊排列）。
// version：對應 GitHub 的 aws-v* tag；沒有發新版本的更新（例如主機設定）填 null。

export type ChangelogCategory = "feature" | "improvement" | "infra";

export interface ChangelogEntry {
  date: string;
  category: ChangelogCategory;
  version: string | null;
  title: { zh: string; en: string };
  description: { zh: string; en: string };
}

export const changelogCategories: Record<ChangelogCategory, { zh: string; en: string; className: string }> = {
  feature: { zh: "新功能", en: "New", className: "bg-indigo-50 text-indigo-700 border-indigo-100" },
  improvement: { zh: "改善", en: "Improved", className: "bg-emerald-50 text-emerald-700 border-emerald-100" },
  infra: { zh: "幕後改善", en: "Behind the scenes", className: "bg-slate-100 text-slate-600 border-slate-200" },
};

export const changelogEntries: ChangelogEntry[] = [
  {
    date: "2026/12/16",
    category: "infra",
    version: "aws-v6.2.0",
    title: { zh: "加入網站流量統計，更新隱私權政策", en: "Added traffic statistics; updated privacy policy" },
    description: {
      zh: "使用 Google Analytics 統計哪些工具最常被使用，作為改善網站的依據。上傳的檔案不會傳給 Google；收集哪些資料、怎麼拒絕統計，都寫在隱私權政策。",
      en: "We now use Google Analytics to see which tools are used most, to guide improvements. Uploaded files are never sent to Google. What is collected and how to opt out are explained in the privacy policy.",
    },
  },
  {
    date: "2026/12/15",
    category: "improvement",
    version: "aws-v6.1.0",
    title: { zh: "搜尋引擎與分享預覽優化", en: "Better search results and link previews" },
    description: {
      zh: "每一頁都有自己的標題與描述，分享到 LINE、Facebook 時會顯示預覽卡片；新增 sitemap 與 robots.txt，不存在的網址會正確回應「找不到頁面」。",
      en: "Every page now has its own title and description, and links shared on LINE or Facebook show a preview card. Added a sitemap and robots.txt, and pages that don't exist now correctly return \"not found\".",
    },
  },
  {
    date: "2026/12/15",
    category: "improvement",
    version: "aws-v6.0.1",
    title: { zh: "網頁載入更快，修正部分頁面的中英文", en: "Faster page loads and translation fixes" },
    description: {
      zh: "網頁的程式和樣式檔會存在瀏覽器裡，再次造訪時不用重新下載；轉檔結果和打包下載不會被快取，確保只有你拿得到。另外修正工具頁的「首頁」連結與 404 頁面在中文模式下顯示英文的問題。",
      en: "Scripts and styles are now cached in your browser, so return visits don't download them again; converted files and ZIP downloads are never cached. Also fixed the Home link on tool pages and the 404 page showing English in Chinese mode.",
    },
  },
  {
    date: "2026/12/14",
    category: "feature",
    version: "aws-v6",
    title: { zh: "新增更新日誌頁", en: "Added this changelog" },
    description: {
      zh: "新增這個頁面，記錄網站每一次的更新。",
      en: "Added this page to record every update to the site.",
    },
  },
  {
    date: "2026/12/14",
    category: "feature",
    version: "aws-v5",
    title: { zh: "新增聯絡頁，更新隱私權政策與免責聲明", en: "New contact page; updated privacy policy and disclaimer" },
    description: {
      zh: "新增專屬信箱 hello@studioerinn.com。隱私權政策寫清楚檔案保存時間（最長約 90 分鐘）、伺服器紀錄（14 天）和使用的第三方服務；免責聲明補上使用限制與著作權說明。",
      en: "Added a dedicated email address, hello@studioerinn.com. The privacy policy now states how long files are kept (about 90 minutes at most), how long server logs are kept (14 days), and which third-party services are used. The disclaimer now covers usage limits and copyright.",
    },
  },
  {
    date: "2026/12/14",
    category: "improvement",
    version: "aws-v4",
    title: { zh: "啟用網域 studioerinn.com，網站改名「愛爾琳冒險者工坊」", en: "Moved to studioerinn.com" },
    description: {
      zh: "網站改用自有網域，舊網址都會自動轉到 https://studioerinn.com。",
      en: "The site now uses its own domain. Old addresses automatically redirect to https://studioerinn.com.",
    },
  },
  {
    date: "2026/12/07",
    category: "infra",
    version: null,
    title: { zh: "加入主機監控與警報", en: "Server monitoring and alerts" },
    description: {
      zh: "硬碟、記憶體或 CPU 異常時會自動發通知，能更早發現問題。",
      en: "Notifications are sent automatically when disk, memory, or CPU usage is abnormal, so problems are caught earlier.",
    },
  },
  {
    date: "2026/12/03",
    category: "infra",
    version: "aws-v3",
    title: { zh: "自動測試與建置", en: "Automated testing and builds" },
    description: {
      zh: "每次發布前自動執行測試，通過才會建置新版本，降低改壞的風險。",
      en: "Tests now run automatically before every release, and a new version is built only if they pass, reducing the risk of breaking changes.",
    },
  },
  {
    date: "2026/12/03",
    category: "improvement",
    version: "aws-v2",
    title: { zh: "錯誤訊息更清楚", en: "Clearer error messages" },
    description: {
      zh: "轉檔失敗時顯示具體原因；選擇 WebM 時，上傳前就先檢查影片長度，超過 60 秒會直接提示。",
      en: "Failed conversions now show the specific reason. When WebM is selected, the video length is checked before uploading, and you are notified right away if it exceeds 60 seconds.",
    },
  },
  {
    date: "2026/12/02",
    category: "feature",
    version: "aws-v1",
    title: { zh: "StudioErinn 正式上線", en: "StudioErinn launched" },
    description: {
      zh: "圖片壓縮、音樂轉檔、影片轉檔 3 個工具上線，全站使用 HTTPS 加密連線。",
      en: "Launched with three tools — image compression, music conversion, and video conversion — served entirely over HTTPS.",
    },
  },
];
