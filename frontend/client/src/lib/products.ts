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
  { id: "media-tools", title: { zh: "媒體處理工具", en: "Media Tools" }, description: { zh: "圖片壓縮、JPG 轉 PDF、PDF 合併、PDF 轉 JPG、PDF 壓縮、音樂與影片轉檔、影片轉 MP3 工具", en: "Image compression, JPG to PDF, PDF merging, PDF to JPG, PDF compression, audio & video conversion, and video to MP3 tools" }, productCount: 8 },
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
    id: "pdf-merge", slug: "pdf-merge",
    title: { zh: "PDF 合併", en: "Merge PDF" },
    description: { zh: "把多個 PDF 照順序合併成一個檔案，頁面原封不動。在你的裝置上處理，不用上傳。", en: "Combine several PDFs into one file in the order you choose, with pages kept as they are. Processed on your device, with no upload." },
    tags: [{ zh: "PDF", en: "PDF" }, { zh: "合併", en: "Merge" }],
    category: "media-tools", icon: "Files", url: "/pdf-merge",
    features: [{ zh: "多檔合併", en: "Combine files" }, { zh: "調整順序", en: "Reorder files" }, { zh: "不重新壓縮", en: "No recompression" }],
  },
  {
    id: "pdf-to-jpg", slug: "pdf-to-jpg",
    title: { zh: "PDF 轉 JPG", en: "PDF to JPG" },
    description: { zh: "把 PDF 每一頁存成一張 JPG，可以選 150 或 300 dpi。在你的裝置上處理，不用上傳。", en: "Save every page of a PDF as a JPG, at 150 or 300 dpi. Processed on your device, with no upload." },
    tags: [{ zh: "PDF", en: "PDF" }, { zh: "圖片", en: "Image" }, { zh: "JPG", en: "JPG" }],
    category: "media-tools", icon: "FileImage", url: "/pdf-to-jpg",
    features: [{ zh: "每頁一張", en: "One image per page" }, { zh: "150／300 dpi", en: "150 / 300 dpi" }, { zh: "密碼 PDF", en: "Password PDFs" }],
  },
  {
    id: "pdf-compress", slug: "pdf-compress",
    title: { zh: "PDF 壓縮", en: "Compress PDF" },
    description: { zh: "重新壓縮 PDF 裡的照片和掃描頁，讓檔案變小，也能壓到指定大小，文字還能選取。在你的裝置上處理，不用上傳。", en: "Shrink a PDF by recompressing its photos and scanned pages, even down to a target size. Text can still be selected. Processed on your device, with no upload." },
    tags: [{ zh: "PDF", en: "PDF" }, { zh: "壓縮", en: "Compress" }],
    category: "media-tools", icon: "FileDown", url: "/pdf-compress",
    features: [{ zh: "壓到指定大小", en: "Target size" }, { zh: "文字可選取", en: "Text stays selectable" }, { zh: "免上傳", en: "No upload" }],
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
    description: { zh: "把影片壓小，或轉成 MP4、WebM、MOV、AVI、WMV，也能把一小段做成 GIF。", en: "Shrink videos, convert them to MP4, WebM, MOV, AVI, or WMV, or turn a short clip into a GIF." },
    tags: [{ zh: "影片", en: "Video" }, { zh: "格式轉換", en: "Format" }, { zh: "MP4/WebM", en: "MP4/WebM" }],
    category: "media-tools", icon: "Video", url: "/video",
    features: [{ zh: "畫質調整", en: "Quality control" }, { zh: "尺寸縮放", en: "Resize" }, { zh: "轉成 GIF", en: "Make a GIF" }],
  },
  {
    id: "video-to-mp3", slug: "video-to-mp3",
    title: { zh: "影片轉 MP3", en: "Video to MP3" },
    description: { zh: "把影片的聲音存成 MP3 或 M4A。在你的裝置上處理，影片不用上傳。", en: "Save the sound from a video as MP3 or M4A. Processed on your device, with no upload." },
    tags: [{ zh: "影片", en: "Video" }, { zh: "音樂", en: "Audio" }, { zh: "MP3/M4A", en: "MP3/M4A" }],
    category: "media-tools", icon: "FileAudio", url: "/video-to-mp3",
    features: [{ zh: "取出聲音", en: "Extract audio" }, { zh: "音質選擇", en: "Choose quality" }, { zh: "免上傳", en: "No upload" }],
  },
];
