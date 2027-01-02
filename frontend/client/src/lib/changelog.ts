// 更新日誌的資料：changelogEntries 陣列裡的每一筆都會顯示在 /changelog 頁面（由新到舊排列）。
//
// ⚠️ 規則：只記「使用者看得到、用起來感覺得到」的改變（新功能、改善、修正）。
// 內部改動（監控、CI、流量統計、SEO 設定、重構…）不寫在這裡，記在 Notion 開發紀錄和心路歷程。
// 所以不是每次發版都要加一筆，版號跳號是正常的。
// 這些註解不會出現在網頁上；只有陣列裡的資料會顯示。
//
// version：對應 GitHub 的 aws-v* tag。

export type ChangelogCategory = "feature" | "improvement";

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
};

export const changelogEntries: ChangelogEntry[] = [
  {
    date: "2027/01/02",
    category: "feature",
    version: "aws-v6.25.0",
    title: { zh: "學習歷程、申請入學：新文章與情境", en: "Learning portfolio and university application: new guide and presets" },
    description: {
      zh: "新增一篇文章，整理高中上傳學習歷程（文件 4MB、影片 10MB）和大學申請入學備審 PDF（每一大項 5MB）的規定與壓縮方法。PDF 壓縮、JPG 轉 PDF、影片壓縮也新增學習歷程和申請入學的情境，一鍵套用大小。",
      en: "A new guide covers Taiwan's learning portfolio limits (4MB documents, 10MB videos) and university application review PDFs (5MB per section), and how to get files under them. Compress PDF, JPG to PDF and the video tool also get learning portfolio and university application presets that set the size for you.",
    },
  },
  {
    date: "2027/01/01",
    category: "feature",
    version: "aws-v6.24.0",
    title: { zh: "PDF 壓縮可以壓到指定大小", en: "Compress PDF: target file size" },
    description: {
      zh: "PDF 壓縮新增「目標檔案大小」，例如填 5MB 就會壓到 5MB 以內，選的壓縮程度變成畫質上限。為了讓字還看得清楚，壓不到時會直接告訴你，不會給你太糊的檔案。也新增租屋補助（5MB）、ibon（15MB）、FamiPort（20MB）三個情境。",
      en: "Compress PDF now has a Target File Size: enter 5MB and the PDF is compressed to 5MB or less, with the chosen level as the quality limit. To keep text readable, you're told when a target can't be reached instead of getting a blurry file. New presets for Taiwan's rent subsidy (5MB), ibon (15MB) and FamiPort (20MB).",
    },
  },
  {
    date: "2027/01/01",
    category: "feature",
    version: "aws-v6.24.0",
    title: { zh: "超商雲端列印：新文章與 ibon、FamiPort 情境", en: "Convenience store printing: new guide and ibon, FamiPort presets" },
    description: {
      zh: "新增 ibon、全家雲端列印的檔案準備教學，整理兩家官方的檔案數量、大小、格式限制。JPG 轉 PDF 新增 ibon（15MB）和 FamiPort（20MB）兩個情境，一鍵把照片合成 A4 PDF。",
      en: "A new guide covers preparing files for ibon and FamiPort cloud printing, with both services' official limits on files, size and formats. JPG to PDF has two new presets, ibon (15MB) and FamiPort (20MB), to combine photos into one A4 PDF in one tap.",
    },
  },
  {
    date: "2027/01/01",
    category: "feature",
    version: "aws-v6.23.0",
    title: { zh: "新增 PDF 壓縮教學文章", en: "New guide: compressing a PDF" },
    description: {
      zh: "新增 PDF 壓縮的教學文章：三種壓縮程度怎麼選、壓縮後什麼會變、為什麼有些 PDF 壓不小，以及壓完還是太大時怎麼辦。PDF 壓縮頁的常見問題和租屋補助文章都可以連到這篇。",
      en: "A new guide to compressing PDFs: choosing a level, what changes, why some PDFs won't shrink, and what to do if the file is still too large. The Compress PDF FAQ and the rent subsidy guide now link to it.",
    },
  },
  {
    date: "2027/01/01",
    category: "feature",
    version: "aws-v6.22.0",
    title: { zh: "租屋補助上傳文件：新文章與 JPG 轉 PDF 情境", en: "Rent subsidy uploads: new guide and JPG to PDF preset" },
    description: {
      zh: "新增租屋補助上傳文件的教學文章，整理官方的 5MB 限制與出處。JPG 轉 PDF 新增「租屋補助」情境，一鍵套用 A4 和 5MB；填了目標檔案大小、頁數太多時，會提醒小字可能變模糊，並建議分成幾個 PDF 上傳。",
      en: "A new guide covers uploading documents for Taiwan's rent subsidy, with the official 5MB limit and sources. JPG to PDF has a new rent subsidy preset that applies A4 and 5MB in one tap. When a target size is set and there are many pages, it now warns that small text may blur and suggests how many PDFs to split into.",
    },
  },
  {
    date: "2026/12/30",
    category: "improvement",
    version: "aws-v6.21.1",
    title: { zh: "交通檢舉影片文章：補上手機剪片段的方法", en: "Traffic report guide: how to trim on your phone" },
    description: {
      zh: "交通違規檢舉影片的文章補上用 iPhone、Android 手機剪出需要片段的方法，以及檔案還是太大時怎麼用「目標檔案大小」。文章最後的按鈕會直接套用檢舉情境打開影片工具。",
      en: "The traffic report video guide now explains how to trim the clip you need on an iPhone or Android phone, and how to use Target File Size if the file is still too large. The button at the end opens the video tool with the traffic report preset applied.",
    },
  },
  {
    date: "2026/12/29",
    category: "feature",
    version: "aws-v6.21.0",
    title: { zh: "新增 PDF 壓縮", en: "New: Compress PDF" },
    description: {
      zh: "新的 PDF 壓縮工具：重新壓縮 PDF 裡的照片和掃描頁，讓檔案變小，可以選高畫質、標準、最小。文字不動，壓縮後還能選取。PDF 在你的裝置上處理，不用上傳。",
      en: "A new Compress PDF tool recompresses the photos and scanned pages inside a PDF to make it smaller, at High quality, Standard, or Smallest. Text is left as it is and can still be selected. The PDF is processed on your device, with no upload.",
    },
  },
  {
    date: "2026/12/29",
    category: "feature",
    version: "aws-v6.20.0",
    title: { zh: "新增工具指南：PDF 轉 JPG", en: "New guide: PDF to JPG" },
    description: {
      zh: "部落格新增一篇工具指南，教你把 PDF 的每一頁轉成 JPG，說明 150 和 300 dpi 怎麼選、怎麼只轉其中幾頁、有密碼的 PDF 怎麼辦，以及在 iPhone 上怎麼存到照片。PDF 轉 JPG 的常見問題和 JPG 轉 PDF 指南都加上了這篇的連結。",
      en: "A new guide on the blog shows how to turn every page of a PDF into a JPG: choosing 150 or 300 dpi, converting only some pages, password-protected PDFs, and saving to Photos on iPhone. The PDF to JPG FAQ and the JPG to PDF guide now link to it.",
    },
  },
  {
    date: "2026/12/28",
    category: "improvement",
    version: "aws-v6.19.0",
    title: { zh: "PDF 轉 JPG：可以指定要轉哪幾頁", en: "PDF to JPG: choose which pages to convert" },
    description: {
      zh: "PDF 轉 JPG 新增「指定頁碼」，例如填「1-3, 8」只轉這幾頁，只要一頁時不用轉完整份。超過 200 頁的 PDF 也能分次轉，例如第二次填 201-300。",
      en: "PDF to JPG now lets you choose pages, such as 1-3, 8, so you don't have to convert the whole file for one page. PDFs over 200 pages can be converted in batches, for example 201-300 the second time.",
    },
  },
  {
    date: "2026/12/28",
    category: "feature",
    version: "aws-v6.18.0",
    title: { zh: "新增工具：PDF 轉 JPG", en: "New tool: PDF to JPG" },
    description: {
      zh: "新增 PDF 轉 JPG：把 PDF 的每一頁存成一張 JPG，可以選 150 dpi（螢幕、傳 LINE）或 300 dpi（列印），有密碼的 PDF 輸入密碼也能轉，一次最多 200 頁。PDF 在你的裝置上處理，不用上傳；多頁會打包成 ZIP，iPhone 可以直接存到照片。",
      en: "New PDF to JPG tool: save every page of a PDF as a JPG at 150 dpi (screens, messaging) or 300 dpi (printing). Password-protected PDFs work once you enter the password, up to 200 pages at a time. The PDF is processed on your device with no upload; multiple pages download as a ZIP, and on iPhone you can save them straight to Photos.",
    },
  },
  {
    date: "2026/12/28",
    category: "feature",
    version: "aws-v6.17.0",
    title: { zh: "新增工具指南：PDF 合併", en: "New guide: Merge PDF" },
    description: {
      zh: "部落格新增一篇工具指南，教你把多個 PDF 照順序合成一個檔案，也說明哪些 PDF 加不進去、合併後什麼會變，以及在 iPhone 上怎麼存檔。PDF 合併的常見問題加上了這篇指南的連結；影片轉 MP3 的常見問題也加上 MP4 轉 MP3 指南的連結。",
      en: "A new guide on the blog shows how to merge several PDFs in order into one file, which PDFs can't be added, what changes after merging, and how to save on iPhone. The Merge PDF FAQ now links to the guide, and the Video to MP3 FAQ now links to the MP4 to MP3 guide.",
    },
  },
  {
    date: "2026/12/27",
    category: "improvement",
    version: "aws-v6.16.1",
    title: { zh: "JPG 轉 PDF：iPhone 大檔下載、處理卡住、PDF 變小", en: "JPG to PDF: large downloads on iPhone, no more stalls, smaller PDFs" },
    description: {
      zh: "在 iPhone、iPad 上，超過 50MB 的 PDF 按「下載 PDF」會直接問你要不要下載，不會再打開預覽後顯示錯誤（PDF 合併也一樣）。照片處理超過 60 秒沒有完成時，會顯示原因，不會一直停在「處理中」。選「標準」以下的品質或填了目標大小時，照片的長邊最多 3508 像素（A4 用 300 dpi 列印的大小），PDF 會小很多；「原畫質」不變。",
      en: "On iPhone and iPad, Download PDF for files over 50MB now asks whether to download instead of opening a preview that fails (Merge PDF too). If a photo takes over 60 seconds to process, you'll see why instead of waiting on Processing forever. With Standard or lower quality, or a target size, photos are capped at 3508 pixels on the long side (A4 at 300 dpi), making PDFs much smaller. Original quality is unchanged.",
    },
  },
  {
    date: "2026/12/27",
    category: "feature",
    version: "aws-v6.16.0",
    title: { zh: "新工具：PDF 合併", en: "New tool: Merge PDF" },
    description: {
      zh: "新增 PDF 合併：把多個 PDF 照你排的順序合成一個檔案，頁面原封不動、不重新壓縮，一次最多 20 個、合計 200MB。PDF 在你的裝置上處理，不用上傳。要密碼才能打開的 PDF，以及製作的人設定不允許組合頁面的 PDF，目前不能合併。",
      en: "New Merge PDF tool: combine several PDFs into one file in the order you choose, with pages copied as they are and no recompression — up to 20 files and 200MB at a time. PDFs are processed on your device, with no upload. PDFs that need a password to open, or whose author doesn't allow page assembly, can't be merged yet.",
    },
  },
  {
    date: "2026/12/27",
    category: "feature",
    version: "aws-v6.15.0",
    title: { zh: "新增工具指南：JPG 轉 PDF", en: "New guide: JPG to PDF" },
    description: {
      zh: "部落格新增一篇工具指南，教你把多張照片照順序合成一個 PDF，也說明紙張選 A4 還是跟圖片一樣大、怎麼壓到網站規定的大小，以及 iPhone 的 HEIC 照片怎麼用。JPG 轉 PDF 的「拍照文件合成 PDF」情境卡和常見問題，也加上了這篇指南的連結。",
      en: "A new guide on the blog shows how to combine photos in order into one PDF, whether to choose A4 or image-sized pages, how to fit a site's size limit, and how to use iPhone HEIC photos. The \"Turn document photos into one PDF\" card and the FAQ in JPG to PDF now link to the guide.",
    },
  },
  {
    date: "2026/12/26",
    category: "improvement",
    version: "aws-v6.14.2",
    title: { zh: "iPhone 下載大檔案修正", en: "Fixed downloading large files on iPhone" },
    description: {
      zh: "在 iPhone 上用影片轉 MP3、JPG 轉 PDF，檔案超過 50 MB 時按下載沒有反應，現在會改成直接下載。50 MB 以下一樣打開分享選單。",
      en: "On iPhone, tapping Download in Video to MP3 or JPG to PDF did nothing when the file was over 50 MB. These files now download directly. Files up to 50 MB still open the share menu.",
    },
  },
  {
    date: "2026/12/26",
    category: "improvement",
    version: "aws-v6.14.1",
    title: { zh: "修正 iPhone 影片轉 MP3 按下載沒反應；影片太大時先提醒", en: "Fixed Video to MP3 downloads on iPhone; earlier warning for large videos" },
    description: {
      zh: "在 iPhone 上用影片轉 MP3，轉好後按「下載」會打開分享選單，可以選「儲存到檔案」。影片工具選了超過上限的影片時，會馬上告訴你上限和這個檔案多大，不會先上傳。",
      en: "On iPhone, tapping Download in Video to MP3 now opens the share sheet, where you can choose Save to Files. In the video tool, picking a video over the size limit now shows the limit and the file's size right away, before anything is uploaded.",
    },
  },
  {
    date: "2026/12/25",
    category: "feature",
    version: "aws-v6.13.0",
    title: { zh: "新增工具指南：MP4 轉 MP3", en: "New guide: MP4 to MP3" },
    description: {
      zh: "部落格新增一篇工具指南，教你把影片的聲音存成 MP3 或 M4A，也整理了兩種格式和音質要怎麼選、上架 Podcast 時要注意的事。按文章裡的連結，會打開影片轉 MP3 並選好格式。影片轉 MP3 的常見問題補上：需要上傳處理的影片最長 2 小時。",
      en: "A new guide on the blog shows how to save a video's sound as MP3 or M4A, how to choose between the two formats and the quality, and what to check before publishing a podcast. Links in the guide open Video to MP3 with the format already selected. The Video to MP3 FAQ now notes that videos needing upload can be up to 2 hours long.",
    },
  },
  {
    date: "2026/12/25",
    category: "feature",
    version: "aws-v6.12.0",
    title: { zh: "新工具：影片轉 MP3；影片可以做成 GIF", en: "New tool: Video to MP3; turn videos into GIFs" },
    description: {
      zh: "把影片的聲音存成 MP3 或 M4A，可以選音質，在你的裝置上處理，影片不用上傳；手機拍的影片轉 M4A 不重新壓縮，音質不變。少數瀏覽器做不到時，會先問你要不要上傳處理。影片工具新增 GIF：填開始秒數和長度（最多 10 秒），就能把一小段做成會動的圖片。",
      en: "Save the sound from a video as MP3 or M4A at the quality you choose. It's processed on your device, so the video isn't uploaded, and phone videos convert to M4A without recompressing. If your browser can't do it, we ask before uploading. The video tool can now make GIFs: enter a start time and a length (up to 10 seconds) to turn a short clip into an animated image.",
    },
  },
  {
    date: "2026/12/24",
    category: "improvement",
    version: "aws-v6.11.2",
    title: { zh: "JPG 轉 PDF 指定大小時畫質更好；更新日誌收合舊紀錄", en: "Better quality for sized PDFs; older changelog entries collapsed" },
    description: {
      zh: "JPG 轉 PDF 填了目標大小時，文件、截圖這類簡單頁面用不完的空間，會再分給照片頁，照片更清楚，仍然不會超過目標。顯示不出縮圖的圖片改顯示圖示，不再出現破圖。更新日誌只直接顯示最新 5 筆，較早的依版本收在下方。",
      en: "When you set a target size in JPG to PDF, space left over by simple pages like documents and screenshots now goes to the photo pages, so photos look sharper and the PDF still stays under the target. Images that can't be previewed now show an icon instead of a broken thumbnail. The changelog shows the latest 5 updates, with earlier ones grouped by version below.",
    },
  },
  {
    date: "2026/12/24",
    category: "improvement",
    version: "aws-v6.11.1",
    title: { zh: "JPG 轉 PDF：原畫質、旋轉、貼上截圖", en: "JPG to PDF: original quality, rotate, and paste" },
    description: {
      zh: "品質新增「原畫質」：JPG、PNG 原封不動放進 PDF，畫質跟原圖一樣。每張圖片旁邊多了旋轉鈕，方向不對的照片可以轉正，旋轉不會讓畫質變差。在電腦上也可以按 Ctrl+V 直接貼上剛截的圖。",
      en: "New Original quality option: JPG and PNG files go into the PDF as they are, with no loss in quality. Each image now has a rotate button to fix sideways photos without losing quality. On a computer, you can also paste a screenshot with Ctrl+V.",
    },
  },
  {
    date: "2026/12/24",
    category: "feature",
    version: "aws-v6.11.0",
    title: { zh: "新工具：JPG 轉 PDF", en: "New tool: JPG to PDF" },
    description: {
      zh: "把多張 JPG、PNG、HEIC 照片照順序合成一個 PDF：可以調整順序、選 A4 或跟圖片一樣大，也能把整份 PDF 壓到指定大小以下。直拍的照片會自動轉正。照片和 PDF 都在你的裝置上處理，不會上傳。圖片頁的 PNG 減色也改在背景處理，大張圖減色時畫面不會卡住。",
      en: "Combine JPG, PNG, and HEIC photos into one PDF in the order you choose. Pick A4 or the original image size, and even shrink the whole PDF under a target size. Portrait photos are rotated upright. Your photos and the PDF stay on your device. Reducing PNG colors on the image tool now runs in the background, so the page stays responsive with large images.",
    },
  },
  {
    date: "2026/12/23",
    category: "improvement",
    version: "aws-v6.10.2",
    title: { zh: "圖片工具的常見問題連到「照片太大無法上傳」指南", en: "Image tool FAQ now links to the \"photo too large\" guide" },
    description: {
      zh: "圖片工具常見問題「怎麼把照片壓到 5MB 或 600KB 以下？」補上操作順序，並加上連結，可以直接看完整的指南。",
      en: "The image tool FAQ \"How do I get a photo under 5MB or 600KB?\" now explains the steps in order and links to the full guide.",
    },
  },
  {
    date: "2026/12/23",
    category: "improvement",
    version: "aws-v6.10.1",
    title: { zh: "常見情境補上官方來源，並標明哪些是本站建議", en: "Common scenarios now cite official sources and mark our suggestions" },
    description: {
      zh: "圖片、音樂、影片工具的常見情境，補上 Gmail、Discord、Apple、Google、Microsoft、MDN 等官方說明的連結。卡片裡的格式和數字如果是本站的建議、不是平台規定，「注意事項與來源」裡會寫清楚。查不到官方說明的說法已經拿掉。",
      en: "Common scenarios in the image, audio and video tools now link to official help pages from Gmail, Discord, Apple, Google, Microsoft and MDN. When a format or number is our suggestion rather than a platform rule, the Notes & sources section says so. Claims we couldn't confirm from an official source have been removed.",
    },
  },
  {
    date: "2026/12/23",
    category: "feature",
    version: "aws-v6.10.0",
    title: { zh: "新增兩篇工具指南：照片太大無法上傳、iPhone 照片 HEIC 轉 JPG", en: "Two new guides: photos too large to upload, and iPhone HEIC to JPG" },
    description: {
      zh: "部落格新增兩篇工具指南，整理 Gmail、Discord、LINE 官方帳號的上傳限制並附上官方來源。按文章裡的連結就會打開圖片工具並填好設定，例如直接壓到 500KB 以下，或把 HEIC 轉成 JPG。圖片工具拿掉了護照與健保卡照片的情境。",
      en: "Two new guides on the blog cover upload limits on Gmail, Discord and LINE Official Accounts, with official sources. Links in each guide open the image tool with the settings filled in — for example, compressing to under 500KB or converting HEIC to JPG. The passport and NHI card photo scenarios have been removed from the image tool.",
    },
  },
  {
    date: "2026/12/22",
    category: "improvement",
    version: "aws-v6.9.0",
    title: { zh: "iPhone 的 HEIC 照片在 Chrome 也不用上傳；PNG 可以真的壓小", en: "HEIC photos no longer need uploading in Chrome; PNG files can now get smaller" },
    description: {
      zh: "以前只有 Safari 能在裝置上打開 HEIC 照片，現在 Chrome、Edge、Firefox 也可以，照片不會傳到我們的伺服器。PNG 除了「高畫質（無損）」，現在也能選「標準」「較小」「最小」，減少顏色數量，截圖、圖示的檔案通常可以小一半以上。",
      en: "HEIC photos used to open on your device only in Safari. Now Chrome, Edge, and Firefox can open them too, without uploading to our server. PNG now offers Standard, Smaller, and Smallest in addition to High (lossless). They reduce the number of colors, which usually cuts screenshots and icons to less than half the size.",
    },
  },
  {
    date: "2026/12/21",
    category: "improvement",
    version: "aws-v6.8.1",
    title: { zh: "修正 Safari 私密瀏覽時，部分圖片被誤判為太大", en: "Fixed some images being flagged as too large in Safari Private Browsing" },
    description: {
      zh: "在 iPhone 或 Mac 的 Safari 私密瀏覽中，一般大小的圖片有時會顯示「這張圖片太大，要上傳才能處理」。現在可以直接在裝置上處理了。",
      en: "In Safari Private Browsing on iPhone or Mac, normal-sized images were sometimes reported as too large and needing an upload. They are now processed on your device as expected.",
    },
  },
  {
    date: "2026/12/21",
    category: "improvement",
    version: "aws-v6.8.0",
    title: { zh: "品質改成 4 個選項，檔案變大時會告訴你原因", en: "Quality is now 4 simple choices, with a note when files get bigger" },
    description: {
      zh: "圖片和影片的品質不用再拉滑桿猜數字，改成「高畫質、標準、較小、最小」四個選項，不確定就選標準。轉完的檔案比原檔大時，會說明原因和改善方法，例如照片轉 PNG 通常會變大。影片頁的 Discord、蝦皮情境，套用後會直接壓到平台的大小限制以內。",
      en: "Image and video quality is no longer a slider with numbers to guess. Choose High, Standard, Smaller, or Smallest — Standard if you're not sure. If a converted file is larger than the original, you'll see why and what to try instead, such as photos getting bigger as PNG. On the video tool, the Discord and Shopee scenarios now compress videos under each platform's size limit.",
    },
  },
  {
    date: "2026/12/20",
    category: "feature",
    version: "aws-v6.7.0",
    title: { zh: "影片可以壓到指定大小，音樂可以直接選 kbps", en: "Compress videos to a target size, and choose kbps for music" },
    description: {
      zh: "影片頁新增「目標檔案大小」：填入 20，就會自動壓到 20 MB 以內，需要縮小解析度時也會告訴你。音樂頁的音質改成選單，從 96 到 320 kbps，常見問題也說明該怎麼選。iPhone 的 HDR 影片轉成 MP4 後，有更多裝置可以播放。另外依網友回報，數字填錯會直接提示，影片格式各有說明，次數與長度限制也寫在工具頁上。謝謝仔細測試的網友。",
      en: "The video tool has a new Target File Size option: enter 20 and the video is compressed to under 20 MB, and you're told if the resolution had to be lowered. Music quality is now a simple menu from 96 to 320 kbps, with a guide in the FAQ. iPhone HDR videos converted to MP4 now play on more devices. Based on user feedback, invalid numbers are flagged right away, each video format has its own description, and limits are listed on the tool pages. Thank you to everyone who tested and reported issues.",
    },
  },
  {
    date: "2026/12/20",
    category: "feature",
    version: "aws-v6.6.0",
    title: { zh: "圖片不用上傳，直接在你的裝置上處理", en: "Images are now processed on your device, not uploaded" },
    description: {
      zh: "壓縮、縮小和轉檔都在你的手機或電腦上完成，照片不會傳到我們的伺服器，也沒有每小時次數的限制。少數瀏覽器處理不了的照片（例如在 Chrome 開 HEIC），會先問你要不要上傳。輸出格式的預設值也改成幾乎所有網站都能用的 JPEG。",
      en: "Compressing, resizing, and converting images now happen on your phone or computer. Photos don't reach our server, and there is no hourly limit. If your browser can't process a photo (such as HEIC in Chrome), we ask before uploading. The default output is now JPEG, which works almost everywhere.",
    },
  },
  {
    date: "2026/12/20",
    category: "improvement",
    version: "aws-v6.5.3",
    title: { zh: "打開就能找到工具、直接上傳", en: "Find the tool and upload right away" },
    description: {
      zh: "用手機打開首頁，第一個畫面就能看到三個工具；工具頁的上傳框也移到最上面，常見情境改放在下方。說明改成白話，上傳框下面直接寫出檔案什麼時候會刪除。",
      en: "On phones, all three tools now show on the first screen. On each tool page, the upload area is at the top and common scenarios come after it. Descriptions use plain language, and the upload area tells you when your files are deleted.",
    },
  },
  {
    date: "2026/12/19",
    category: "improvement",
    version: "aws-v6.5.1",
    title: { zh: "音樂、影片可以一次處理多個檔案了", en: "Process All now works for multiple audio and video files" },
    description: {
      zh: "修正音樂、影片頁按「全部處理」時，第 3 個檔案起會失敗的問題。現在會一個接一個處理，還沒輪到的檔案會顯示「等待中」。",
      en: "Fixed Process All on the music and video tools, where the third file onward would fail. Files are now processed one after another, and those still in line show as Pending.",
    },
  },
  {
    date: "2026/12/19",
    category: "feature",
    version: "aws-v6.5.0",
    title: { zh: "圖片可以壓到指定大小，並修正直拍照片的方向", en: "Compress images to a target size, and fixed sideways portrait photos" },
    description: {
      zh: "圖片頁新增「目標檔案大小」：填入 5 MB 或 600 KB 這類上限，就會自動壓到以內。單檔上限從 5MB 提高到 20MB。也修正了手機直拍的照片轉檔後變成橫的，以及一次處理多張圖片時，後面幾張會失敗的問題。",
      en: "The image tool now has a Target File Size option: enter a limit such as 5 MB or 600 KB and the image is compressed to fit. The per-file limit is up from 5MB to 20MB. Also fixed portrait phone photos coming out sideways, and later images failing when processing many at once.",
    },
  },
  {
    date: "2026/12/18",
    category: "feature",
    version: "aws-v6.4.0",
    title: { zh: "新增部落格，整理各縣市檢舉影片的上傳限制", en: "New blog, with a guide to traffic report upload limits" },
    description: {
      zh: "部落格上線，第一批文章是 StudioErinn 的故事，以及 7 個縣市交通違規檢舉系統的檔案大小與格式整理。也修正了影片頁情境卡片上過時的檔案上限。",
      en: "The blog is live, starting with the story behind StudioErinn and a guide to file size and format limits for traffic reports in seven cities in Taiwan. Outdated file limits in a video scenario were also corrected.",
    },
  },
  {
    date: "2026/12/17",
    category: "feature",
    version: "aws-v6.3.0",
    title: { zh: "新增常見情境與一鍵套用設定、常見問題", en: "Added common scenarios with one-click settings, plus an FAQ" },
    description: {
      zh: "圖片、音樂、影片三個工具頁加上常見情境，例如護照照片、FLAC 放進 Apple 音樂、行車紀錄器影片檢舉交通違規；按「套用」就會自動調好設定。規定的數字都附上官方來源。頁面最下方也加上常見問題。",
      en: "The image, music and video tools now list common scenarios — such as passport photos, getting FLAC into Apple Music, and dashcam footage for traffic reports. Click Apply to fill in the settings automatically. Official sources are linked for every requirement. Each tool page also has an FAQ at the bottom.",
    },
  },
  {
    date: "2026/12/15",
    category: "improvement",
    version: "aws-v6.0.1",
    title: { zh: "網頁載入更快，修正部分頁面的中英文", en: "Faster page loads and translation fixes" },
    description: {
      zh: "再次造訪時，網頁開得更快。另外修正工具頁的「首頁」連結與 404 頁面在中文模式下顯示英文的問題。",
      en: "Pages now open faster on return visits. Also fixed the Home link on tool pages and the 404 page showing English in Chinese mode.",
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
    title: { zh: "網站改名「愛爾琳冒險者工坊」，網址改為 studioerinn.com", en: "New name and a new address: studioerinn.com" },
    description: {
      zh: "網站有了自己的名字和網址。舊網址都會自動轉到 https://studioerinn.com，原本的書籤也能繼續使用。",
      en: "The site now has its own name and domain. Old addresses redirect to https://studioerinn.com automatically, so existing bookmarks still work.",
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
