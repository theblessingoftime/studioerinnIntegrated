// 在瀏覽器裡解碼 HEIC（iPhone 照片），讓 Chrome、Firefox 也不用上傳。
//
// 為什麼需要：只有 Safari 能用 <img> 直接打開 HEIC，其他瀏覽器原本都要上傳到伺服器處理。
//
// 用 libheif-js（libheif 編譯成 WebAssembly）。重點：
// - 遇到 HEIC 才載入（JS 約 30KB＋wasm 約 1.4MB，Nginx 開 gzip 後約 520KB），其他圖片不會下載
// - 授權是 LGPL-3.0：保持獨立檔案、動態載入，使用者可以換掉這個元件；
//   授權全文與原始碼位置在 /licenses/libheif-js.txt，免責聲明頁有連結
// - 執行 WebAssembly 需要 CSP 的 'wasm-unsafe-eval'（見 backend/app.js 的說明）
// - 解碼後的像素是「寬 × 高 × 4 bytes」，4,800 萬像素就要約 190MB，
//   所以先讀檔頭的寬高，超過上限就不解碼（跟後端 imageService.js 的 MAX_HEIC_PIXELS 相同）
// - libheif 解碼時會套用 HEIC 裡的旋轉資訊，直拍照片不會躺著（跟後端 heic-decode 一樣）

// 跟後端 imageService.js 的 MAX_HEIC_PIXELS 相同，改其中一邊時要一起改
export const MAX_HEIC_PIXELS = 30_000_000;

// libheif-js 的型別檔沒有描述 HeifDecoder，這裡只宣告用到的部分
interface HeifImage {
  get_width(): number;
  get_height(): number;
  is_primary(): boolean;
  display(target: { data: Uint8ClampedArray; width: number; height: number }, callback: (result: unknown) => void): void;
  free(): void;
}

interface HeifDecoder {
  decoder: unknown;
  decode(buffer: Uint8Array): HeifImage[];
}

interface Libheif {
  HeifDecoder: new () => HeifDecoder;
  heif_context_free(context: unknown): void;
}

type LibheifFactory = (options: {
  wasmBinary: ArrayBuffer;
  onRuntimeInitialized: () => void;
  onAbort: (reason: unknown) => void;
}) => Libheif;

export class HeicDecodeError extends Error {
  // TOO_MANY_PIXELS：超過 MAX_HEIC_PIXELS，伺服器也不收
  // DECODE_FAILED：載入或解碼失敗（舊瀏覽器、記憶體不夠、檔案壞掉），可以改用上傳試試
  code: "TOO_MANY_PIXELS" | "DECODE_FAILED";

  constructor(code: "TOO_MANY_PIXELS" | "DECODE_FAILED") {
    super(code);
    this.name = "HeicDecodeError";
    this.code = code;
  }
}

let loadingLibheif: Promise<Libheif> | null = null;

// 同一個頁面只載入一次；失敗時清掉，下次再試
function loadLibheif(): Promise<Libheif> {
  if (!loadingLibheif) {
    loadingLibheif = (async () => {
      const [factoryModule, wasmModule] = await Promise.all([
        import("libheif-js/libheif-wasm/libheif.js"),
        import("libheif-js/libheif-wasm/libheif.wasm?url"),
      ]);
      const factory = factoryModule.default as unknown as LibheifFactory;
      // 這個版本的 libheif-js 不會自己下載 wasm（會出現 sync fetching of the wasm failed），
      // 要先下載好再交給它（跟 libheif-js 自己的 wasm.js 做法相同）
      const response = await fetch(wasmModule.default);
      if (!response.ok) {
        throw new Error(`wasm download failed: ${response.status}`);
      }
      const wasmBinary = await response.arrayBuffer();
      // 要等 onRuntimeInitialized 才能用；有 wasmBinary 時通常在 factory 回傳前就完成
      return new Promise<Libheif>((resolve, reject) => {
        let instance: Libheif | null = null;
        let initialized = false;
        instance = factory({
          wasmBinary,
          onRuntimeInitialized: () => {
            initialized = true;
            if (instance) {
              resolve(instance);
            }
          },
          onAbort: (reason) => reject(reason),
        });
        // 初始化在 factory 回傳前就完成時，上面的 onRuntimeInitialized 還拿不到 instance
        if (initialized) {
          resolve(instance);
        }
      });
    })();
    loadingLibheif.catch(() => {
      loadingLibheif = null;
    });
  }
  return loadingLibheif;
}

function pickMainImage(images: HeifImage[]): HeifImage {
  const primary = images.find((image) => image.is_primary());
  if (primary) {
    return primary;
  }
  return images[0];
}

function decodePixels(image: HeifImage, width: number, height: number): Promise<ImageData> {
  const imageData = new ImageData(width, height);
  return new Promise((resolve, reject) => {
    image.display({ data: imageData.data, width, height }, (result) => {
      if (!result) {
        reject(new HeicDecodeError("DECODE_FAILED"));
        return;
      }
      resolve(imageData);
    });
  });
}

export async function decodeHeic(file: Blob): Promise<ImageData> {
  let libheif: Libheif;
  try {
    libheif = await loadLibheif();
  } catch {
    throw new HeicDecodeError("DECODE_FAILED");
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  const decoder = new libheif.HeifDecoder();
  let images: HeifImage[] = [];
  try {
    images = decoder.decode(buffer);
    if (images.length === 0) {
      throw new HeicDecodeError("DECODE_FAILED");
    }
    const main = pickMainImage(images);
    const width = main.get_width();
    const height = main.get_height();
    // 這時只讀了檔頭，還沒配置像素記憶體
    if (width * height > MAX_HEIC_PIXELS) {
      throw new HeicDecodeError("TOO_MANY_PIXELS");
    }
    return await decodePixels(main, width, height);
  } catch (err) {
    if (err instanceof HeicDecodeError) {
      throw err;
    }
    // WebAssembly 記憶體不夠等錯誤
    throw new HeicDecodeError("DECODE_FAILED");
  } finally {
    // WebAssembly 的記憶體不會自動回收，一定要手動釋放
    for (const image of images) {
      image.free();
    }
    if (decoder.decoder) {
      libheif.heif_context_free(decoder.decoder);
    }
  }
}
