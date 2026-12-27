// 在背景執行緒檢查、合併 PDF（aws-v6.16.0），實際的工作在 lib/pdfMergeCore.ts
import { inspectPdf, mergePdfs } from "@/lib/pdfMergeCore";
import type { WorkerScope } from "@/lib/workerTask";

type PdfMergeRequest = { kind: "inspect"; file: ArrayBuffer } | { kind: "merge"; files: ArrayBuffer[] };

const scope = self as unknown as WorkerScope<PdfMergeRequest>;

scope.onmessage = async (event) => {
  const request = event.data;
  try {
    if (request.kind === "inspect") {
      const result = await inspectPdf(new Uint8Array(request.file));
      scope.postMessage({ result }, []);
      return;
    }
    const merged = await mergePdfs(request.files.map((file) => new Uint8Array(file)));
    // save() 回傳的 Uint8Array 可能只是較大緩衝區的一部分，這時才複製一份剛好大小的
    // （PDF 可能有上百 MB，能直接轉交就不複製，手機記憶體比較夠）
    let buffer = merged.buffer as ArrayBuffer;
    if (merged.byteOffset !== 0 || merged.byteLength !== merged.buffer.byteLength) {
      buffer = merged.slice().buffer as ArrayBuffer;
    }
    scope.postMessage({ result: buffer }, [buffer]);
  } catch (err) {
    scope.postMessage({ error: String(err) }, []);
  }
};
