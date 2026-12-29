import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { Product } from "@/lib/products";
import { ImageDown, FileImage, FileText, FileAudio, FileDown, Files, Music, Video, BookOpen, TrendingUp, Box, type LucideIcon } from "lucide-react";

const iconMap: Record<string, LucideIcon> = {
  ImageDown,
  FileImage,
  FileText,
  FileAudio,
  FileDown,
  Files,
  Music,
  Video,
  BookOpen,
  TrendingUp,
};

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { t } = useLanguage();
  const IconComponent = iconMap[product.icon] || Box;

  return (
    <Link href={product.url} className="block group h-full">
      <div className="bg-white border border-slate-200 rounded-lg p-4 md:p-5 h-full flex flex-col transition-all duration-150 hover:shadow-md hover:border-indigo-200 hover:-translate-y-px">
        <div className="flex items-center space-x-3 mb-2 md:mb-4">
          <div className="w-10 h-10 shrink-0 bg-indigo-50 rounded-lg flex items-center justify-center">
            <IconComponent className="w-5 h-5 text-indigo-600" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
            {t(product.title.zh, product.title.en)}
          </h3>
        </div>

        <p className="text-sm text-slate-500 leading-relaxed md:mb-6 flex-grow">
          {t(product.description.zh, product.description.en)}
        </p>

        <div className="hidden md:flex flex-wrap gap-2 mt-auto">
          {product.tags.map((tag, i) => (
            <span
              key={i}
              className="px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100"
            >
              {t(tag.zh, tag.en)}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}
