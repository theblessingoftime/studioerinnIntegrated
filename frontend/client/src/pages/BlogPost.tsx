import { useEffect } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { BlogCategoryTag } from "@/components/BlogCategoryTag";
import { BlogContent } from "@/components/BlogContent";
import { useLanguage } from "@/contexts/LanguageContext";
import { findBlogPost } from "@/lib/blog";
import { pickText } from "@/lib/i18n";
import NotFound from "@/pages/NotFound";
import { Link, useParams } from "wouter";
import { ArrowLeft, ChevronRight } from "lucide-react";

const TEXT = {
  home: { zh: "首頁", en: "Home" },
  blog: { zh: "部落格", en: "Blog" },
  author: { zh: "Robert Lin 撰寫", en: "By Robert Lin" },
  back: { zh: "回到部落格", en: "Back to the blog" },
};

export default function BlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const { lang } = useLanguage();

  // SPA 換頁不會自動回到頂端：從列表或工具頁中間點進來時，要從文章開頭開始看
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  const post = findBlogPost(slug);
  if (!post) {
    return <NotFound />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-3xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">{pickText(TEXT.home, lang)}</Link>
          <ChevronRight className="w-4 h-4" />
          <Link href="/blog" className="hover:text-slate-600 transition-colors">{pickText(TEXT.blog, lang)}</Link>
        </div>

        <article>
          <div className="flex flex-wrap items-center gap-3 text-sm mb-4">
            <BlogCategoryTag category={post.category} />
            <time className="text-slate-500">{post.date}</time>
            <span className="text-slate-500">{pickText(TEXT.author, lang)}</span>
          </div>
          <h1 className="text-3xl font-bold text-slate-900 leading-snug mb-8">{pickText(post.title, lang)}</h1>
          <BlogContent blocks={post.blocks} />
        </article>

        <div className="mt-12 pt-6 border-t border-slate-200">
          <Link href="/blog" className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-indigo-600">
            <ArrowLeft className="w-4 h-4" />
            {pickText(TEXT.back, lang)}
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
