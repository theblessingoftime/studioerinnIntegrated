import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";

export default function About() {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-3xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">Home</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{t("關於", "About")}</span>
        </div>

        <article className="prose prose-slate max-w-none">
          <h1 className="text-3xl font-bold text-slate-900 mb-6">{t("關於 StudioErinn", "About StudioErinn")}</h1>

          <div className="space-y-6 text-slate-600 leading-relaxed">
            <p>
              {t("愛爾琳探險者道具坊（StudioErinn）是一個致力於打造實用、快速、無負擔工具的獨立專案集合。", "StudioErinn is an independent project collection dedicated to building practical, fast, and lightweight tools.")}
            </p>
            <p>
              {t("我們的核心理念是「打開即用」。不論是需要臨時壓縮圖片、轉換音樂與影片格式，還是尋找一個靈感 Prompt，我們希望提供最直接的解決方案。媒體轉檔工具皆由伺服器端處理，處理完成後檔案會盡快清除。", "Our core philosophy is 'ready to use'. Whether you need to quickly compress an image, convert an audio or video format, or find an inspiring prompt, we aim to provide the most straightforward solution. Media conversion tools are all processed server-side, with files cleaned up promptly after completion.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("為什麼要做這個？", "Why build this?")}</h2>
            <p>
              {t("在日常開發與生活中，我們經常需要一些小工具。雖然網路上有很多選擇，但往往伴隨著滿天飛的廣告、繁瑣的註冊流程，或是隱藏的付費牆。我們希望有一個乾淨的地方，把這些日常必需的工具收集起來，並且免費提供給大家使用。", "In daily development and life, we often need small tools. While there are many options online, they are often accompanied by overwhelming ads, tedious registration processes, or hidden paywalls. We wanted a clean space to gather these daily essential tools and provide them to everyone for free.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("聯絡我們", "Contact")}</h2>
            <p>
              {t("如果您有任何建議，或者希望我們加入什麼新工具，歡迎隨時告訴我們。", "If you have any suggestions or would like us to add any new tools, feel free to let us know.")}
            </p>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
