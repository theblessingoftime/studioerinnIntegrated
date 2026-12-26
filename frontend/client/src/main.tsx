import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App";
import { initAnalytics } from "./lib/analytics";
import "./index.css";

initAnalytics();

const container = document.getElementById("root")!;
// SSG（aws-v6.14.0）：伺服器送來的 HTML 已經有這一頁的內容（scripts/prerender.mjs 產生），
// 用 hydrateRoot 接手：沿用現有的畫面，只把事件綁上去，不重畫一次。
// root 是空的（舊版 build、找不到預先產生的檔案）就照舊用 createRoot 從頭畫
if (container.hasChildNodes()) {
  hydrateRoot(container, <App />);
} else {
  createRoot(container).render(<App />);
}
