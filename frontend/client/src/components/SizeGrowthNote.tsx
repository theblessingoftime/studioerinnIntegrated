// 轉完比原檔大時的提示（圖片、影片頁共用），文字與判斷在 lib/sizeGrowth.ts

import { pickText } from "@/lib/i18n";
import { getSizeGrowthHint } from "@/lib/sizeGrowth";

type SizeGrowthNoteProps = {
  tool: "image" | "video";
  format?: string;
  originalSize: number;
  outputSize?: number;
  usedTargetSize: boolean;
  lang: string;
};

export function SizeGrowthNote({ tool, format, originalSize, outputSize, usedTargetSize, lang }: SizeGrowthNoteProps) {
  if (!outputSize || !format) {
    return null;
  }
  const hint = getSizeGrowthHint({ tool, format, originalSize, outputSize, usedTargetSize });
  if (!hint) {
    return null;
  }
  return <p className="text-xs text-amber-700 mt-1">{pickText(hint, lang)}</p>;
}
