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
  { id: "media-tools", title: { zh: "媒體處理工具", en: "Media Tools" }, description: { zh: "圖片壓縮、JPG 轉 PDF、音樂與影片轉檔工具", en: "Image compression, JPG to PDF, audio & video conversion tools" }, productCount: 4 },
];

export const products: Product[] = [
  {
    id: "image-compress", slug: "image-compress",
    title: { zh: "圖片壓縮與轉換", en: "Image Compress & Convert" },
    description: { zh: "把圖片壓小，或轉成 JPG、PNG、WebP，也能壓到指定大小。照片在你的裝置上處理，不用上傳。", en: "Shrink images or convert them to JPG, PNG, or WebP, even down to a target file size. Photos are processed on your device, with no upload." },
    tags: [{ zh: "圖片", en: "Image" }, { zh: "壓縮", en: "Compress" }, { zh: "HEIC", en: "HEIC" }],
    category: "media-tools", icon: "ImageDown", url: "/compress",
    features: [{ zh: "格式轉換", en: "Format conversion" }, { zh: "品質調整", en: "Quality control" }, { zh: "HEIC 支援", en: "HEIC support" }],
  },
  {
    id: "jpg-to-pdf", slug: "jpg-to-pdf",
    title: { zh: "JPG 轉 PDF", en: "JPG to PDF" },
    description: { zh: "把多張照片照順序合成一個 PDF，可以選 A4，也能壓到指定大小。在你的裝置上處理，不用上傳。", en: "Combine photos into one PDF in the order you choose, on A4 pages or down to a target size. Processed on your device, with no upload." },
    tags: [{ zh: "PDF", en: "PDF" }, { zh: "圖片", en: "Image" }, { zh: "合併", en: "Merge" }],
    category: "media-tools", icon: "FileText", url: "/jpg-to-pdf",
    features: [{ zh: "多張合併", en: "Combine photos" }, { zh: "調整順序", en: "Reorder pages" }, { zh: "壓到指定大小", en: "Target size" }],
  },
  {
    id: "music-converter", slug: "music-converter",
    title: { zh: "音樂格式轉換", en: "Music Converter" },
    description: { zh: "MP3、AAC、ALAC、WAV、FLAC 等格式互轉，可以自己選音質。", en: "Convert between MP3, AAC, ALAC, WAV, FLAC, and more, at the quality you choose." },
    tags: [{ zh: "音樂", en: "Music" }, { zh: "格式轉換", en: "Format" }, { zh: "MP3/FLAC", en: "MP3/FLAC" }],
    category: "media-tools", icon: "Music", url: "/music",
    features: [{ zh: "多格式支援", en: "Multi-format" }, { zh: "音質保留", en: "Quality preserved" }, { zh: "伺服器處理", en: "Server processing" }],
  },
  {
    id: "video-converter", slug: "video-converter",
    title: { zh: "影片格式轉換", en: "Video Converter" },
    description: { zh: "把影片壓小，或轉成 MP4、WebM、MOV、AVI、WMV，轉好就能下載。", en: "Shrink videos or convert them to MP4, WebM, MOV, AVI, or WMV, ready to download." },
    tags: [{ zh: "影片", en: "Video" }, { zh: "格式轉換", en: "Format" }, { zh: "MP4/WebM", en: "MP4/WebM" }],
    category: "media-tools", icon: "Video", url: "/video",
    features: [{ zh: "畫質調整", en: "Quality control" }, { zh: "尺寸縮放", en: "Resize" }, { zh: "伺服器處理", en: "Server processing" }],
  },
];
