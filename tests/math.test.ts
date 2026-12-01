import { test } from "node:test";
import assert from "node:assert/strict";
import { RULES } from "../src/economy/rules.ts";
import {
  equationReading,
  equationText,
  gradeMath,
  makeChoices,
  makeMathQuestion,
  makeMathSession,
  MATH_TIERS,
  numberToZh,
  operandRange,
  solve,
  type MathOp,
  type MathTier,
} from "../src/math/quiz.ts";

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const OPS: MathOp[] = ["+", "-"];

test("三個難度的運算數範圍：個位數、兩位數、三位數", () => {
  assert.deepEqual(operandRange("個位數"), [1, 9]);
  assert.deepEqual(operandRange("十位數"), [10, 99]);
  assert.deepEqual(operandRange("百位數"), [100, 999]);
  assert.equal(MATH_TIERS.length, 3);
});

test("每一題：運算數在範圍內、答案正確、不是負數", () => {
  for (const tier of MATH_TIERS) {
    const [lo, hi] = operandRange(tier);
    for (const op of OPS) {
      for (let seed = 1; seed <= 300; seed++) {
        const q = makeMathQuestion(tier, op, seeded(seed));
        assert.ok(q.a >= lo && q.a <= hi, `${tier}${op} a=${q.a}`);
        assert.ok(q.b >= lo && q.b <= hi, `${tier}${op} b=${q.b}`);
        assert.equal(q.answer, solve(q.a, q.op, q.b));
        assert.ok(q.answer >= 1, `${tier}${op} 答案 ${q.answer} 應 ≥ 1`);
        if (op === "-") assert.ok(q.a > q.b);
      }
    }
  }
});

test("選項：四個、不重複、含答案、都不是負數", () => {
  for (const tier of MATH_TIERS) {
    for (const op of OPS) {
      for (let seed = 1; seed <= 300; seed++) {
        const q = makeMathQuestion(tier, op, seeded(seed));
        assert.equal(q.choices.length, 4);
        assert.equal(new Set(q.choices).size, 4, `${tier}${op} 選項重複 ${q.choices}`);
        assert.ok(q.choices.includes(q.answer));
        assert.ok(q.choices.every((c) => Number.isInteger(c) && c >= 0));
      }
    }
  }
});

test("干擾選項貼近答案：個位數差 3 以內，十位數／百位數差 200 以內", () => {
  for (const [tier, span] of [["個位數", 3], ["十位數", 20], ["百位數", 200]] as [MathTier, number][]) {
    for (let seed = 1; seed <= 100; seed++) {
      const q = makeMathQuestion(tier, "+", seeded(seed));
      for (const c of q.choices) assert.ok(Math.abs(c - q.answer) <= span, `${tier} ${c} vs ${q.answer}`);
    }
  }
});

test("答案很小（1）時，選項仍湊得出四個", () => {
  const choices = makeChoices("個位數", 1, seeded(3));
  assert.equal(new Set(choices).size, 4);
  assert.ok(choices.includes(1));
  assert.ok(choices.every((c) => c >= 0));
});

test("出題可重現：同一個亂數種子得到同一局", () => {
  const a = makeMathSession("十位數", 10, seeded(42));
  const b = makeMathSession("十位數", 10, seeded(42));
  assert.deepEqual(a, b);
});

test("一局：題數正確、加減各半、百位數與十位數不重複", () => {
  for (const tier of MATH_TIERS) {
    const s = makeMathSession(tier, 10, seeded(7));
    assert.equal(s.length, 10);
    assert.equal(s.filter((q) => q.op === "+").length, 5);
    assert.equal(s.filter((q) => q.op === "-").length, 5);
    assert.ok(s.every((q) => q.tier === tier));
    if (tier !== "個位數") {
      assert.equal(new Set(s.map((q) => `${q.a}${q.op}${q.b}`)).size, 10);
    }
  }
  // 單數題數：加法多一題
  const odd = makeMathSession("個位數", 5, seeded(1));
  assert.equal(odd.filter((q) => q.op === "+").length, 3);
});

test("個位數一局 10 題，算式幾乎不重複", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const s = makeMathSession("個位數", 10, seeded(seed));
    assert.ok(new Set(s.map((q) => `${q.a}${q.op}${q.b}`)).size >= 9);
  }
});

test("算式文字：加號、減號、問號", () => {
  assert.equal(equationText({ a: 3, op: "+", b: 4 }), "3 + 4 = ?");
  assert.equal(equationText({ a: 120, op: "-", b: 45 }), "120 − 45 = ?");
});

test("評分：答對 +1、答錯 0，與連一連、描一描相同", () => {
  const q = makeMathQuestion("個位數", "+", seeded(9));
  const right = gradeMath(q, q.answer);
  assert.equal(right.correct, true);
  assert.equal(right.coinDelta, RULES.coins.perCorrectOtherAnswer);
  const wrongChoice = q.choices.find((c) => c !== q.answer) as number;
  const wrong = gradeMath(q, wrongChoice);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.coinDelta, RULES.coins.perWrongOtherAnswer);
});

test("數字的國字唸法", () => {
  const cases: [number, string][] = [
    [0, "零"], [7, "七"], [10, "十"], [12, "十二"], [20, "二十"], [34, "三十四"], [99, "九十九"],
    [100, "一百"], [105, "一百零五"], [110, "一百一十"], [112, "一百一十二"], [120, "一百二十"],
    [999, "九百九十九"], [1000, "一千"], [1005, "一千零五"], [1010, "一千零一十"], [1100, "一千一百"], [1998, "一千九百九十八"],
  ];
  for (const [n, zh] of cases) assert.equal(numberToZh(n), zh, String(n));
  assert.throws(() => numberToZh(-1), RangeError);
  assert.throws(() => numberToZh(10000), RangeError);
});

test("整題的唸法", () => {
  assert.equal(equationReading({ a: 12, op: "+", b: 34 }), "十二加三十四，等於多少？");
  assert.equal(equationReading({ a: 105, op: "-", b: 8 }), "一百零五減八，等於多少？");
});
