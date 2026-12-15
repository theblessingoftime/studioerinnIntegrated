import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50">
      <Header />

      <main className="flex-grow flex items-center justify-center py-20 px-4">
        <div className="text-center">
          <h1 className="text-6xl font-bold text-slate-900 mb-4 tracking-tight">404</h1>
          <p className="text-xl text-slate-500 mb-8">{t("找不到這個頁面", "Page not found")}</p>
          <Link href="/">
            <Button size="lg" className="font-medium">
              {t("回到首頁", "Return Home")}
            </Button>
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
