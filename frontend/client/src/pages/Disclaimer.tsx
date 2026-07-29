import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";

export default function Disclaimer() {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-3xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">Home</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{t("免責聲明", "Disclaimer")}</span>
        </div>

        <article className="prose prose-slate max-w-none">
          <h1 className="text-3xl font-bold text-slate-900 mb-6">{t("免責聲明", "Disclaimer")}</h1>

          <div className="space-y-6 text-slate-600 leading-relaxed">
            <p>
              {t("歡迎使用 StudioErinn 提供的工具。在使用我們的服務之前，請仔細閱讀以下免責聲明。", "Welcome to the tools provided by StudioErinn. Please read the following disclaimer carefully before using our services.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("服務「按原樣」提供", "Services Provided 'As Is'")}</h2>
            <p>
              {t("本網站提供的所有工具與服務均以「按原樣」提供，不附帶任何明示或暗示的保證。我們不保證服務的無中斷、及時性、安全性或準確性。", "All tools and services on this website are provided 'as is' without any express or implied warranties. We do not guarantee uninterrupted, timely, secure, or accurate service.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("資料遺失與損害", "Data Loss & Damages")}</h2>
            <p>
              {t("使用者需自行承擔使用本網站工具的風險。對於因使用或無法使用本網站服務而導致的任何直接、間接、附帶、特殊或後果性損害（包括但不限於資料遺失、業務中斷），StudioErinn 概不負責。在處理重要檔案之前，請務必自行備份。", "Users assume all risks associated with the use of tools on this website. StudioErinn shall not be liable for any direct, indirect, incidental, special, or consequential damages (including but not limited to data loss or business interruption) resulting from the use or inability to use the services. Always back up your important files before processing them.")}
            </p>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
