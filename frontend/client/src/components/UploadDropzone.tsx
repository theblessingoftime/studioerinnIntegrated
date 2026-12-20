// 三個工具頁共用的上傳框：點擊、拖曳、鍵盤（Tab 移過來，按 Enter 或空白鍵）都能選檔案。
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Upload } from "lucide-react";

interface UploadDropzoneProps {
  title: string;
  accept: string;
  onFiles: (files: FileList | null) => void;
  // 標題下方的說明
  children: ReactNode;
}

export function UploadDropzone({ title, accept, onFiles, children }: UploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    if (inputRef.current) {
      inputRef.current.click();
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPicker();
    }
  };

  let stateClass = "border-slate-300 bg-white hover:border-indigo-300 hover:bg-slate-50";
  if (isDragging) {
    stateClass = "border-indigo-400 bg-indigo-50/50";
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 ${stateClass}`}
        onDragOver={e => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={e => {
          e.preventDefault();
          setIsDragging(false);
          onFiles(e.dataTransfer.files);
        }}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
      >
        <div className="w-14 h-14 bg-indigo-50 text-indigo-500 rounded-full flex items-center justify-center mx-auto mb-4">
          <Upload className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-medium text-slate-900 mb-1">{title}</h3>
        {children}
      </div>
      <input
        type="file"
        ref={inputRef}
        aria-label={title}
        onChange={e => {
          onFiles(e.target.files);
          // 清空選擇：不清的話，刪除後再選同一個檔案，瀏覽器不會觸發 change
          e.target.value = "";
        }}
        multiple
        accept={accept}
        className="hidden"
      />
    </>
  );
}
