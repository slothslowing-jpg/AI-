// 數學測驗的出題與評分（純邏輯，不碰畫面，方便測試）。
// 三個難度：個位數（1～9）、十位數（兩位數 10～99）、百位數（三位數 100～999）的加法與減法。
// 減法一律「大的減小的」，答案不會是負數，也不會是 0。
import type { GradeResult, Rng } from "../learning/quiz.ts";
import { gradeOther, shuffle } from "../learning/quiz.ts";

export type MathTier = "個位數" | "十位數" | "百位數";
export type MathOp = "+" | "-";

export const MATH_TIERS: readonly MathTier[] = ["個位數", "十位數", "百位數"];

export interface MathQuestion {
  tier: MathTier;
  op: MathOp;
  a: number;
  b: number;
  answer: number;
  choices: number[]; // 四個選項（含答案），已洗牌
}

// 運算數的範圍（含頭含尾）
export function operandRange(tier: MathTier): [number, number] {
  if (tier === "個位數") return [1, 9];
  if (tier === "十位數") return [10, 99];
  return [100, 999];
}

function randInt(lo: number, hi: number, rng: Rng): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function solve(a: number, op: MathOp, b: number): number {
  return op === "+" ? a + b : a - b;
}

// 算式文字，例如「12 + 34 = ?」（減號用真正的減號）
export function equationText(q: Pick<MathQuestion, "a" | "op" | "b">): string {
  return `${q.a} ${q.op === "+" ? "+" : "−"} ${q.b} = ?`;
}

// 干擾選項：孩子最容易犯的錯——差 1、差 2、進位／借位忘了（差 10）、百位數錯一格（差 100），
// 個位數題則是差 1～3。全部取不到負數，也不會等於答案。
function distractorPool(tier: MathTier, answer: number): number[] {
  const steps = tier === "個位數" ? [1, 2, 3] : tier === "十位數" ? [1, 2, 10, 20] : [1, 10, 100, 200];
  const out = new Set<number>();
  for (const s of steps) {
    for (const v of [answer + s, answer - s]) {
      if (v >= 0 && v !== answer) out.add(v);
    }
  }
  return [...out];
}

export function makeChoices(tier: MathTier, answer: number, rng: Rng = Math.random, count = 4): number[] {
  const pool = shuffle(distractorPool(tier, answer), rng);
  const picked = pool.slice(0, count - 1);
  // 備用：答案很小（例如 1）時候選不夠，往上補（保證不重複、不為負）
  for (let step = 1; picked.length < count - 1; step++) {
    const v = answer + step + 3;
    if (v !== answer && !picked.includes(v)) picked.push(v);
  }
  return shuffle([answer, ...picked], rng);
}

export function makeMathQuestion(tier: MathTier, op: MathOp, rng: Rng = Math.random, choiceCount = 4): MathQuestion {
  const [lo, hi] = operandRange(tier);
  let a = randInt(lo, hi, rng);
  let b = randInt(lo, hi, rng);
  if (op === "-") {
    if (a === b) {
      // 相減會是 0：把被減數換成不同的數
      a = a < hi ? a + 1 : a - 1;
    }
    if (a < b) [a, b] = [b, a];
  }
  const answer = solve(a, op, b);
  return { tier, op, a, b, answer, choices: makeChoices(tier, answer, rng, choiceCount) };
}

function keyOf(q: MathQuestion): string {
  return `${q.a}${q.op}${q.b}`;
}

// 一局題目：加法、減法各占一半（單數題多一題加法），順序打散，同一局不會出現一模一樣的算式。
export function makeMathSession(tier: MathTier, count: number, rng: Rng = Math.random): MathQuestion[] {
  const ops: MathOp[] = shuffle(
    Array.from({ length: count }, (_, i): MathOp => (i % 2 === 0 ? "+" : "-")),
    rng,
  );
  const seen = new Set<string>();
  const out: MathQuestion[] = [];
  for (const op of ops) {
    let q = makeMathQuestion(tier, op, rng);
    // 個位數的算式種類不多，重複就重抽幾次；真的抽不到新的就接受重複，避免卡住。
    for (let tries = 0; tries < 30 && seen.has(keyOf(q)); tries++) q = makeMathQuestion(tier, op, rng);
    seen.add(keyOf(q));
    out.push(q);
  }
  return out;
}

// 答對 +1、答錯 0（與連一連、描一描相同，見 content/rules.json）。
export function gradeMath(question: MathQuestion, chosen: number): GradeResult {
  return gradeOther(chosen === question.answer);
}

// ---------- 唸出來：數字轉成國字（給「唸給我聽」用，0～9999）----------
const ZH_DIGIT = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

// 1～99 的唸法。leadOne：十幾前面要不要補「一」（一百一十二 要，單獨的 十二 不要）
function sayBelow100(n: number, leadOne: boolean): string {
  if (n < 10) return ZH_DIGIT[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const head = tens === 1 && !leadOne ? "十" : `${ZH_DIGIT[tens]}十`;
  return head + (ones ? ZH_DIGIT[ones] : "");
}

export function numberToZh(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 9999) throw new RangeError("only 0..9999");
  if (n < 100) return sayBelow100(n, false);
  const unit = n >= 1000 ? 1000 : 100;
  const name = unit === 1000 ? "千" : "百";
  const lead = Math.floor(n / unit);
  const rest = n % unit;
  let out = `${ZH_DIGIT[lead]}${name}`;
  if (rest === 0) return out;
  if (rest < unit / 10) out += "零"; // 中間有空位：一百零五、一千零五十
  out += unit === 1000 && rest >= 100 ? numberToZh(rest) : sayBelow100(rest, true);
  return out;
}

// 整題的唸法，例如「十二加三十四，等於多少？」
export function equationReading(q: Pick<MathQuestion, "a" | "op" | "b">): string {
  return `${numberToZh(q.a)}${q.op === "+" ? "加" : "減"}${numberToZh(q.b)}，等於多少？`;
}
