import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";

const CONTACT_EMAIL = "hello@studioerinn.com";
const GA_OPT_OUT_URL = "https://tools.google.com/dlpage/gaoptout";

// 第一節：要跟程式的實際行為一致（圖片：lib/localImage.ts；JPG 轉 PDF：lib/imagesToPdf.ts；PDF 合併：lib/pdfMerge.ts；
// PDF 轉 JPG：lib/pdfToJpg.ts；PDF 壓縮：lib/pdfCompress.ts；
// 影片轉 MP3：lib/videoToAudio.ts；上傳的檔案：後端 utils/fileCleanup.js）
const FILES_TEXT = {
  heading: { zh: "一、你的檔案", en: "1. Your files" },
  images: {
    zh: "圖片：直接在你的瀏覽器裡處理，不會上傳到我們的伺服器，iPhone 的 HEIC 照片也一樣。少數裝置處理不了的情況（例如圖片太大、瀏覽器太舊），會先詢問你；你按下「上傳處理」後，那張圖片才會上傳。",
    en: "Images are processed in your browser and are not uploaded to our server, including iPhone HEIC photos. If your device can't process one (for example, the image is too large or the browser is outdated), we ask you first, and it is uploaded only after you choose to upload it.",
  },
  // aws-v6.11.0：JPG 轉 PDF 處理不了時只會顯示失敗，不會詢問上傳
  pdf: {
    zh: "JPG 轉 PDF：照片的處理與 PDF 的產生都在你的瀏覽器裡完成，照片和 PDF 都不會上傳到我們的伺服器。",
    en: "JPG to PDF: your photos are processed and the PDF is created entirely in your browser. Neither the photos nor the PDF are uploaded to our server.",
  },
  // aws-v6.16.0：PDF 合併完全在瀏覽器處理，打不開的檔案只會顯示原因，不會上傳
  pdfMerge: {
    zh: "PDF 合併：檢查與合併 PDF 都在你的瀏覽器裡完成，你選的 PDF 和合併後的檔案都不會上傳到我們的伺服器。",
    en: "Merge PDF: your PDFs are checked and merged entirely in your browser. Neither the PDFs you choose nor the merged file are uploaded to our server.",
  },
  // aws-v6.18.0：PDF 轉 JPG 完全在瀏覽器處理；密碼只交給瀏覽器裡的 PDF.js，不送出、不保存
  pdfToJpg: {
    zh: "PDF 轉 JPG：打開 PDF、把每一頁轉成圖片都在你的瀏覽器裡完成，PDF 和轉好的圖片都不會上傳到我們的伺服器。有密碼的 PDF，你輸入的密碼只用來在瀏覽器裡打開檔案，不會上傳，也不會保存。",
    en: "PDF to JPG: the PDF is opened and each page is turned into an image entirely in your browser. Neither the PDF nor the images are uploaded to our server. For password-protected PDFs, the password you enter is only used to open the file in your browser. It isn't uploaded or saved.",
  },
  // aws-v6.21.0：PDF 壓縮完全在瀏覽器處理，處理不了只顯示原因，不會上傳
  pdfCompress: {
    zh: "PDF 壓縮：檢查與壓縮 PDF 都在你的瀏覽器裡完成，你選的 PDF 和壓縮後的檔案都不會上傳到我們的伺服器。",
    en: "Compress PDF: your PDF is checked and compressed entirely in your browser. Neither the PDF you choose nor the compressed file is uploaded to our server.",
  },
  // aws-v6.12.0：影片轉 MP3 做不到時先問使用者才上傳（POST /audio/from-video）
  mp3: {
    zh: "影片轉 MP3：直接在你的瀏覽器裡把影片的聲音轉成 MP3 或 M4A，影片不會上傳到我們的伺服器。少數瀏覽器做不到的情況（例如瀏覽器太舊、AVI 或 WMV 影片），會先詢問你；你按下「上傳處理」後，那支影片才會上傳。",
    en: "Video to MP3: the sound is converted to MP3 or M4A in your browser, and the video is not uploaded to our server. If your browser can't do it (for example, it's outdated, or the video is AVI or WMV), we ask you first, and the video is uploaded only after you choose to upload it.",
  },
  uploads: {
    zh: "音樂、影片，以及你同意上傳的圖片：在我們位於 AWS 東京區域的主機上處理。原始檔案在轉檔結束後就會刪除；轉換後的檔案會留著讓你下載，超過 60 分鐘時自動刪除（系統每 30 分鐘檢查一次，因此最長約保留 90 分鐘）。檔案只用來完成你要求的轉檔，不會另作他用，也不會提供給第三方。",
    en: "Audio, video, and any images you agree to upload are processed on our host in the AWS Tokyo region. The original file is deleted as soon as the conversion ends. The converted file is kept so you can download it, and is automatically deleted once it is more than 60 minutes old (the system checks every 30 minutes, so it is kept for about 90 minutes at most). Files are used only to complete the conversion you requested; they are not used for any other purpose or shared with third parties.",
  },
} satisfies Record<string, LocalizedText>;

// 第三方服務：名稱、用途、會取得的資料
const thirdParties = [
  {
    name: "Amazon Web Services",
    purpose: { zh: "網站主機（東京）", en: "Website hosting (Tokyo)" },
    data: { zh: "上述上傳的檔案與伺服器紀錄", en: "The uploaded files and server logs described above" },
  },
  {
    name: "Google Fonts",
    purpose: { zh: "網頁字型", en: "Web fonts" },
    data: { zh: "載入字型時，Google 會取得你的 IP 位址", en: "Google receives your IP address when fonts are loaded" },
  },
  {
    name: "Google Analytics",
    purpose: { zh: "網站流量統計（見第四節）", en: "Website traffic statistics (see section 4)" },
    data: { zh: "瀏覽的頁面、裝置與瀏覽器類型、大概地區", en: "Pages viewed, device and browser type, approximate location" },
  },
  {
    name: "Cloudflare",
    purpose: { zh: "網域解析、轉寄寄給我們的信", en: "Domain DNS and forwarding emails sent to us" },
    data: { zh: "寄信時的信件內容", en: "The content of emails you send us" },
  },
];

export default function Privacy() {
  const { t, lang } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-3xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{t("隱私權政策", "Privacy Policy")}</span>
        </div>

        <article className="prose prose-slate max-w-none">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">{t("隱私權政策", "Privacy Policy")}</h1>
          <p className="text-sm text-slate-400 mb-6">{t("最後更新：2026 年 12 月 29 日", "Last updated: December 29, 2026")}</p>

          <div className="space-y-6 text-slate-600 leading-relaxed">
            <p>
              {t("StudioErinn 盡量只收集提供服務所必需的資料。網站沒有會員帳號、沒有廣告；為了了解網站的使用情況，使用 Google Analytics 統計瀏覽數據（見第四節）。", "StudioErinn collects only the data needed to provide its services. There are no user accounts and no ads. To understand how the site is used, we use Google Analytics to collect browsing statistics (see section 4).")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{pickText(FILES_TEXT.heading, lang)}</h2>
            <p>{pickText(FILES_TEXT.images, lang)}</p>
            <p>{pickText(FILES_TEXT.pdf, lang)}</p>
            <p>{pickText(FILES_TEXT.pdfMerge, lang)}</p>
            <p>{pickText(FILES_TEXT.pdfToJpg, lang)}</p>
            <p>{pickText(FILES_TEXT.pdfCompress, lang)}</p>
            <p>{pickText(FILES_TEXT.mp3, lang)}</p>
            <p>{pickText(FILES_TEXT.uploads, lang)}</p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("二、伺服器紀錄", "2. Server logs")}</h2>
            <p>
              {t("和多數網站一樣，伺服器會自動記錄每次連線的 IP 位址、時間、請求的網址與瀏覽器資訊。這些紀錄只用於安全防護、排除故障，以及使用次數限制（每個 IP 每小時 20 次）。紀錄保存 14 天後自動刪除。", "Like most websites, the server automatically logs the IP address, time, requested URL, and browser information of each request. These logs are used only for security, troubleshooting, and usage limits (20 requests per IP per hour). Logs are automatically deleted after 14 days.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("三、瀏覽器儲存", "3. Browser storage")}</h2>
            <p>
              {t("網站會在你的瀏覽器記住語言設定（中文或英文），這個資料存在你的裝置上，不會上傳。另外，Google Analytics 會設定名稱以 _ga 開頭的 Cookie，用來分辨是不是同一位訪客（見第四節）。你可以隨時在瀏覽器清除 studioerinn.com 的網站資料與 Cookie。", "The site remembers your language setting (Chinese or English) in your browser. This data stays on your device and is never uploaded. In addition, Google Analytics sets cookies whose names start with _ga to tell whether visits come from the same visitor (see section 4). You can clear the site data and cookies for studioerinn.com in your browser at any time.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("四、網站流量統計（Google Analytics）", "4. Traffic statistics (Google Analytics)")}</h2>
            <p>
              {t("我們使用 Google Analytics 4 了解有多少人使用網站、哪些工具最常被使用，作為改善網站的依據。它會收集你瀏覽的頁面、停留時間、從哪個網站連過來、裝置與瀏覽器類型、由 IP 位址推算出的大概地區（國家、城市），以及你在工具頁的操作（套用了哪個常見情境、轉成哪種格式、在瀏覽器還是伺服器處理、處理成功或失敗、有沒有按下載按鈕；不包含檔名與檔案內容）。依 Google 的說明，Google Analytics 4 不會記錄或儲存個別的 IP 位址。", "We use Google Analytics 4 to understand how many people use the site and which tools are used most, so we can improve it. It collects the pages you view, time spent, the site that referred you, your device and browser type, an approximate location (country, city) derived from your IP address, and how you use the tools (which common scenario you applied, which format you converted to, whether it was processed in your browser or on our server, whether it succeeded, and whether you clicked a download button — never file names or file contents). According to Google, Google Analytics 4 does not log or store individual IP addresses.")}
            </p>
            <p>
              {t("我們看到的是匿名的統計數字，無法得知你是誰。你的檔案和轉檔結果不會傳給 Google。統計資料在 Google Analytics 保存 14 個月，我們沒有開啟廣告個人化相關功能（Google 信號）。", "We only see anonymous statistics and cannot tell who you are. Your files and conversion results are never sent to Google. Statistics are kept in Google Analytics for 14 months, and we have not enabled advertising-related features (Google signals).")}
            </p>
            <p>
              {t("如果不想被統計，你可以：在瀏覽器封鎖或清除 Cookie、使用阻擋追蹤的瀏覽器擴充功能，或安裝 Google 提供的", "If you prefer not to be counted, you can block or clear cookies in your browser, use a tracker-blocking browser extension, or install Google's ")}
              <a href={GA_OPT_OUT_URL} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:text-indigo-700 hover:underline">{t("Google Analytics 停用瀏覽器外掛程式", "Google Analytics Opt-out Browser Add-on")}</a>
              {t("。這些做法都不影響轉檔功能。", ". None of these affect the conversion tools.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("五、第三方服務", "5. Third-party services")}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border border-slate-200">
                <thead className="bg-slate-50 text-slate-900">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2 border-b border-slate-200">{t("服務", "Service")}</th>
                    <th className="text-left font-semibold px-4 py-2 border-b border-slate-200">{t("用途", "Purpose")}</th>
                    <th className="text-left font-semibold px-4 py-2 border-b border-slate-200">{t("會取得的資料", "Data received")}</th>
                  </tr>
                </thead>
                <tbody>
                  {thirdParties.map((service) => (
                    <tr key={service.name} className="border-b border-slate-200 last:border-b-0">
                      <td className="px-4 py-2 font-medium text-slate-900">{service.name}</td>
                      <td className="px-4 py-2">{t(service.purpose.zh, service.purpose.en)}</td>
                      <td className="px-4 py-2">{t(service.data.zh, service.data.en)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("六、寄信給我們時", "6. When you email us")}</h2>
            <p>
              {t(`你寄到 ${CONTACT_EMAIL} 的信會轉寄到我們的信箱保存，只用來回覆你，不會用於其他目的。`, `Emails you send to ${CONTACT_EMAIL} are forwarded to and stored in our mailbox. They are used only to reply to you and for no other purpose.`)}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("七、政策更新與聯絡", "7. Updates and contact")}</h2>
            <p>
              {t("如果日後加入廣告或其他服務，會先更新本頁。有任何疑問，歡迎寄信到 ", "If ads or other services are added in the future, this page will be updated first. If you have any questions, please email ")}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-indigo-600 hover:text-indigo-700 hover:underline">{CONTACT_EMAIL}</a>
              {t("。", ".")}
            </p>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
