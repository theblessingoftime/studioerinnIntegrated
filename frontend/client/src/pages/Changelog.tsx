import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { changelogCategories, changelogEntries } from "@/lib/changelog";

export default function Changelog() {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-3xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{t("更新日誌", "Changelog")}</span>
        </div>

        <h1 className="text-3xl font-bold text-slate-900 mb-4">{t("更新日誌", "Changelog")}</h1>
        <p className="text-slate-600 leading-relaxed mb-10">
          {t("記錄 StudioErinn 的每一次更新：新功能、改善，以及讓網站更穩定的幕後調整。", "Every update to StudioErinn: new features, improvements, and behind-the-scenes work that keeps the site reliable.")}
        </p>

        <ol className="relative border-l border-slate-200 ml-2 space-y-10">
          {changelogEntries.map((entry) => {
            const category = changelogCategories[entry.category];
            return (
              <li key={`${entry.date}-${entry.title.en}`} className="ml-6">
                <span className="absolute -left-1.5 mt-1.5 w-3 h-3 rounded-full bg-white border-2 border-indigo-400"></span>
                <div className="flex flex-wrap items-center gap-2 text-sm mb-2">
                  <time className="text-slate-400">{entry.date}</time>
                  <span className={`border text-xs font-semibold rounded-full px-2.5 py-0.5 ${category.className}`}>
                    {t(category.zh, category.en)}
                  </span>
                  {entry.version && (
                    <span className="font-mono text-xs text-slate-400">{entry.version}</span>
                  )}
                </div>
                <h2 className="text-lg font-semibold text-slate-900 mb-1">{t(entry.title.zh, entry.title.en)}</h2>
                <p className="text-slate-600 leading-relaxed">{t(entry.description.zh, entry.description.en)}</p>
              </li>
            );
          })}
        </ol>
      </main>

      <Footer />
    </div>
  );
}
