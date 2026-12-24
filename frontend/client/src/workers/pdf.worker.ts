// 在背景執行緒組合 PDF（aws-v6.11.0），實際的工作在 lib/pdfAssemble.ts
import { assemblePdf, type PdfPageInput } from "@/lib/pdfAssemble";
import type { PdfLayoutOptions } from "@/lib/pdfLayout";
import type { WorkerScope } from "@/lib/workerTask";

interface PdfRequest {
  pages: PdfPageInput[];
  options: PdfLayoutOptions;
}

const scope = self as unknown as WorkerScope<PdfRequest>;

scope.onmessage = async (event) => {
  try {
    const pdf = await assemblePdf(event.data.pages, event.data.options);
    scope.postMessage({ result: pdf }, [pdf]);
  } catch (err) {
    scope.postMessage({ error: String(err) }, []);
  }
};
