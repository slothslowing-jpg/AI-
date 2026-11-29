import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  gradeAnswer,
  makeQuestion,
  makeSession,
  poolFor,
  type ZhuyinSymbol,
} from "../src/learning/quiz.ts";

const ALL: ZhuyinSymbol[] = JSON.parse(
  readFileSync(new URL("../content/zhuyin.json", import.meta.url), "utf8"),
).symbols;

// 固定種子的亂數，讓測試可重現。
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("level pools: 初階 = 聲母, 中階 = 韻母, 高階 = all", () => {
  assert.equal(poolFor(ALL, "初階").length, 21);
  assert.equal(poolFor(ALL, "中階").length, 16);
  assert.equal(poolFor(ALL, "高階").length, 37);
  assert.ok(poolFor(ALL, "初階").every((s) => s.type === "聲母"));
});

test("question has 4 unique choices and contains the answer once", () => {
  const q = makeQuestion(ALL, ALL[0], "listen", seeded(1));
  assert.equal(q.choices.length, 4);
  assert.equal(new Set(q.choices).size, 4);
  assert.equal(q.choices.filter((c) => c === q.answer).length, 1);
});

test("distractors come from the same type as the target", () => {
  for (const target of ALL) {
    for (const kind of ["listen", "match"] as const) {
      const q = makeQuestion(ALL, target, kind, seeded(7));
      const types = q.choices.map((c) => ALL.find((s) => s.symbol === c)?.type);
      assert.ok(types.every((t) => t === target.type), `${target.symbol} ${kind}`);
    }
  }
});

test("every question answers with a zhuyin symbol, never English letters", () => {
  for (const kind of ["listen", "match"] as const) {
    const q = makeQuestion(ALL, ALL[5], kind, seeded(2));
    assert.equal(q.answer, ALL[5].symbol, kind);
  }
});

test("no English pinyin anywhere in the symbol data or in any choice", () => {
  assert.ok(ALL.every((s) => !("pinyin" in s)), "pinyin field should be gone");
  const latin = /[A-Za-züêÜÊ]/;
  for (const target of ALL) {
    for (const kind of ["listen", "match"] as const) {
      const q = makeQuestion(ALL, target, kind, seeded(9));
      assert.ok(![q.answer, ...q.choices].some((c) => latin.test(c)), `${target.symbol} ${kind}`);
    }
  }
});

test("session does not repeat a target within one full cycle", () => {
  const pool = poolFor(ALL, "初階");
  const session = makeSession(pool, pool.length, "listen", seeded(3), ALL);
  const targets = session.map((q) => q.target.symbol);
  assert.equal(new Set(targets).size, pool.length);
});

test("grading: listen correct +1, listen wrong -5", () => {
  const q = makeQuestion(ALL, ALL[0], "listen", seeded(4));
  const wrong = q.choices.find((c) => c !== q.answer) as string;
  assert.deepEqual(gradeAnswer(q, q.answer), { correct: true, coinDelta: 1 });
  assert.deepEqual(gradeAnswer(q, wrong), { correct: false, coinDelta: -5 });
});

test("grading: match correct +1, match wrong 0", () => {
  const m = makeQuestion(ALL, ALL[0], "match", seeded(4));
  const wrong = m.choices.find((c) => c !== m.answer) as string;
  assert.deepEqual(gradeAnswer(m, m.answer), { correct: true, coinDelta: 1 });
  assert.deepEqual(gradeAnswer(m, wrong), { correct: false, coinDelta: 0 });
});
