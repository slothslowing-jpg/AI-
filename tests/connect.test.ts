import { test } from "node:test";
import assert from "node:assert/strict";
import zhuyin from "../content/zhuyin.json" with { type: "json" };
import { gradeOther, pickSymbols, poolFor, type ZhuyinSymbol } from "../src/learning/quiz.ts";
import { isMatch, makeConnectRound, makeConnectRounds } from "../src/learning/connect.ts";
import { RULES } from "../src/economy/rules.ts";

const ALL = (zhuyin as { symbols: ZhuyinSymbol[] }).symbols;

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test("a round has distinct targets and the right column holds exactly those symbols", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = makeConnectRound(ALL, 3, seeded(seed));
    assert.equal(r.targets.length, 3);
    assert.equal(new Set(r.targets.map((t) => t.symbol)).size, 3);
    assert.deepEqual([...r.symbols].sort(), r.targets.map((t) => t.symbol).sort());
  }
});

test("the right column is shuffled, not always in the sound order", () => {
  const orders = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const r = makeConnectRound(ALL, 3, seeded(seed));
    orders.add(r.symbols.join("") === r.targets.map((t) => t.symbol).join("") ? "same" : "different");
  }
  assert.ok(orders.has("different"));
});

test("isMatch only accepts the symbol the sound says", () => {
  const r = makeConnectRound(ALL, 3, seeded(5));
  r.targets.forEach((t, i) => {
    assert.equal(isMatch(r, i, t.symbol), true);
    for (const other of r.symbols.filter((s) => s !== t.symbol)) assert.equal(isMatch(r, i, other), false);
  });
  assert.equal(isMatch(r, 99, "ㄅ"), false);
});

test("a session does not repeat a symbol while the pool still has unused ones", () => {
  const pool = poolFor(ALL, "初階"); // 21 個聲母
  const rounds = makeConnectRounds(pool, 4, 3, seeded(11)); // 12 個符號
  const seen = rounds.flatMap((r) => r.targets.map((t) => t.symbol));
  assert.equal(new Set(seen).size, 12);
  for (const r of rounds) assert.equal(new Set(r.targets.map((t) => t.symbol)).size, 3);
});

test("a round never contains duplicates even when the session wraps around a small pool", () => {
  const small = ALL.slice(0, 4);
  for (const r of makeConnectRounds(small, 6, 3, seeded(3))) {
    assert.equal(new Set(r.targets.map((t) => t.symbol)).size, 3);
  }
});

test("rounds need at least as many symbols as pairs", () => {
  assert.throws(() => makeConnectRound(ALL.slice(0, 2), 3), RangeError);
  assert.throws(() => makeConnectRounds(ALL.slice(0, 2), 2, 3), RangeError);
});

test("connect and trace answers earn +1 when right and cost nothing when wrong", () => {
  assert.deepEqual(gradeOther(true), { correct: true, coinDelta: RULES.coins.perCorrectOtherAnswer });
  assert.deepEqual(gradeOther(false), { correct: false, coinDelta: 0 });
  assert.ok(gradeOther(false).coinDelta >= 0, "wrong answers never take coins away");
});

test("pickSymbols draws distinct symbols and wraps around when the pool is small", () => {
  const five = pickSymbols(poolFor(ALL, "初階"), 5, seeded(2));
  assert.equal(new Set(five.map((s) => s.symbol)).size, 5);
  assert.equal(pickSymbols(ALL.slice(0, 3), 7, seeded(2)).length, 7);
  assert.throws(() => pickSymbols([], 1), RangeError);
});
