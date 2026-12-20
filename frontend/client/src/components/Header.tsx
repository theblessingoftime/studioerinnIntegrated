import { Link, useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { navLinks, siteInfo } from "@/lib/content";
import { cn } from "@/lib/utils";
import { Menu, X } from "lucide-react";
import { useState } from "react";

export function Header() {
  const { lang, t, setLang } = useLanguage();
  const [location] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  let menuLabel = t("打開選單", "Open menu");
  if (menuOpen) {
    menuLabel = t("關閉選單", "Close menu");
  }

  return (
    <header className="sticky top-0 z-50 w-full bg-white border-b border-slate-200">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center">
            <Link href="/" className="flex items-center gap-2.5">
              <img src="/favicon-192.png" alt="StudioErinn" className="w-9 h-9 rounded-full object-cover" />
              <span className="flex flex-col">
                <span className="text-xl font-bold text-slate-900">{siteInfo.brandName.en}</span>
                <span className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">{siteInfo.brandName.zh}</span>
              </span>
            </Link>
          </div>

          <nav className="hidden md:flex items-center space-x-8">
            {navLinks.map((link) => {
              const isActive = location === link.href || (link.href !== "/" && location.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "text-sm font-medium transition-colors relative py-2",
                    isActive ? "text-indigo-600" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {t(link.title.zh, link.title.en)}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 w-full h-[2px] bg-indigo-600 rounded-t" />
                  )}
                </Link>
              );
            })}

            <button
              onClick={() => setLang(lang === "zh" ? "en" : "zh")}
              className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-md text-slate-600 hover:border-indigo-300 hover:text-indigo-600 transition-colors bg-white shadow-sm"
            >
              {lang === "zh" ? "EN" : "中文"}
            </button>
          </nav>

          <div className="md:hidden flex items-center">
            <button
              onClick={() => setLang(lang === "zh" ? "en" : "zh")}
              className="mr-4 px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-md text-slate-600 hover:border-indigo-300 hover:text-indigo-600 transition-colors bg-white shadow-sm"
            >
              {lang === "zh" ? "EN" : "中文"}
            </button>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={menuLabel}
              aria-expanded={menuOpen}
              className="p-2 -mr-2 text-slate-500 hover:bg-slate-50 rounded-md"
            >
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {menuOpen && (
        <div className="md:hidden bg-white border-b border-slate-200">
          <div className="px-2 pt-2 pb-3 space-y-1 sm:px-3">
            {navLinks.map((link) => {
              const isActive = location === link.href || (link.href !== "/" && location.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "block px-3 py-2 rounded-md text-base font-medium",
                    isActive ? "text-indigo-600 bg-indigo-50" : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  )}
                >
                  {t(link.title.zh, link.title.en)}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
