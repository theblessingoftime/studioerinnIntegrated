// 情境卡片：「常見情境：一鍵套用設定」，放在三個工具頁的上傳框與設定面板下方。
//
// 為什麼放下方（aws-v6.5.3 以前在上方）：情境有 7～10 張，手機上是一張一張往下排，
// 上傳框會被推到第 4～6 個畫面，使用者要滑很久才看得到。
// 改放下方後，上傳框旁邊有連結可以跳過來，套用後會自動捲回上傳框。
//
// 為什麼注意事項用 <details> 收合，而不是點了才顯示：
// <details> 收合時文字仍在網頁裡，Google 讀得到（對 SEO 有幫助）；
// 用 state 控制「點了才 render」的話，沒展開的內容 Google 就看不到。
//
// 地區的處理（「語言」不等於「國家」）：
// - 不依語言隱藏任何情境：住在台灣的外國人用英文介面，也需要台灣的規定
// - 有地區限制的卡片顯示標籤（例如「台灣適用」），並分到同一組、組標題寫明以當地規定為準
// - 哪一組排前面由語言決定（lib/i18n.ts 的 getHomeRegion），例如中文介面台灣組在前
//
// 文字一律用 pickText(LocalizedText, lang)，不用 t(中文, 英文)，之後加日文、韓文只要補資料。
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ExternalLink, MapPin, Sparkles } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { trackEvent } from "@/lib/analytics";
import { getHomeRegion, pickText, regionInfo, type LocalizedText, type RegionCode } from "@/lib/i18n";
import { formatTargetSize } from "@/lib/targetSize";
import { PDF_COMPRESS_LEVEL_LABELS, QUALITY_LEVEL_LABELS, type QualityLevelKey } from "@/lib/qualityLevels";
import type { ImagePreset, MusicPreset, PdfCompressPreset, PdfPreset, Scenario, ToolKey, VideoPreset } from "@/lib/scenarios";

type PresetValues = Record<string, string | number>;

type ScenarioPresetsProps<P extends PresetValues> = {
  tool: ToolKey;
  scenarios: Scenario<P>[];
  // 頁面目前的設定：使用者套用後又手動改設定，卡片就不再顯示「已套用」
  currentPreset: P;
  describePreset: (preset: P, lang: string) => string;
  onApply: (preset: P) => void;
  // 從文章點進來時網址帶的情境 id（lib/toolLinks.ts）：進頁面就套用這張卡片
  linkedScenarioId?: string | null;
};

type ScenarioGroup<P> = {
  region: RegionCode;
  scenarios: Scenario<P>[];
};

const TEXT = {
  heading: { zh: "常見情境：一鍵套用設定", en: "Common scenarios: one-click settings" },
  intro: {
    zh: "選一個最接近你的情況，按「套用」就會自動調好設定，並回到上傳檔案的地方。",
    en: "Pick the situation closest to yours and click Apply. The settings are filled in for you, and you are taken back to the upload area.",
  },
  globalGroup: { zh: "通用情境", en: "General" },
  globalNote: { zh: "各地都適用。", en: "Works anywhere." },
  apply: { zh: "套用", en: "Apply" },
  applied: { zh: "已套用", en: "Applied" },
  jump: { zh: "不知道怎麼設定？看常見情境", en: "Not sure what to choose? See common scenarios" },
  details: { zh: "注意事項與來源", en: "Notes & sources" },
} satisfies Record<string, LocalizedText>;

// 上傳框與設定面板那一區的 id：套用情境後要捲回這裡
export function getWorkspaceId(tool: ToolKey) {
  return `${tool}-workspace`;
}

function getHeadingId(tool: ToolKey) {
  return `${tool}-scenarios-heading`;
}

function scrollToWorkspace(tool: ToolKey) {
  const workspace = document.getElementById(getWorkspaceId(tool));
  if (!workspace) {
    return;
  }
  // 系統設定「減少動態效果」的使用者，直接跳過去，不做捲動動畫
  let behavior: ScrollBehavior = "smooth";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    behavior = "auto";
  }
  workspace.scrollIntoView({ behavior, block: "start" });
}

// 上傳框旁邊的連結：跳到下方的情境卡片
export function ScenarioJumpLink({ tool }: { tool: ToolKey }) {
  const { lang } = useLanguage();
  return (
    <a
      href={`#${getHeadingId(tool)}`}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline"
    >
      <Sparkles className="w-4 h-4 shrink-0" />
      {pickText(TEXT.jump, lang)}
    </a>
  );
}

function isSamePreset(a: PresetValues, b: PresetValues) {
  return Object.keys(a).every((key) => a[key] === b[key]);
}

// 依地區分組；使用者語言對應的地區排第一組，其餘照資料檔出現的順序
function groupByRegion<P>(scenarios: Scenario<P>[], lang: string): ScenarioGroup<P>[] {
  const groups: ScenarioGroup<P>[] = [];
  scenarios.forEach((scenario) => {
    const existing = groups.find((group) => group.region === scenario.region);
    if (existing) {
      existing.scenarios.push(scenario);
    } else {
      groups.push({ region: scenario.region, scenarios: [scenario] });
    }
  });

  const homeRegion = getHomeRegion(lang);
  const homeGroups = groups.filter((group) => group.region === homeRegion);
  const otherGroups = groups.filter((group) => group.region !== homeRegion);
  return [...homeGroups, ...otherGroups];
}

function getGroupTitle(region: RegionCode, lang: string) {
  if (region === "global") {
    return { title: pickText(TEXT.globalGroup, lang), note: pickText(TEXT.globalNote, lang) };
  }
  const info = regionInfo[region];
  return { title: pickText(info.label, lang), note: pickText(info.note, lang) };
}

export function ScenarioPresets<P extends PresetValues>({
  tool,
  scenarios,
  currentPreset,
  describePreset,
  onApply,
  linkedScenarioId,
}: ScenarioPresetsProps<P>) {
  const { lang } = useLanguage();
  const [appliedId, setAppliedId] = useState<string | null>(null);
  // 網址的情境只套用一次：開發模式的 StrictMode 會讓 effect 跑兩次，不擋的話事件會送兩次
  const linkHandled = useRef(false);
  const headingId = getHeadingId(tool);
  const groups = groupByRegion(scenarios, lang);
  // 只有一組（例如音樂頁全是通用情境）時不顯示組標題，畫面比較乾淨
  const showGroupTitles = groups.length > 1;

  // source：card = 按卡片的「套用」；link = 從文章的連結點進來（網址帶 ?scenario=）
  const applyScenario = (scenario: Scenario<P>, source: "card" | "link") => {
    onApply(scenario.preset);
    setAppliedId(scenario.id);
    trackEvent("scenario_apply", { tool, scenario_id: scenario.id, source });
    const title = pickText(scenario.title, lang);
    toast.success(pickText({ zh: `已套用「${title}」的設定`, en: `Applied settings: ${title}` }, lang));
  };

  const handleApply = (scenario: Scenario<P>) => {
    applyScenario(scenario, "card");
    scrollToWorkspace(tool);
  };

  // 從文章點進來：上傳框本來就在畫面上方，所以不捲動
  useEffect(() => {
    if (linkHandled.current || !linkedScenarioId) {
      return;
    }
    linkHandled.current = true;
    const scenario = scenarios.find((item) => item.id === linkedScenarioId);
    if (!scenario) {
      return;
    }
    applyScenario(scenario, "link");
    // 只在進頁面時看一次網址，之後使用者改設定不會再被覆蓋
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedScenarioId]);

  const renderCard = (scenario: Scenario<P>) => {
    const isActive = appliedId === scenario.id && isSamePreset(scenario.preset, currentPreset);
    let cardClass = "bg-white border-slate-200";
    let buttonLabel = pickText(TEXT.apply, lang);
    if (isActive) {
      cardClass = "bg-indigo-50/60 border-indigo-300";
      buttonLabel = pickText(TEXT.applied, lang);
    }
    const hasDetails = scenario.notes.length > 0 || scenario.sources.length > 0;
    let regionLabel = "";
    if (scenario.region !== "global") {
      regionLabel = pickText(regionInfo[scenario.region].label, lang);
    }

    return (
      <article key={scenario.id} className={`flex flex-col rounded-xl border p-4 shadow-sm transition-colors ${cardClass}`}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-medium text-slate-900 leading-snug">{pickText(scenario.title, lang)}</h3>
          {regionLabel !== "" && (
            <span className="inline-flex items-center gap-0.5 shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
              <MapPin className="w-3 h-3" />
              {regionLabel}
            </span>
          )}
        </div>
        <p className="text-xs font-mono text-indigo-600 mt-1">{describePreset(scenario.preset, lang)}</p>
        <p className="text-sm text-slate-600 mt-2">{pickText(scenario.description, lang)}</p>
        {scenario.guide && (
          <Link
            href={scenario.guide.path}
            className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:underline"
          >
            {pickText(scenario.guide.label, lang)}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}

        {hasDetails && (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-slate-500 hover:text-slate-700 select-none">
              {pickText(TEXT.details, lang)}
            </summary>
            {scenario.notes.length > 0 && (
              <ul className="mt-2 space-y-1.5 list-disc pl-5 text-slate-600">
                {scenario.notes.map((note) => (
                  <li key={note.zh}>{pickText(note, lang)}</li>
                ))}
              </ul>
            )}
            {scenario.sources.length > 0 && (
              <ul className="mt-2 space-y-1">
                {scenario.sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-start gap-1 text-indigo-600 hover:text-indigo-700 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span>{pickText(source.label, lang)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}

        <div className="mt-auto pt-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => handleApply(scenario)}
            className="w-full border-indigo-200 text-indigo-700 hover:bg-indigo-50"
          >
            {isActive && <Check className="w-4 h-4" />}
            {buttonLabel}
          </Button>
        </div>
      </article>
    );
  };

  return (
    <section aria-labelledby={headingId} className="mt-12">
      <div className="flex items-center gap-2 mb-1">
        <Sparkles className="w-5 h-5 text-indigo-500" />
        <h2 id={headingId} className="scroll-mt-20 text-lg font-semibold text-slate-900">
          {pickText(TEXT.heading, lang)}
        </h2>
      </div>
      <p className="text-sm text-slate-500 mb-4">{pickText(TEXT.intro, lang)}</p>

      <div className="space-y-6">
        {groups.map((group) => {
          const groupText = getGroupTitle(group.region, lang);
          return (
            <div key={group.region}>
              {showGroupTitles && (
                <div className="mb-3">
                  <h3 className="text-sm font-semibold text-slate-700">{groupText.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{groupText.note}</p>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {group.scenarios.map((scenario) => renderCard(scenario))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ── 卡片上那一行設定摘要，例如「JPEG · 品質：高畫質 · 原始尺寸」 ──

function describeQualityLevel(level: QualityLevelKey, lang: string) {
  const label = QUALITY_LEVEL_LABELS[level];
  return pickText({ zh: `品質：${label.zh}`, en: `Quality: ${label.en}` }, lang);
}

export function describeImagePreset(preset: ImagePreset, lang: string) {
  const parts = [preset.outputFormat.toUpperCase()];
  if (preset.targetSizeKB > 0) {
    const size = formatTargetSize(preset.targetSizeKB);
    parts.push(pickText({ zh: `${size} 以下`, en: `Under ${size}` }, lang));
  } else if (preset.outputFormat === "png") {
    parts.push(pickText({ zh: "無損", en: "Lossless" }, lang));
  } else {
    parts.push(describeQualityLevel(preset.qualityLevel, lang));
  }
  if (preset.maxWidth === "") {
    parts.push(pickText({ zh: "原始尺寸", en: "Original size" }, lang));
  } else {
    parts.push(pickText({ zh: `寬度 ${preset.maxWidth}px`, en: `${preset.maxWidth}px wide` }, lang));
  }
  return parts.join(" · ");
}

// JPG 轉 PDF（aws-v6.11.0），例如「A4 · 窄邊界 · 品質：標準」
export function describePdfPreset(preset: PdfPreset, lang: string) {
  const parts: string[] = [];
  if (preset.pageSize === "a4") {
    parts.push("A4");
  } else {
    parts.push(pickText({ zh: "跟圖片一樣大", en: "Same as image" }, lang));
  }
  if (preset.margin === "narrow") {
    parts.push(pickText({ zh: "窄邊界", en: "Narrow margin" }, lang));
  } else {
    parts.push(pickText({ zh: "無邊界", en: "No margin" }, lang));
  }
  if (preset.targetSizeKB > 0) {
    const size = formatTargetSize(preset.targetSizeKB);
    parts.push(pickText({ zh: `${size} 以下`, en: `Under ${size}` }, lang));
  } else if (preset.qualityLevel === "high") {
    parts.push(pickText({ zh: "原畫質", en: "Original quality" }, lang));
  } else {
    parts.push(describeQualityLevel(preset.qualityLevel, lang));
  }
  return parts.join(" · ");
}

// PDF 壓縮（aws-v6.24.0）：「高畫質上限 · 15 MB 以下」
export function describePdfCompressPreset(preset: PdfCompressPreset, lang: string) {
  const parts: string[] = [];
  const label = pickText(PDF_COMPRESS_LEVEL_LABELS[preset.level], lang).replace("（建議）", "").replace(" (recommended)", "");
  if (preset.targetSizeKB > 0) {
    parts.push(pickText({ zh: `${label}上限`, en: `${label} max` }, lang));
    const size = formatTargetSize(preset.targetSizeKB);
    parts.push(pickText({ zh: `${size} 以下`, en: `Under ${size}` }, lang));
  } else {
    parts.push(label);
  }
  return parts.join(" · ");
}

// 跟後端 audioService 的 qualityToBitrate 同一個公式（64k～320k，四捨五入到 16k）
function qualityToBitrate(quality: number) {
  const raw = 64 + (quality / 100) * 256;
  const rounded = Math.round(raw / 16) * 16;
  return Math.min(320, Math.max(64, rounded));
}

export function describeMusicPreset(preset: MusicPreset, lang: string) {
  const formatLabel = preset.outputFormat.toUpperCase();
  if (preset.outputFormat === "mp3" || preset.outputFormat === "aac") {
    return `${formatLabel} · ${qualityToBitrate(preset.quality)}kbps`;
  }
  return `${formatLabel} · ${pickText({ zh: "無損", en: "Lossless" }, lang)}`;
}

// 影片的最大寬度對應頁面上的解析度選項（1920 = 1080p、1280 = 720p、854 = 480p）
const VIDEO_WIDTH_LABELS: Record<string, string> = {
  "3840": "4K",
  "2560": "2K",
  "1920": "1080p",
  "1280": "720p",
  "854": "480p",
};

export function describeVideoPreset(preset: VideoPreset, lang: string) {
  const parts = [preset.outputFormat.toUpperCase()];
  if (preset.targetSizeKB > 0) {
    const size = formatTargetSize(preset.targetSizeKB);
    parts.push(pickText({ zh: `${size} 以下`, en: `Under ${size}` }, lang));
  } else {
    parts.push(describeQualityLevel(preset.qualityLevel, lang));
  }
  if (preset.maxWidth === "" && preset.targetSizeKB > 0) {
    parts.push(pickText({ zh: "解析度自動", en: "Auto resolution" }, lang));
  } else if (preset.maxWidth === "") {
    parts.push(pickText({ zh: "原始解析度", en: "Original resolution" }, lang));
  } else if (VIDEO_WIDTH_LABELS[preset.maxWidth]) {
    parts.push(VIDEO_WIDTH_LABELS[preset.maxWidth]);
  } else {
    parts.push(pickText({ zh: `寬度 ${preset.maxWidth}px`, en: `${preset.maxWidth}px wide` }, lang));
  }
  return parts.join(" · ");
}
