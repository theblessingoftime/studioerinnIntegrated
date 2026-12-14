import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";

const CONTACT_EMAIL = "hello@studioerinn.com";

// 第三方服務：名稱、用途、會取得的資料
const thirdParties = [
  {
    name: "Amazon Web Services",
    purpose: { zh: "網站主機（東京）", en: "Website hosting (Tokyo)" },
    data: { zh: "上述檔案與伺服器紀錄", en: "The files and server logs described above" },
  },
  {
    name: "Google Fonts",
    purpose: { zh: "網頁字型", en: "Web fonts" },
    data: { zh: "載入字型時，Google 會取得你的 IP 位址", en: "Google receives your IP address when fonts are loaded" },
  },
  {
    name: "Cloudflare",
    purpose: { zh: "網域解析、轉寄寄給我們的信", en: "Domain DNS and forwarding emails sent to us" },
    data: { zh: "寄信時的信件內容", en: "The content of emails you send us" },
  },
];

export default function Privacy() {
  const { t } = useLanguage();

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
          <p className="text-sm text-slate-400 mb-6">{t("最後更新：2026 年 12 月 14 日", "Last updated: December 14, 2026")}</p>

          <div className="space-y-6 text-slate-600 leading-relaxed">
            <p>
              {t("StudioErinn 盡量只收集提供服務所必需的資料。網站沒有會員帳號、沒有廣告，也沒有使用分析工具。", "StudioErinn collects only the data needed to provide its services. There are no user accounts, no ads, and no analytics tools on this site.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("一、你上傳的檔案", "1. Files you upload")}</h2>
            <p>
              {t("轉檔在伺服器上處理，所以你的檔案會暫存在我們位於 AWS 東京區域的主機。原始檔案與轉換後的檔案，會在上傳後超過 60 分鐘時自動刪除（系統每 30 分鐘檢查一次，因此最長約保留 90 分鐘）。檔案只用來完成你要求的轉檔，不會另作他用，也不會提供給第三方。", "Conversions are processed on the server, so your files are temporarily stored on our host in the AWS Tokyo region. Original and converted files are automatically deleted once they are more than 60 minutes old (the system checks every 30 minutes, so files are kept for about 90 minutes at most). Files are used only to complete the conversion you requested; they are not used for any other purpose or shared with third parties.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("二、伺服器紀錄", "2. Server logs")}</h2>
            <p>
              {t("和多數網站一樣，伺服器會自動記錄每次連線的 IP 位址、時間、請求的網址與瀏覽器資訊。這些紀錄只用於安全防護、排除故障，以及使用次數限制（每個 IP 每小時 20 次）。紀錄保存 14 天後自動刪除。", "Like most websites, the server automatically logs the IP address, time, requested URL, and browser information of each request. These logs are used only for security, troubleshooting, and usage limits (20 requests per IP per hour). Logs are automatically deleted after 14 days.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("三、瀏覽器儲存", "3. Browser storage")}</h2>
            <p>
              {t("網站只會在你的瀏覽器記住語言設定（中文或英文），這個資料存在你的裝置上，不會上傳。網站不使用 Cookie。你可以隨時在瀏覽器清除 studioerinn.com 的網站資料。", "The site only remembers your language setting (Chinese or English) in your browser. This data stays on your device and is never uploaded. The site does not use cookies. You can clear the site data for studioerinn.com in your browser at any time.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("四、第三方服務", "4. Third-party services")}</h2>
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

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("五、寄信給我們時", "5. When you email us")}</h2>
            <p>
              {t(`你寄到 ${CONTACT_EMAIL} 的信會轉寄到我們的信箱保存，只用來回覆你，不會用於其他目的。`, `Emails you send to ${CONTACT_EMAIL} are forwarded to and stored in our mailbox. They are used only to reply to you and for no other purpose.`)}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("六、政策更新與聯絡", "6. Updates and contact")}</h2>
            <p>
              {t("如果日後加入分析工具、廣告或其他服務，會先更新本頁。有任何疑問，歡迎寄信到 ", "If analytics, ads, or other services are added in the future, this page will be updated first. If you have any questions, please email ")}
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
