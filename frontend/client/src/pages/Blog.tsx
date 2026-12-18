import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { BlogCategoryTag } from "@/components/BlogCategoryTag";
import { useLanguage } from "@/contexts/LanguageContext";
import { blogPostPath, blogPosts } from "@/lib/blog";
import { pickText } from "@/lib/i18n";
import { Link } from "wouter";
import { ArrowRight, ChevronRight } from "lucide-react";

const TEXT = {
  home: { zh: "首頁", en: "Home" },
  blog: { zh: "部落格", en: "Blog" },
  intro: {
    zh: "StudioErinn 的故事、開發過程，以及工具的使用指南。",
    en: "The story behind StudioErinn, how it's built, and guides to using the tools.",
  },
  author: { zh: "Robert Lin 撰寫", en: "By Robert Lin" },
  read: { zh: "閱讀文章", en: "Read more" },
};

export default function Blog() {
  const { lang } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-5xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">{pickText(TEXT.home, lang)}</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{pickText(TEXT.blog, lang)}</span>
        </div>

        <h1 className="text-3xl font-bold text-slate-900 mb-4">{pickText(TEXT.blog, lang)}</h1>
        <p className="text-slate-600 leading-relaxed mb-10">{pickText(TEXT.intro, lang)}</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {blogPosts.map((post) => (
            // 整張卡片都能點：連結用 after:absolute 蓋住整張卡片，但 HTML 裡只有標題是連結，螢幕閱讀器比較好讀
            <article
              key={post.slug}
              className="relative flex flex-col rounded-xl border border-slate-200 p-6 shadow-sm transition-colors hover:border-indigo-300"
            >
              <div className="flex items-center gap-3 text-sm mb-3">
                <BlogCategoryTag category={post.category} />
                <time className="text-slate-500">{post.date}</time>
              </div>
              <h2 className="text-xl font-semibold text-slate-900 leading-snug mb-3">
                <Link href={blogPostPath(post)} className="after:absolute after:inset-0">
                  {pickText(post.title, lang)}
                </Link>
              </h2>
              <p className="text-slate-600 leading-relaxed mb-6">{pickText(post.summary, lang)}</p>
              <div className="mt-auto flex items-center justify-between text-sm">
                <span className="text-slate-500">{pickText(TEXT.author, lang)}</span>
                <span className="inline-flex items-center gap-1 font-medium text-indigo-600">
                  {pickText(TEXT.read, lang)}
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </article>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}
