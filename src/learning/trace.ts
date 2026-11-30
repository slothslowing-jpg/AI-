// 描注音：判斷小朋友這一筆畫得像不像。只做純計算，畫布與動畫在 src/trace.ts。
import { dist, pathLength, resample, type Point } from "./path.ts";

export interface StrokeScore {
  startOk: boolean; // 從正確的一頭開始畫
  endOk: boolean; // 在正確的一頭收筆
  coverage: number; // 這一筆的路線被畫到的比例
  precision: number; // 畫出來的線落在路線附近的比例
  passed: boolean;
}

// 座標單位與筆畫資料相同（0～100 的方格）。給小朋友的手指留很寬的範圍。
export const TOLERANCE = {
  start: 26, // 起筆離起點多遠以內
  end: 30, // 收筆離終點多遠以內
  near: 15, // 算「在路線上」的距離
  coverage: 0.8,
  precision: 0.8,
  minLengthRatio: 0.4, // 畫的長度至少要有標準筆畫的這個比例（點一下不算一筆）
};

function nearestDistance(p: Point, pts: readonly Point[]): number {
  let best = Infinity;
  for (const q of pts) {
    const d = dist(p, q);
    if (d < best) best = d;
  }
  return best;
}

// expected：標準筆畫的中心線；drawn：小朋友畫的點（照畫的順序）。
export function scoreStroke(expected: readonly Point[], drawn: readonly Point[]): StrokeScore {
  const empty: StrokeScore = { startOk: false, endOk: false, coverage: 0, precision: 0, passed: false };
  if (expected.length < 2 || drawn.length < 2) return empty;
  if (pathLength(drawn) < pathLength(expected) * TOLERANCE.minLengthRatio) return empty;

  const exp = resample(expected, 3);
  const drw = resample(drawn, 3);
  const expStart = exp[0];
  const expEnd = exp[exp.length - 1];
  const drwStart = drw[0];
  const drwEnd = drw[drw.length - 1];

  // 方向：起筆比較靠近標準的起點，而不是終點（橫線從右畫到左就會被擋下來）。
  const startOk =
    dist(drwStart, expStart) <= TOLERANCE.start && dist(drwStart, expStart) <= dist(drwStart, expEnd);
  const endOk = dist(drwEnd, expEnd) <= TOLERANCE.end;

  const covered = exp.filter((p) => nearestDistance(p, drw) <= TOLERANCE.near).length;
  const onPath = drw.filter((p) => nearestDistance(p, exp) <= TOLERANCE.near).length;
  const coverage = covered / exp.length;
  const precision = onPath / drw.length;

  return {
    startOk,
    endOk,
    coverage,
    precision,
    passed: startOk && endOk && coverage >= TOLERANCE.coverage && precision >= TOLERANCE.precision,
  };
}
