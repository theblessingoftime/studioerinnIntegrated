// 工具頁最下方的「常見問題」。內容在 lib/scenarios.ts 的 faqItems，用 tools 欄位決定出現在哪些頁面。
// 跟情境卡片一樣用 <details> 收合：收起來時文字仍在網頁裡，Google 讀得到。
// 文字用 pickText（lib/i18n.ts），之後加語言只要補資料。
import { ArrowRight, ChevronDown, ExternalLink, HelpCircle } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { pickText } from "@/lib/i18n";
import { getFaqForTool, type FaqGuide, type ToolKey } from "@/lib/scenarios";

// 逐項對照：手機一項一項往下排，電腦每列三項，不用左右滑動
function Guide({ guide, lang }: { guide: FaqGuide; lang: string }) {
  return (
    <div className="pt-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
        {guide.items.map((item) => (
          <div key={item.title.zh}>
            <h3 className="font-semibold text-slate-900">{pickText(item.title, lang)}</h3>
            <dl className="mt-1 space-y-0.5">
              {item.rows.map((row) => (
                <div key={row.label.zh} className="flex gap-2">
                  <dt className="w-20 shrink-0 text-slate-400">{pickText(row.label, lang)}</dt>
                  <dd className="min-w-0">{pickText(row.value, lang)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <p className="mt-5 text-xs text-slate-500">{pickText(guide.note, lang)}</p>
      <ul className="mt-2 space-y-1 text-xs">
        {guide.sources.map((source) => (
          <li key={source.url}>
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-start gap-1 text-indigo-600 hover:underline"
            >
              <ExternalLink className="w-3 h-3 mt-0.5 shrink-0" />
              {pickText(source.label, lang)}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ToolFaq({ tool }: { tool: ToolKey }) {
  const { lang } = useLanguage();
  const items = getFaqForTool(tool);
  if (items.length === 0) {
    return null;
  }
  const headingId = `${tool}-faq-heading`;

  return (
    <section aria-labelledby={headingId} className="mt-12">
      <div className="flex items-center gap-2 mb-4">
        <HelpCircle className="w-5 h-5 text-indigo-500" />
        <h2 id={headingId} className="text-lg font-semibold text-slate-900">
          {pickText({ zh: "常見問題", en: "FAQ" }, lang)}
        </h2>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
        {items.map((item) => (
          <details key={item.id} className="group px-5 py-4">
            <summary className="flex items-center justify-between gap-4 cursor-pointer list-none font-medium text-slate-900 select-none [&::-webkit-details-marker]:hidden">
              <span>{pickText(item.question, lang)}</span>
              <ChevronDown className="w-4 h-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 space-y-2 text-sm text-slate-600 leading-relaxed">
              {item.answer.map((paragraph) => (
                <p key={paragraph.zh}>{pickText(paragraph, lang)}</p>
              ))}
              {item.guide && <Guide guide={item.guide} lang={lang} />}
              {item.article && (
                <p>
                  <Link
                    href={item.article.path}
                    className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                  >
                    {pickText(item.article.label, lang)}
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                </p>
              )}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
