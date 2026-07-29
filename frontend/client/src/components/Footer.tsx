import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { footerLinks, siteInfo } from "@/lib/content";

export function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="w-full bg-white border-t border-slate-200 mt-auto">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="text-sm text-slate-400">
          {t(siteInfo.copyright.zh, siteInfo.copyright.en)}
        </div>
        <div className="flex items-center space-x-6">
          {footerLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm text-slate-400 hover:text-slate-600 transition-colors"
            >
              {t(link.title.zh, link.title.en)}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
