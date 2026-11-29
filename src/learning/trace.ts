// 描注音：判斷小朋友描得像不像。只做純計算，畫布相關的程式在 src/trace.ts。

export interface TraceScore {
  coverage: number; // 符號的筆畫被描到的比例
  precision: number; // 畫出來的線落在符號附近的比例
  passed: boolean;
}

export const PASS_COVERAGE = 0.55;
export const PASS_PRECISION = 0.55;

// 把 RGBA 像素的透明度轉成遮罩（1 = 有東西）。
export function maskFromAlpha(rgba: ArrayLike<number>, threshold: number): Uint8Array {
  const n = Math.floor(rgba.length / 4);
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = rgba[i * 4 + 3] > threshold ? 1 : 0;
  return mask;
}

// glyph：符號本身；near：符號加粗一圈（筆寬的範圍）；pen：小朋友畫的線。三張遮罩要一樣大。
export function scoreTrace(
  glyph: ArrayLike<number>,
  near: ArrayLike<number>,
  pen: ArrayLike<number>,
): TraceScore {
  if (glyph.length !== near.length || glyph.length !== pen.length) {
    throw new RangeError("masks must be the same size");
  }
  let glyphCount = 0;
  let glyphHit = 0;
  let penCount = 0;
  let penNear = 0;
  for (let i = 0; i < glyph.length; i++) {
    const g = glyph[i] ? 1 : 0;
    const p = pen[i] ? 1 : 0;
    glyphCount += g;
    penCount += p;
    if (g && p) glyphHit += 1;
    if (p && near[i]) penNear += 1;
  }
  const coverage = glyphCount ? glyphHit / glyphCount : 0;
  const precision = penCount ? penNear / penCount : 0;
  return {
    coverage,
    precision,
    passed: glyphCount > 0 && penCount > 0 && coverage >= PASS_COVERAGE && precision >= PASS_PRECISION,
  };
}
