// 把一件工作交給 Web Worker 做，做完就關掉這個 Worker（aws-v6.11.0）。
//
// 為什麼用 Worker：PNG 減色、組合 PDF 都要算一陣子，在主執行緒做的話，
// 這段時間畫面不能捲動、按鈕按了沒反應，使用者會以為當掉。
//
// Worker 回傳的格式固定是 { result } 或 { error }（見 workers/ 底下的檔案）。
// createWorker 要在呼叫的地方寫成 new Worker(new URL("…", import.meta.url), { type: "module" })，
// Vite 才認得出那是 Worker 檔案、另外打包。

export interface WorkerReply<T> {
  result?: T;
  error?: string;
}

export function runWorkerTask<T>(createWorker: () => Worker, message: unknown, transfer: Transferable[]): Promise<T> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = createWorker();
    } catch (err) {
      reject(err);
      return;
    }
    worker.onmessage = (event: MessageEvent<WorkerReply<T>>) => {
      worker.terminate();
      const reply = event.data;
      if (reply.error !== undefined || reply.result === undefined) {
        reject(new Error(reply.error || "worker returned no result"));
        return;
      }
      resolve(reply.result);
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "worker failed"));
    };
    worker.postMessage(message, transfer);
  });
}

// tsconfig 的型別是給網頁用的（lib: dom），Worker 檔案裡的 self 型別不對，
// 只宣告 Worker 實際用到的兩個成員
export interface WorkerScope<Request> {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
}
