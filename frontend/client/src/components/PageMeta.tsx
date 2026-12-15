import { useEffect } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { canonicalUrl, findPageMeta, notFoundMeta } from "@/lib/seo";

// 在 <head> 找一個 <meta>／<link>，沒有就建立一個，再設定它的值
function setHeadTag(selector: string, create: () => HTMLElement, attribute: string, value: string) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = create();
    document.head.appendChild(element);
  }
  element.setAttribute(attribute, value);
}

function setMetaByName(name: string, content: string) {
  setHeadTag(
    `meta[name="${name}"]`,
    () => {
      const meta = document.createElement("meta");
      meta.setAttribute("name", name);
      return meta;
    },
    "content",
    content
  );
}

function setMetaByProperty(property: string, content: string) {
  setHeadTag(
    `meta[property="${property}"]`,
    () => {
      const meta = document.createElement("meta");
      meta.setAttribute("property", property);
      return meta;
    },
    "content",
    content
  );
}

// 切換頁面或語言時，更新 <head> 裡的標題、描述、正式網址。
// 第一次打開網頁時，後端已經把這些填進 index.html（給不執行 JS 的 LINE、Facebook 看）；
// 之後在網站裡點連結換頁不會再向伺服器要 HTML，所以由這裡負責更新（給 Google 和瀏覽器分頁標題）
export function PageMeta() {
  const [location] = useLocation();
  const { lang, t } = useLanguage();

  useEffect(() => {
    let meta = findPageMeta(location);
    let isNotFound = false;
    if (!meta) {
      meta = notFoundMeta;
      isNotFound = true;
    }

    const title = t(meta.title.zh, meta.title.en);
    const description = t(meta.description.zh, meta.description.en);

    document.title = title;
    setMetaByName("description", description);
    setMetaByProperty("og:title", title);
    setMetaByProperty("og:description", description);

    if (lang === "zh") {
      document.documentElement.lang = "zh-Hant-TW";
    } else {
      document.documentElement.lang = "en";
    }

    const robots = document.head.querySelector('meta[name="robots"]');
    if (isNotFound) {
      setMetaByName("robots", "noindex");
      return;
    }
    // 從 404 頁點回正常頁面時，要把 noindex 拿掉
    if (robots) {
      robots.remove();
    }

    const url = canonicalUrl(meta.path);
    setHeadTag(
      'link[rel="canonical"]',
      () => {
        const link = document.createElement("link");
        link.setAttribute("rel", "canonical");
        return link;
      },
      "href",
      url
    );
    setMetaByProperty("og:url", url);
  }, [location, lang, t]);

  return null;
}
