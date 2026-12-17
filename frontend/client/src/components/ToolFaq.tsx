// 工具頁最下方的「常見問題」。內容在 lib/scenarios.ts 的 faqItems，用 tools 欄位決定出現在哪些頁面。
// 跟情境卡片一樣用 <details> 收合：收起來時文字仍在網頁裡，Google 讀得到。
// 文字用 pickText（lib/i18n.ts），之後加語言只要補資料。
import { ChevronDown, HelpCircle } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { pickText } from "@/lib/i18n";
import { getFaqForTool, type ToolKey } from "@/lib/scenarios";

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
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
