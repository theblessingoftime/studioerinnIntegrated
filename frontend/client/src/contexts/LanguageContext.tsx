import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

type Language = "zh" | "en";

interface LanguageContextType {
  lang: Language;
  t: (zh: string, en: string) => string;
  setLang: (lang: Language) => void;
}

const LanguageContext = createContext<LanguageContextType | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Language>(() => {
    const stored = localStorage.getItem("studioerinn-lang");
    return (stored === "en" || stored === "zh") ? stored : "zh";
  });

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
