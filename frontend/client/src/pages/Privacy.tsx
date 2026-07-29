import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";

export default function Privacy() {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-3xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">Home</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{t("隱私權政策", "Privacy Policy")}</span>
        </div>

        <article className="prose prose-slate max-w-none">
          <h1 className="text-3xl font-bold text-slate-900 mb-6">{t("隱私權政策", "Privacy Policy")}</h1>

          <div className="space-y-6 text-slate-600 leading-relaxed">
            <p>
              {t("在 StudioErinn，我們非常重視您的隱私。我們致力於以最少資料收集的方式提供服務。", "At StudioErinn, we take your privacy very seriously. We are committed to providing services with minimal data collection.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("資料處理原則", "Data Processing Principles")}</h2>
            <p>
              {t("目前網站上的圖片、音樂、影片轉檔工具皆採用伺服器端處理，我們必須將您的檔案暫存於伺服器以進行處理。處理完成並提供下載後，原始檔案與轉換後的檔案會盡快從系統清除。我們不會保留您的任何媒體檔案。", "The image, music, and video conversion tools on this site currently use server-side processing. We temporarily store your files on our server to process them. Once processing is complete and the download is provided, both original and converted files are cleaned up from the system promptly. We do not retain any of your media files.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("分析與追蹤", "Analytics & Tracking")}</h2>
            <p>
              {t("我們可能會使用基本的匿名分析工具來了解網站的流量狀況，但我們不會收集任何可以識別您個人身分的資料。", "We may use basic anonymous analytics tools to understand website traffic, but we do not collect any personally identifiable information.")}
            </p>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
