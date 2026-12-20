import { Category, Product } from "@/lib/products";
import { useLanguage } from "@/contexts/LanguageContext";
import { ProductCard } from "./ProductCard";

interface CategorySectionProps {
  category: Category;
  products: Product[];
}

export function CategorySection({ category, products }: CategorySectionProps) {
  const { t } = useLanguage();

  if (products.length === 0) return null;

  return (
    <section id={category.id} className="py-0 md:py-4">
      <div className="mb-3 md:mb-6 flex items-baseline justify-between">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h2 className="text-xl font-semibold text-slate-900">
              {t(category.title.zh, category.title.en)}
            </h2>
            <span className="bg-slate-100 text-slate-500 text-xs font-medium rounded px-2 py-0.5">
              {category.productCount}
            </span>
          </div>
          <p className="hidden md:block text-sm text-slate-500">
            {t(category.description.zh, category.description.en)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}
