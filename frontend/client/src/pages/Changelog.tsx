// 更新日誌頁（資料在 lib/changelog.ts）。
//
// v6.11.2 起：最新 RECENT_COUNT 筆直接顯示，較早的收在「查看較早的更新」裡，依大版號（aws-v6、aws-v5…）分組。
// 為什麼不拆成每個大版號一頁（Robert 2026/12/24 決定）：v1～v5 每個版號只有 0～1 筆，拆開後頁面內容太少，
// 對搜尋不利；而且每多一頁都要加進 seo.ts 與 sitemap。維持一個網址、收合舊紀錄就好。
// 用 <details>：瀏覽器內建的展開／收合，鍵盤和螢幕報讀器都能用，不用寫程式記狀態。
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import { ChevronDown, ChevronRight } from "lucide-react";
import { changelogCategories, changelogEntries, type ChangelogEntry } from "@/lib/changelog";
import { pickText, type LocalizedText } from "@/lib/i18n";

// 最上面直接顯示幾筆
const RECENT_COUNT = 5;

const TEXT = {
  older: { zh: "查看較早的更新（{n} 筆）", en: "Show earlier updates ({n})" },
} satisfies Record<string, LocalizedText>;

interface VersionGroup {
  major: string;
  entries: ChangelogEntry[];
}

// "aws-v6.11.2" → "aws-v6"；舊格式 "aws-v6" 也是 "aws-v6"；沒有版號的放進「其他」
function getMajorVersion(version: string | null) {
  if (!version) {
    return "—";
  }
  const match = /^aws-v\d+/.exec(version);
  if (!match) {
    return version;
  }
  return match[0];
}

// 陣列本來就是新的在前，所以分組後順序也是新的在前
function groupByMajor(entries: ChangelogEntry[]): VersionGroup[] {
  const groups: VersionGroup[] = [];
  entries.forEach((entry) => {
    const major = getMajorVersion(entry.version);
    const last = groups[groups.length - 1];
    if (last && last.major === major) {
      last.entries.push(entry);
      return;
    }
    groups.push({ major, entries: [entry] });
  });
  return groups;
}

// 分組標題旁的日期：最舊～最新；只有一天就只寫一天
function getDateRange(entries: ChangelogEntry[]) {
  const newest = entries[0].date;
  const oldest = entries[entries.length - 1].date;
  if (newest === oldest) {
    return newest;
  }
  return `${oldest}～${newest}`;
}

// nested：放在版號分組底下時，每筆的標題降一級（h3），標題層級才不會跳
function EntryList({ entries, nested = false }: { entries: ChangelogEntry[]; nested?: boolean }) {
  const { t } = useLanguage();
  let Title: "h2" | "h3" = "h2";
  if (nested) {
    Title = "h3";
  }
  return (
    <ol className="relative border-l border-slate-200 ml-2 space-y-10">
      {entries.map((entry) => {
        const category = changelogCategories[entry.category];
        return (
          <li key={`${entry.date}-${entry.title.en}`} className="ml-6">
            <span className="absolute -left-1.5 mt-1.5 w-3 h-3 rounded-full bg-white border-2 border-indigo-400"></span>
            <div className="flex flex-wrap items-center gap-2 text-sm mb-2">
              <time className="text-slate-400">{entry.date}</time>
              <span className={`border text-xs font-semibold rounded-full px-2.5 py-0.5 ${category.className}`}>
                {t(category.zh, category.en)}
              </span>
              {entry.version && <span className="font-mono text-xs text-slate-400">{entry.version}</span>}
            </div>
            <Title className="text-lg font-semibold text-slate-900 mb-1">{t(entry.title.zh, entry.title.en)}</Title>
            <p className="text-slate-600 leading-relaxed">{t(entry.description.zh, entry.description.en)}</p>
          </li>
        );
      })}
    </ol>
  );
}

export default function Changelog() {
  const { t, lang } = useLanguage();
  const recent = changelogEntries.slice(0, RECENT_COUNT);
  const older = changelogEntries.slice(RECENT_COUNT);
  const olderGroups = groupByMajor(older);

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />

      <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-3xl">
        <div className="flex items-center space-x-2 text-sm text-slate-400 mb-8">
          <Link href="/" className="hover:text-slate-600 transition-colors">{t("首頁", "Home")}</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-600 font-medium">{t("更新日誌", "Changelog")}</span>
        </div>

        <h1 className="text-3xl font-bold text-slate-900 mb-4">{t("更新日誌", "Changelog")}</h1>
        <p className="text-slate-600 leading-relaxed mb-10">
          {t("記錄 StudioErinn 的新功能與改善。", "New features and improvements to StudioErinn.")}
        </p>

        <EntryList entries={recent} />

        {older.length > 0 && (
          <details className="group mt-12">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 [&::-webkit-details-marker]:hidden">
              <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
              {pickText(TEXT.older, lang).replace("{n}", String(older.length))}
            </summary>
            <div className="mt-10 space-y-12">
              {olderGroups.map((group) => (
                <section key={group.major}>
                  <h2 className="mb-6 flex flex-wrap items-baseline gap-x-3 text-base font-semibold text-slate-900">
                    <span className="font-mono">{group.major}</span>
                    <span className="text-sm font-normal text-slate-400">{getDateRange(group.entries)}</span>
                  </h2>
                  <EntryList entries={group.entries} nested />
                </section>
              ))}
            </div>
          </details>
        )}
      </main>

      <Footer />
    </div>
  );
}
