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
          <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{t("關於", "About")}</span>
        </div>

        <article className="prose prose-slate max-w-none">
          <h1 className="text-3xl font-bold text-slate-900 mb-6">{t("關於 StudioErinn", "About StudioErinn")}</h1>

          <div className="space-y-6 text-slate-600 leading-relaxed">
            <p>
              {t("愛爾琳冒險者工坊（StudioErinn）是一個免費的線上工具網站，由 Robert Lin 獨立開發與維護。目前提供圖片壓縮、JPG 轉 PDF、PDF 合併、PDF 轉 JPG、PDF 壓縮、音樂轉檔、影片轉檔與影片轉 MP3，不用註冊就能直接使用。", "StudioErinn is a free online toolkit, independently built and maintained by Robert Lin. It currently offers image compression, JPG to PDF, PDF merging, PDF to JPG, PDF compression, music conversion, video conversion, and video to MP3 — no sign-up required.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("製作原則", "Principles")}</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong className="text-slate-900">{t("打開就能用：", "Ready to use: ")}</strong>
                {t("不用註冊、沒有廣告，選好檔案就能開始。", "No sign-up, no ads — just choose a file and start.")}
              </li>
              <li>
                <strong className="text-slate-900">{t("尊重你的檔案：", "Respect for your files: ")}</strong>
                {t("圖片壓縮、JPG 轉 PDF、PDF 合併、PDF 轉 JPG、PDF 壓縮、影片轉 MP3 都在你的裝置上處理，不會上傳；音樂轉檔和影片轉檔只為了轉檔暫存在伺服器，最長約 90 分鐘內自動刪除。", "Image compression, JPG to PDF, PDF merging, PDF to JPG, PDF compression, and Video to MP3 run on your device, so nothing is uploaded. For music and video conversion, files are stored on the server only for conversion and are automatically deleted within about 90 minutes at most.")}
              </li>
              <li>
                <strong className="text-slate-900">{t("說清楚限制：", "Clear limits: ")}</strong>
                {t("檔案大小、使用次數等限制都公開寫在網站上。", "Limits such as file size and usage frequency are published on this site.")}
              </li>
            </ul>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("為什麼要做這個？", "Why build this?")}</h2>
            <p>
              {t("在日常開發與生活中，我們經常需要一些小工具。雖然網路上有很多選擇，但往往伴隨著滿天飛的廣告、繁瑣的註冊流程，或是隱藏的付費牆。我們希望有一個乾淨的地方，把這些日常必需的工具收集起來，並且免費提供給大家使用。", "In daily development and life, we often need small tools. While there are many options online, they are often accompanied by overwhelming ads, tedious registration processes, or hidden paywalls. We wanted a clean space to gather these daily essential tools and provide them to everyone for free.")}
            </p>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
