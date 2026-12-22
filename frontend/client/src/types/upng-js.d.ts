// upng-js 沒有附型別，這裡只宣告用到的 encode
// cnum：最多幾種顏色，0 代表不減色（無損）
declare module "upng-js" {
  const UPNG: {
    encode(frames: ArrayBuffer[], width: number, height: number, cnum: number): ArrayBuffer;
  };
  export default UPNG;
}
