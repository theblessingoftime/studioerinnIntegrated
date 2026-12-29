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
  // aws-v6.21.0：做到一半回報進度（PDF 壓縮）。有這個欄位的訊息不是最後結果
  progress?: unknown;
}

// 超過時間還沒做完：Worker 已經被關掉（aws-v6.16.0）
export class WorkerTimeoutError extends Error {
  constructor() {
    super("worker timed out");
    this.name = "WorkerTimeoutError";
  }
}

// timeoutMs（aws-v6.16.0 起，選填）：處理使用者給的檔案（例如 PDF）時，壞檔可能讓 Worker 一直算下去，
// 畫面會一直轉圈。設了時間就在時間到時關掉 Worker、回 WorkerTimeoutError。不設 = 跟以前一樣一直等
// onProgress（aws-v6.21.0 起，選填）：Worker 送來 { progress } 時呼叫，而且計時重新開始，
// 所以 timeoutMs 變成「多久沒有任何進度就放棄」，大檔案慢慢做也不會被誤判成卡住
export function runWorkerTask<T>(
  createWorker: () => Worker,
  message: unknown,
  transfer: Transferable[],
  timeoutMs?: number,
  onProgress?: (progress: unknown) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = createWorker();
    } catch (err) {
      reject(err);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (timer !== null) {
        clearTimeout(timer);
      }
      worker.terminate();
    };
    const startTimer = () => {
      if (timeoutMs === undefined) {
        return;
      }
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        worker.terminate();
        reject(new WorkerTimeoutError());
      }, timeoutMs);
    };
    worker.onmessage = (event: MessageEvent<WorkerReply<T>>) => {
      const reply = event.data;
      if (reply.progress !== undefined && onProgress !== undefined) {
        startTimer();
        onProgress(reply.progress);
        return;
      }
      finish();
      if (reply.error !== undefined || reply.result === undefined) {
        reject(new Error(reply.error || "worker returned no result"));
        return;
      }
      resolve(reply.result);
    };
    worker.onerror = (event) => {
      finish();
      reject(new Error(event.message || "worker failed"));
    };
    startTimer();
    worker.postMessage(message, transfer);
  });
}

// tsconfig 的型別是給網頁用的（lib: dom），Worker 檔案裡的 self 型別不對，
// 只宣告 Worker 實際用到的兩個成員
export interface WorkerScope<Request> {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
}
