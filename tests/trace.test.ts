import { test } from "node:test";
import assert from "node:assert/strict";
import { maskFromAlpha, scoreTrace } from "../src/learning/trace.ts";

// 10x10 的小畫布：符號是中間一條直線（第 4～5 欄），near 是它左右各寬一格。
const N = 10;
const grid = (f: (x: number, y: number) => boolean): Uint8Array =>
  Uint8Array.from({ length: N * N }, (_, i) => (f(i % N, Math.floor(i / N)) ? 1 : 0));
const glyph = grid((x) => x === 4 || x === 5);
const near = grid((x) => x >= 3 && x <= 6);

test("tracing along the glyph passes", () => {
  const s = scoreTrace(glyph, near, glyph);
  assert.equal(s.coverage, 1);
  assert.equal(s.precision, 1);
  assert.ok(s.passed);
});

test("a slightly wide pen that stays near the glyph still passes", () => {
  const s = scoreTrace(glyph, near, grid((x) => x >= 3 && x <= 6));
  assert.equal(s.coverage, 1);
  assert.equal(s.precision, 1);
  assert.ok(s.passed);
});

test("an empty page does not pass", () => {
  const s = scoreTrace(glyph, near, grid(() => false));
  assert.deepEqual(s, { coverage: 0, precision: 0, passed: false });
});

test("scribbling over the whole page does not pass", () => {
  const s = scoreTrace(glyph, near, grid(() => true));
  assert.equal(s.coverage, 1);
  assert.ok(s.precision < 0.55);
  assert.equal(s.passed, false);
});

test("only tracing a small part of the glyph does not pass", () => {
  const s = scoreTrace(glyph, near, grid((x, y) => (x === 4 || x === 5) && y < 3));
  assert.ok(s.coverage < 0.55);
  assert.equal(s.precision, 1);
  assert.equal(s.passed, false);
});

test("a line far from the glyph does not pass", () => {
  const s = scoreTrace(glyph, near, grid((x) => x === 9));
  assert.equal(s.coverage, 0);
  assert.equal(s.passed, false);
});

test("masks of different sizes are rejected", () => {
  assert.throws(() => scoreTrace(glyph, near, new Uint8Array(5)), RangeError);
});

test("maskFromAlpha reads the alpha channel", () => {
  const rgba = [255, 0, 0, 0, 0, 0, 0, 200, 0, 0, 0, 60];
  assert.deepEqual(Array.from(maskFromAlpha(rgba, 100)), [0, 1, 0]);
  assert.deepEqual(Array.from(maskFromAlpha(rgba, 50)), [0, 1, 1]);
});
