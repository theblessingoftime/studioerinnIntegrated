// 在背景執行緒做 PNG 減色（aws-v6.11.0 從主執行緒搬過來），說明見 lib/pngQuantize.ts
import UPNG from "upng-js";
import type { WorkerScope } from "@/lib/workerTask";

interface QuantizeRequest {
  pixels: ArrayBuffer;
  width: number;
  height: number;
  colors: number;
}

const scope = self as unknown as WorkerScope<QuantizeRequest>;

scope.onmessage = (event) => {
  try {
    const { pixels, width, height, colors } = event.data;
    const png = UPNG.encode([pixels], width, height, colors);
    scope.postMessage({ result: png }, [png]);
  } catch (err) {
    scope.postMessage({ error: String(err) }, []);
  }
};
