// 把 lib/blog.ts 的 blocks 畫成文章內文。新增區塊種類時，這裡和 BlogBlock 型別要一起改
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import type { BlogBlock, BlogListItem, BlogTableCell } from "@/lib/blog";
import { pickText } from "@/lib/i18n";

function ListItem({ item, lang }: { item: BlogListItem; lang: string }) {
  return (
    <li>
      {item.lead && <strong className="text-slate-900">{pickText(item.lead, lang)}</strong>}
      {pickText(item.text, lang)}
    </li>
  );
}

function TableCellContent({ cell, lang }: { cell: BlogTableCell; lang: string }) {
  const text = pickText(cell.text, lang);
  if (cell.url) {
    return (
      <a href={cell.url} target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-600 hover:underline">
        {text}
      </a>
    );
  }
  return <>{text}</>;
}

function Block({ block, lang }: { block: BlogBlock; lang: string }) {
  switch (block.type) {
    case "heading":
      return <h2 className="text-xl font-semibold text-slate-900 mt-10 mb-4">{pickText(block.text, lang)}</h2>;

    case "paragraph":
      return <p>{pickText(block.text, lang)}</p>;

    case "list": {
      const items = block.items.map((item) => <ListItem key={item.text.en} item={item} lang={lang} />);
      if (block.ordered) {
        return <ol className="list-decimal pl-6 space-y-2">{items}</ol>;
      }
      return <ul className="list-disc pl-6 space-y-2">{items}</ul>;
    }

    case "table":
      // 手機螢幕放不下四欄：表格自己左右捲動，不會撐開整個頁面
      return (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[640px] text-sm text-left">
            <thead className="bg-slate-50 text-slate-900">
              <tr>
                {block.headers.map((header) => (
                  <th key={header.en} scope="col" className="px-4 py-3 font-semibold">{pickText(header, lang)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {block.rows.map((row) => (
                <tr key={row[0].text.en}>
                  {row.map((cell, index) => (
                    <td key={block.headers[index].en} className="px-4 py-3 align-top first:whitespace-nowrap">
                      <TableCellContent cell={cell} lang={lang} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "link":
      return (
        <p>
          <Link href={block.path} className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline">
            {pickText(block.text, lang)}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </p>
      );
  }
}

export function BlogContent({ blocks }: { blocks: BlogBlock[] }) {
  const { lang } = useLanguage();

  return (
    <div className="space-y-6 text-slate-600 leading-relaxed">
      {blocks.map((block, index) => (
        // 文章內容是固定的資料，不會重新排序，用 index 當 key 是安全的
        <Block key={index} block={block} lang={lang} />
      ))}
    </div>
  );
}
