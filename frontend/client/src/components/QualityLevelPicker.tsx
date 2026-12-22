// 圖片、影片頁共用的「品質」選擇器：4 個等級（高畫質／標準／較小／最小）
// 等級怎麼換算成實際參數，見 lib/qualityLevels.ts

import { useLanguage } from "@/contexts/LanguageContext";
import { pickText, type LocalizedText } from "@/lib/i18n";
import { QUALITY_LEVEL_KEYS, QUALITY_LEVEL_LABELS, type QualityLevelKey } from "@/lib/qualityLevels";

type QualityLevelPickerProps = {
  value: QualityLevelKey;
  onChange: (value: QualityLevelKey) => void;
  label: LocalizedText;
  // 停用時（例如有填目標檔案大小）改顯示的文字，例如「自動」
  disabled?: boolean;
  disabledNote?: LocalizedText;
  // 某些格式要換掉個別等級的文字，例如 PNG 的「高畫質（無損）」
  labelOverrides?: Partial<Record<QualityLevelKey, LocalizedText>>;
};

function getLevelLabel(key: QualityLevelKey, labelOverrides: QualityLevelPickerProps["labelOverrides"]) {
  if (labelOverrides && labelOverrides[key]) {
    return labelOverrides[key];
  }
  return QUALITY_LEVEL_LABELS[key];
}

function getButtonClass(isSelected: boolean, disabled: boolean) {
  // min-h-9：手機上較長的文字（例如 PNG 的「高畫質（無損）」）可以換成兩行，不會擠出按鈕
  const base = "min-h-9 px-1 py-1 leading-tight rounded-md border text-sm font-medium transition-colors";
  if (disabled) {
    return `${base} border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed`;
  }
  if (isSelected) {
    return `${base} border-indigo-500 bg-indigo-50 text-indigo-700`;
  }
  return `${base} border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;
}

export function QualityLevelPicker({ value, onChange, label, disabled = false, disabledNote, labelOverrides }: QualityLevelPickerProps) {
  const { lang } = useLanguage();
  const labelText = pickText(label, lang);

  let note = null;
  if (disabled && disabledNote) {
    note = <span className="text-sm text-indigo-600 font-medium">{pickText(disabledNote, lang)}</span>;
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-1.5">
        <span id="quality-level-label" className="block text-sm font-medium text-slate-700">{labelText}</span>
        {note}
      </div>
      <div role="radiogroup" aria-labelledby="quality-level-label" className="grid grid-cols-4 gap-2">
        {QUALITY_LEVEL_KEYS.map((key) => {
          const isSelected = value === key && !disabled;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(key)}
              className={getButtonClass(isSelected, disabled)}
            >
              {pickText(getLevelLabel(key, labelOverrides), lang)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
