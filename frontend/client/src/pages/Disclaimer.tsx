import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";

// 第三方元件授權（v6.9.0）：瀏覽器解碼 HEIC 用的 libheif-js 是 LGPL-3.0，
// 授權要求讓使用者看得到授權與原始碼位置，全文在 client/public/licenses/
const LICENSE_TEXT = {
  heading: { zh: "第三方元件授權", en: "Third-party Licenses" },
  body: {
    zh: "圖片工具在瀏覽器裡打開 HEIC 照片時，會使用開放原始碼元件 libheif-js（包含 libheif 與 libde265），以 LGPL-3.0 授權。授權全文與原始碼位置：",
    en: "When the image tool opens HEIC photos in your browser, it uses the open-source component libheif-js (including libheif and libde265), licensed under LGPL-3.0. License text and source code locations:",
  },
  link: { zh: "libheif-js 授權說明", en: "libheif-js license" },
  // aws-v6.12.0：影片轉 MP3 在瀏覽器用 Mediabunny（MPL-2.0）與 LAME（LGPL）
  mp3Body: {
    zh: "影片轉 MP3 在瀏覽器裡轉換聲音時，會使用開放原始碼元件 Mediabunny 與 @mediabunny/mp3-encoder（MPL-2.0 授權），MP3 編碼使用 LAME（LGPL 授權）。授權全文與原始碼位置：",
    en: "When Video to MP3 converts audio in your browser, it uses the open-source components Mediabunny and @mediabunny/mp3-encoder (MPL-2.0), with MP3 encoding by LAME (LGPL). License text and source code locations:",
  },
  mp3Link: { zh: "Mediabunny、LAME 授權說明", en: "Mediabunny and LAME licenses" },
  // aws-v6.18.0：PDF 轉 JPG 在瀏覽器用 PDF.js（Apache-2.0），授權要求附上授權全文
  pdfjsBody: {
    zh: "PDF 轉 JPG 在瀏覽器裡打開 PDF 時，會使用 Mozilla 的開放原始碼元件 PDF.js（Apache-2.0 授權），以及它附帶的字型與解碼器。授權全文與原始碼位置：",
    en: "When PDF to JPG opens a PDF in your browser, it uses Mozilla's open-source component PDF.js (Apache-2.0) and the fonts and decoders that come with it. License text and source code locations:",
  },
  pdfjsLink: { zh: "PDF.js 授權說明", en: "PDF.js license" },
} satisfies Record<string, LocalizedText>;

export default function Disclaimer() {
  const { t, lang } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-3xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{t("免責聲明", "Disclaimer")}</span>
        </div>

        <article className="prose prose-slate max-w-none">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">{t("免責聲明", "Disclaimer")}</h1>
          <p className="text-sm text-slate-400 mb-6">{t("最後更新：2026 年 12 月 22 日", "Last updated: December 22, 2026")}</p>

          <div className="space-y-6 text-slate-600 leading-relaxed">
            <p>
              {t("歡迎使用 StudioErinn。使用本網站的工具前，請先閱讀以下說明。", "Welcome to StudioErinn. Please read the following before using the tools on this website.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("服務「按原樣」提供", "Services Provided 'As Is'")}</h2>
            <p>
              {t("本網站提供的所有工具與服務均以「按原樣」提供，不附帶任何明示或暗示的保證。我們不保證服務的無中斷、及時性、安全性或準確性。", "All tools and services on this website are provided 'as is' without any express or implied warranties. We do not guarantee uninterrupted, timely, secure, or accurate service.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("使用限制", "Usage Limits")}</h2>
            <p>
              {t("為了讓每個人都能順利使用，目前有以下限制：", "To keep the service available for everyone, the following limits currently apply:")}
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>{t("單檔大小：音樂 300MB、影片 200MB；圖片在你的裝置上處理，需要上傳時限 20MB", "Maximum file size: music 300MB, video 200MB. Images are processed on your device; those that need uploading are limited to 20MB")}</li>
              <li>{t("轉成 WebM 的影片長度限 60 秒以內", "Videos converted to WebM must be 60 seconds or shorter")}</li>
              <li>{t("需要上傳處理的檔案，每個 IP 每小時最多 20 次；全站同時最多處理 2 個檔案，忙碌時請稍後再試", "For files processed on our server, up to 20 requests per IP per hour; the site processes up to 2 files at a time, so please try again later if it is busy")}</li>
            </ul>
            <p>
              {t("這些限制可能依伺服器狀況調整，服務也可能因維護而暫停。", "These limits may change depending on server conditions, and the service may be paused for maintenance.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("著作權與合法使用", "Copyright & Lawful Use")}</h2>
            <p>
              {t("請只上傳你擁有權利或已取得授權的檔案。不得利用本網站侵害他人著作權，或從事任何違法用途。", "Only upload files that you own or are authorized to use. Do not use this website to infringe on others' copyrights or for any unlawful purpose.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("轉檔結果", "Conversion Results")}</h2>
            <p>
              {t("轉檔後的畫質、音質與檔案大小會因原始檔案與格式而不同。使用前請自行確認結果是否符合需求。", "The image quality, audio quality, and file size of converted files vary depending on the original file and format. Please check that the result meets your needs before using it.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{t("資料遺失與損害", "Data Loss & Damages")}</h2>
            <p>
              {t("使用者需自行承擔使用本網站工具的風險。對於因使用或無法使用本網站服務而導致的任何直接、間接、附帶、特殊或後果性損害（包括但不限於資料遺失、業務中斷），本網站概不負責。在處理重要檔案之前，請務必自行備份。", "Users assume all risks associated with the use of tools on this website. This website shall not be liable for any direct, indirect, incidental, special, or consequential damages (including but not limited to data loss or business interruption) resulting from the use or inability to use the services. Always back up your important files before processing them.")}
            </p>

            <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{pickText(LICENSE_TEXT.heading, lang)}</h2>
            <p>
              {pickText(LICENSE_TEXT.body, lang)}
              {/* 一般連結，不是站內頁面：/licenses/ 是靜態文字檔 */}
              <a href="/licenses/libheif-js.txt" className="text-indigo-600 hover:underline">{pickText(LICENSE_TEXT.link, lang)}</a>
            </p>
            <p>
              {pickText(LICENSE_TEXT.mp3Body, lang)}
              <a href="/licenses/mediabunny-lame.txt" className="text-indigo-600 hover:underline">{pickText(LICENSE_TEXT.mp3Link, lang)}</a>
            </p>
            <p>
              {pickText(LICENSE_TEXT.pdfjsBody, lang)}
              <a href="/licenses/pdfjs.txt" className="text-indigo-600 hover:underline">{pickText(LICENSE_TEXT.pdfjsLink, lang)}</a>
            </p>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
