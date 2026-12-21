// 前端的 4 個品質等級（frontend/client/src/lib/qualityLevels.ts）送來的 quality，
// 換算成 ffmpeg 參數後要剛好是設計好的數字。
// 任何一邊改了公式或數字，這裡就會失敗，提醒兩邊要一起改。
const { qualityToCrf, qualityToVideoBitrateKbps } = require('../services/videoService');

// 跟前端 lib/qualityLevels.ts 的 H264_QUALITY、VP9_QUALITY 相同
const H264_QUALITY = { high: 90, standard: 50, small: 20, smallest: 1 };
const VP9_QUALITY = { high: 55, standard: 20, small: 10, smallest: 1 };

describe('品質等級 → ffmpeg 參數', () => {
  test.each([
    ['high', 19],
    ['standard', 23],
    ['small', 26],
    ['smallest', 28],
  ])('MP4／MOV（H.264）%s → CRF %i', (level, expectedCrf) => {
    expect(qualityToCrf(H264_QUALITY[level], 'mp4')).toBe(expectedCrf);
    expect(qualityToCrf(H264_QUALITY[level], 'mov')).toBe(expectedCrf);
  });

  test.each([
    ['high', 24],
    ['standard', 31],
    ['small', 33],
    ['smallest', 35],
  ])('WebM（VP9）%s → CRF %i', (level, expectedCrf) => {
    expect(qualityToCrf(VP9_QUALITY[level], 'webm')).toBe(expectedCrf);
  });

  test('AVI／WMV：等級越高，位元率越高', () => {
    const levels = ['smallest', 'small', 'standard', 'high'];
    const bitrates = levels.map((level) => qualityToVideoBitrateKbps(H264_QUALITY[level], 1920, 1080, 30));
    for (let i = 1; i < bitrates.length; i += 1) {
      expect(bitrates[i]).toBeGreaterThan(bitrates[i - 1]);
    }
  });
});
