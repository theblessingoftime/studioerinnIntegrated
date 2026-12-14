import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";

const CONTACT_EMAIL = "hello@studioerinn.com";

export default function Contact() {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-3xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{t("聯絡", "Contact")}</span>
        </div>

        <article className="prose prose-slate max-w-none">
          <h1 className="text-3xl font-bold text-slate-900 mb-6">{t("聯絡我們", "Contact Us")}</h1>

          <div className="space-y-6 text-slate-600 leading-relaxed">
            <p>
              {t("有問題、建議，或發現錯誤，歡迎寄信到：", "For questions, suggestions, or bug reports, feel free to email:")}
            </p>
            <p>
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-lg font-semibold text-indigo-600 hover:text-indigo-700 hover:underline">
                {CONTACT_EMAIL}
              </a>
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("適合來信的事項", "What to write about")}</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>{t("回報錯誤：轉檔失敗、結果不正確、頁面文字錯誤", "Bug reports: failed conversions, incorrect results, or typos on the site")}</li>
              <li>{t("建議新工具：你想解決什麼問題？", "New tool ideas: what problem would you like to solve?")}</li>
              <li>{t("其他想法或合作", "Other ideas or collaborations")}</li>
            </ul>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("回報錯誤時，附上這些資訊能幫助我更快找到原因", "When reporting a bug, these details help me find the cause faster")}</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>{t("使用的工具頁網址", "The URL of the tool you used")}</li>
              <li>{t("檔案格式與大小（例如：MP4、150MB）", "File format and size (e.g. MP4, 150MB)")}</li>
              <li>{t("畫面上顯示的錯誤訊息", "The error message shown on screen")}</li>
              <li>{t("使用的瀏覽器與裝置", "Your browser and device")}</li>
            </ul>

            <p>
              {t("請不要在信中附上含有個人或機密資料的檔案。", "Please do not attach files that contain personal or confidential information.")}
            </p>
            <p>
              {t("這個網站由個人維護，通常會在 14 天內回覆。", "This site is maintained by one person. I usually reply within 14 days.")}
            </p>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
