import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";

type Language = "zh" | "en";

interface LanguageContextType {
  lang: Language;
  t: (zh: string, en: string) => string;
  setLang: (lang: Language) => void;
}

const LanguageContext = createContext<LanguageContextType | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  // SSG（aws-v6.14.0）：第一次畫面一律用中文，才會跟預先產生的 HTML 一致（伺服器上沒有 localStorage）。
  // 如果第一次就用英文畫，跟 HTML 對不上，React 會丟 hydration 錯誤（#418）並整頁重畫。
  // 載入後再換成使用者存的語言：選英文的人會先看到中文一下下，再換成英文
  const [lang, setLang] = useState<Language>("zh");

  useEffect(() => {
    const stored = localStorage.getItem("studioerinn-lang");
    if (stored === "en") {
      setLang("en");
    }
  }, []);

  const setLangCallback = useCallback((newLang: Language) => {
    setLang(newLang);
    localStorage.setItem("studioerinn-lang", newLang);
  }, []);

  const t = useCallback((zh: string, en: string) => {
    return lang === "zh" ? zh : en;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, t, setLang: setLangCallback }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}
