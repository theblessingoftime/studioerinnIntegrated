// 文章分類標籤（品牌故事／開發手記／工具指南），列表和內文共用
import { useLanguage } from "@/contexts/LanguageContext";
import { blogCategories, type BlogCategory } from "@/lib/blog";
import { pickText } from "@/lib/i18n";

export function BlogCategoryTag({ category }: { category: BlogCategory }) {
  const { lang } = useLanguage();
  const info = blogCategories[category];

  return (
    <span className={`border text-xs font-semibold rounded-full px-2.5 py-0.5 ${info.className}`}>
      {pickText(info.label, lang)}
    </span>
  );
}
