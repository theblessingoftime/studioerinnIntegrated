import { useState } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { SearchBar } from "@/components/SearchBar";
import { CategorySection } from "@/components/CategorySection";
import { categories, products } from "@/lib/products";
import { useLanguage } from "@/contexts/LanguageContext";
import { siteInfo } from "@/lib/content";

export default function Home() {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");

  const filteredProducts = products.filter((p) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      p.title.zh.toLowerCase().includes(term) ||
      p.title.en.toLowerCase().includes(term) ||
      p.description.zh.toLowerCase().includes(term) ||
      p.description.en.toLowerCase().includes(term) ||
      p.tags.some((tag) => tag.zh.toLowerCase().includes(term) || tag.en.toLowerCase().includes(term))
    );
  });

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50">
      <Header />

      <main className="flex-grow">
        <section className="bg-white border-b border-slate-200 py-6 md:py-12 relative overflow-hidden">
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundImage: "radial-gradient(#e2e8f0 1px, transparent 1px)", backgroundSize: "32px 32px", opacity: 0.5 }}
          ></div>
          <div className="container mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="max-w-3xl">
              <span className="bg-indigo-50 text-indigo-700 border border-indigo-100 text-xs font-semibold rounded-full px-3 py-1 inline-flex items-center mb-3 md:mb-4">
                {t("供網頁使用者免費使用", "Free · Open to all")}
              </span>
              <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-slate-900 leading-tight mb-2 md:mb-4">
                {t(siteInfo.tagline.zh, siteInfo.tagline.en)}
              </h1>
              <p className="text-base md:text-lg text-slate-500 md:mb-6 max-w-2xl leading-relaxed">
                {t(siteInfo.subtitle.zh, siteInfo.subtitle.en)}
              </p>

              {/* 手機先不顯示搜尋框：目前只有三個工具，空間留給工具卡片，
                  讓第一個畫面就看得到它們。之後工具變多再放回來 */}
              <div className="hidden md:block">
                <SearchBar value={search} onChange={setSearch} />
              </div>
            </div>
          </div>
        </section>

        <section className="container mx-auto px-4 sm:px-6 lg:px-8 py-4 md:py-6">
          {categories.map((category) => {
            const categoryProducts = filteredProducts.filter((p) => p.category === category.id);
            return <CategorySection key={category.id} category={category} products={categoryProducts} />;
          })}

          {filteredProducts.length === 0 && (
            <div className="py-20 text-center">
              <p className="text-slate-500 text-lg">
                {t("找不到符合搜尋的工具。", "No tools found matching your search.")}
              </p>
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
