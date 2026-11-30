import { test } from "node:test";
import assert from "node:assert/strict";
import { flattenPath, headOf, pathLength, pointAt, resample } from "../src/learning/path.ts";
import { scoreStroke } from "../src/learning/trace.ts";
import { STROKE_PATHS } from "../src/learning/strokes.ts";
import zhuyin from "../content/zhuyin.json" with { type: "json" };

const line = (x1: number, y1: number, x2: number, y2: number) => flattenPath(`M${x1} ${y1} L${x2} ${y2}`);
const shift = (pts: { x: number; y: number }[], dx: number, dy: number) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));

// ---------- 路徑 ----------
test("flattenPath reads lines and curves", () => {
  assert.deepEqual(flattenPath("M10 20 L30 40"), [{ x: 10, y: 20 }, { x: 30, y: 40 }]);
  const q = flattenPath("M0 0 Q50 0 100 0");
  assert.equal(q[0].x, 0);
  assert.ok(Math.abs(q[q.length - 1].x - 100) < 1e-9);
  const c = flattenPath("M0 0 C0 50 100 50 100 0");
  assert.ok(c.length > 10);
  assert.deepEqual(c[c.length - 1], { x: 100, y: 0 });
});

test("flattenPath rejects bad paths", () => {
  assert.throws(() => flattenPath("hello"), Error); // 沒有任何座標
  assert.throws(() => flattenPath("M10 L20 30"), Error); // 少一個座標
  assert.throws(() => flattenPath("Q 1 2 3 4"), Error); // 曲線前面沒有起點
});

test("resample spaces points evenly and keeps both ends", () => {
  const pts = resample(line(0, 0, 10, 0), 2);
  assert.deepEqual(pts.map((p) => p.x), [0, 2, 4, 6, 8, 10]);
  const odd = resample(line(0, 0, 9, 0), 2);
  assert.equal(odd[odd.length - 1].x, 9);
});

test("pointAt and headOf walk along the stroke", () => {
  const pts = flattenPath("M0 0 L10 0 L10 10");
  assert.equal(pathLength(pts), 20);
  assert.deepEqual(pointAt(pts, 5), { x: 5, y: 0 });
  assert.deepEqual(pointAt(pts, 15), { x: 10, y: 5 });
  assert.deepEqual(pointAt(pts, 99), { x: 10, y: 10 });
  assert.deepEqual(headOf(pts, 15), [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]);
});

// ---------- 判斷一筆 ----------
const horizontal = line(10, 50, 90, 50);

test("tracing along the stroke passes", () => {
  const s = scoreStroke(horizontal, line(10, 50, 90, 50));
  assert.ok(s.passed);
  assert.equal(s.coverage, 1);
});

test("a shaky stroke a little off the path still passes", () => {
  assert.ok(scoreStroke(horizontal, shift(line(14, 50, 88, 50), 0, 8)).passed);
});

test("writing a horizontal stroke from right to left is rejected", () => {
  const s = scoreStroke(horizontal, line(90, 50, 10, 50));
  assert.equal(s.startOk, false);
  assert.equal(s.passed, false);
});

test("a tap or a tiny scratch is not a stroke", () => {
  assert.equal(scoreStroke(horizontal, [{ x: 10, y: 50 }]).passed, false);
  assert.equal(scoreStroke(horizontal, line(10, 50, 20, 50)).passed, false);
});

test("a line far from the path does not pass", () => {
  assert.equal(scoreStroke(horizontal, line(10, 85, 90, 85)).passed, false);
});

test("a stroke that stops halfway does not pass", () => {
  const s = scoreStroke(horizontal, line(10, 50, 55, 50));
  assert.equal(s.endOk, false);
  assert.equal(s.passed, false);
});

test("scribbling back and forth does not pass", () => {
  const scribble = flattenPath("M10 50 L90 50 L10 70 L90 20 L10 90 L90 50");
  assert.equal(scoreStroke(horizontal, scribble).passed, false);
});

test("a curved stroke is matched along its curve, not just its ends", () => {
  const curve = flattenPath(STROKE_PATHS["ㄥ"][0]);
  assert.ok(scoreStroke(curve, curve).passed);
  // 起點與終點都對，但中間走直線：不算
  const chord = [curve[0], curve[curve.length - 1]];
  assert.equal(scoreStroke(curve, chord).passed, false);
});

// ---------- 筆順資料 ----------
// 筆畫數依教育部《注音符號手冊》（國字標準字體筆順學習網，ㄓ、ㄖ為四畫寫法）。
const STROKE_COUNTS: Record<string, number> = {
  ㄅ: 1, ㄆ: 2, ㄇ: 2, ㄈ: 2, ㄉ: 2, ㄊ: 3, ㄋ: 1, ㄌ: 2, ㄍ: 2, ㄎ: 2, ㄏ: 2, ㄐ: 2, ㄑ: 1, ㄒ: 2, ㄓ: 4, ㄔ: 3,
  ㄕ: 3, ㄖ: 4, ㄗ: 2, ㄘ: 2, ㄙ: 2, ㄚ: 3, ㄛ: 2, ㄜ: 2, ㄝ: 3, ㄞ: 3, ㄟ: 1, ㄠ: 3, ㄡ: 2, ㄢ: 2, ㄣ: 1, ㄤ: 3,
  ㄥ: 1, ㄦ: 2, ㄧ: 1, ㄨ: 2, ㄩ: 2,
};

test("every zhuyin symbol has stroke data, and nothing else does", () => {
  const symbols = (zhuyin as { symbols: { symbol: string }[] }).symbols.map((s) => s.symbol).sort();
  assert.deepEqual(Object.keys(STROKE_PATHS).sort(), symbols);
  assert.deepEqual(Object.keys(STROKE_COUNTS).sort(), symbols);
});

test("stroke counts match the ministry's stroke order", () => {
  for (const [symbol, paths] of Object.entries(STROKE_PATHS)) {
    assert.equal(paths.length, STROKE_COUNTS[symbol], `${symbol} stroke count`);
  }
});

test("every stroke is a usable path inside the 0-100 square", () => {
  for (const [symbol, paths] of Object.entries(STROKE_PATHS)) {
    paths.forEach((d, i) => {
      const pts = flattenPath(d);
      assert.ok(pts.length >= 2, `${symbol} stroke ${i + 1} has points`);
      assert.ok(pathLength(pts) >= 15, `${symbol} stroke ${i + 1} is long enough`);
      for (const p of pts) {
        assert.ok(p.x >= 5 && p.x <= 95 && p.y >= 5 && p.y <= 95, `${symbol} stroke ${i + 1} stays inside`);
      }
    });
  }
});

test("each stroke can be traced exactly (self-check of the scoring)", () => {
  for (const [symbol, paths] of Object.entries(STROKE_PATHS)) {
    paths.forEach((d, i) => {
      const pts = flattenPath(d);
      assert.ok(scoreStroke(pts, pts).passed, `${symbol} stroke ${i + 1}`);
    });
  }
});

test("a stroke is not accepted for a different stroke of the same symbol", () => {
  // 防止「亂畫一筆也算數」：同一個符號裡，別的筆畫不該通過這一筆（起點接近的少數例外除外）。
  let accepted = 0;
  let total = 0;
  for (const paths of Object.values(STROKE_PATHS)) {
    const strokes = paths.map(flattenPath);
    strokes.forEach((exp, i) =>
      strokes.forEach((other, j) => {
        if (i === j) return;
        total += 1;
        if (scoreStroke(exp, other).passed) accepted += 1;
      }),
    );
  }
  assert.ok(accepted / total < 0.03, `${accepted}/${total} cross-accepted`);
});
