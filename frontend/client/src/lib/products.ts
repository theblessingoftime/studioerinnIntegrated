export interface Product {
  id: string;
  slug: string;
  title: { zh: string; en: string };
  description: { zh: string; en: string };
  tags: { zh: string; en: string }[];
  category: string;
  icon: string;
  url: string;
  features: { zh: string; en: string }[];
}
export interface Category {
  id: string;
  title: { zh: string; en: string };
  description: { zh: string; en: string };
  productCount: number;
}

export const categories: Category[] = [
  { id: "media-tools", title: { zh: "媒體處理工具", en: "Media Tools" }, description: { zh: "圖片壓縮、音樂與影片轉檔工具", en: "Image compression, audio & video conversion tools" }, productCount: 3 },
  { id: "ai-collection", title: { zh: "AI 收藏庫", en: "AI Collection" }, description: { zh: "Prompt 與 Skill 收藏、分類與快速搜尋", en: "Prompt & Skill collection, organization & quick search" }, productCount: 1 },
  { id: "gaming", title: { zh: "遊戲工具", en: "Gaming Tools" }, description: { zh: "寶可夢卡牌價格追蹤與市場分析", en: "Pokémon card price tracking and market analysis" }, productCount: 1 },
];

export const products: Product[] = [
  {
    id: "image-compress", slug: "image-compress",
    title: { zh: "圖片壓縮與轉換", en: "Image Compress & Convert" },
    description: { zh: "上傳圖片，伺服器端用 sharp 處理，調整品質、解析度與格式（JPG/PNG/WebP），支援 HEIC 上傳自動轉檔。", en: "Upload images for server-side processing with sharp. Adjust quality, resolution, and format (JPG/PNG/WebP), with automatic HEIC conversion support." },
    tags: [{ zh: "圖片", en: "Image" }, { zh: "壓縮", en: "Compress" }, { zh: "HEIC", en: "HEIC" }],
    category: "media-tools", icon: "ImageDown", url: "/compress",
    features: [{ zh: "格式轉換", en: "Format conversion" }, { zh: "品質調整", en: "Quality control" }, { zh: "HEIC 支援", en: "HEIC support" }],
  },
  {
    id: "music-converter", slug: "music-converter",
    title: { zh: "音樂格式轉換", en: "Music Converter" },
    description: { zh: "支援 MP3、AAC、ALAC、WAV、FLAC 等格式互轉，透過伺服器端 ffmpeg 處理，保留音質、快速轉出。", en: "Convert between MP3, AAC, ALAC, WAV, FLAC, and more. Server-side ffmpeg processing preserves quality and converts quickly." },
    tags: [{ zh: "音樂", en: "Music" }, { zh: "格式轉換", en: "Format" }, { zh: "MP3/FLAC", en: "MP3/FLAC" }],
    category: "media-tools", icon: "Music", url: "/music",
    features: [{ zh: "多格式支援", en: "Multi-format" }, { zh: "音質保留", en: "Quality preserved" }, { zh: "伺服器處理", en: "Server processing" }],
  },
  {
    id: "video-converter", slug: "video-converter",
    title: { zh: "影片格式轉換", en: "Video Converter" },
    description: { zh: "上傳影片，壓縮並轉換成 MP4、WebM、MOV、AVI 或 WMV，由伺服器端 ffmpeg 處理後直接下載。", en: "Upload videos, compress and convert to MP4, WebM, MOV, AVI, or WMV, processed server-side with ffmpeg." },
    tags: [{ zh: "影片", en: "Video" }, { zh: "格式轉換", en: "Format" }, { zh: "MP4/WebM", en: "MP4/WebM" }],
    category: "media-tools", icon: "Video", url: "/video",
    features: [{ zh: "畫質調整", en: "Quality control" }, { zh: "尺寸縮放", en: "Resize" }, { zh: "伺服器處理", en: "Server processing" }],
  },
  {
    id: "prompt-collection", slug: "prompt-collection",
    title: { zh: "Prompt / Skill 收藏庫", en: "Prompt & Skill Collection" },
    description: { zh: "整理、分類與快速搜尋你的 AI Prompt 和 Cursor Skill 收藏，支援標籤系統與關鍵字搜尋。", en: "Organize, categorize, and quickly search your AI Prompt and Cursor Skill collections with a tag system and keyword search." },
    tags: [{ zh: "Prompt", en: "Prompt" }, { zh: "收藏庫", en: "Collection" }, { zh: "標籤系統", en: "Tags" }],
    category: "ai-collection", icon: "BookOpen", url: "#",
    features: [{ zh: "標籤分類", en: "Tag system" }, { zh: "關鍵字搜尋", en: "Keyword search" }, { zh: "快速複製", en: "Quick copy" }],
  },
  {
    id: "pokemon-tracker", slug: "pokemon-tracker",
    title: { zh: "寶可夢卡牌價格追蹤器", en: "Pokémon Card Price Tracker" },
    description: { zh: "即時追蹤寶可夢卡牌市場價格變動，支援個人收藏清單與價格提醒，讓你掌握最佳買賣時機。", en: "Track real-time Pokémon card market prices. Supports personal collection lists and price alerts so you can make the best buy/sell decisions." },
    tags: [{ zh: "價格追蹤", en: "Price tracking" }, { zh: "寶可夢", en: "Pokémon" }, { zh: "市場分析", en: "Market analysis" }],
    category: "gaming", icon: "TrendingUp", url: "#",
    features: [{ zh: "即時價格", en: "Real-time prices" }, { zh: "收藏清單", en: "Collection list" }, { zh: "價格提醒", en: "Price alerts" }],
  },
];
