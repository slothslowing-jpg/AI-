import { RULES } from "../economy/rules.ts";

export type Level = "初階" | "中階" | "高階";
export type QuestionKind = "listen" | "match";

export interface ZhuyinSymbol {
  symbol: string;
  type: "聲母" | "韻母";
  level: "初階" | "中階";
  word?: string; // 例字，例如 包子
  reading?: string; // 例字的注音讀法（含聲調），例如 ㄅㄠ ㄗ˙
  emoji?: string; // 例字的圖
}

export interface Question {
  kind: QuestionKind;
  target: ZhuyinSymbol;
  // listen：聽讀音，選符號；match：看符號，找出一樣的符號。選項一律是注音符號，不用英文拼音。
  choices: string[];
  answer: string;
}

export type Rng = () => number;

// 初階＝聲母，中階＝韻母，高階＝全部符號（見 content/zhuyin.json 的 _levelRule）。
export function poolFor(all: readonly ZhuyinSymbol[], level: Level): ZhuyinSymbol[] {
  return level === "高階" ? [...all] : all.filter((s) => s.level === level);
}

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function makeQuestion(
  all: readonly ZhuyinSymbol[],
  target: ZhuyinSymbol,
  kind: QuestionKind,
  rng: Rng = Math.random,
  choiceCount = 4,
): Question {
  const others = all.filter((s) => s.symbol !== target.symbol);
  if (others.length < choiceCount - 1) {
    throw new RangeError("not enough symbols to build choices");
  }
  // 干擾選項優先取同類（聲母配聲母、韻母配韻母），避免一眼看出答案。
  const sameType = others.filter((s) => s.type === target.type);
  const candidates = sameType.length >= choiceCount - 1 ? sameType : others;
  const distractors = shuffle(candidates, rng)
    .slice(0, choiceCount - 1)
    .map((s) => s.symbol);
  const answer = target.symbol;
  return { kind, target, choices: shuffle([answer, ...distractors], rng), answer };
}

// 一局題目：同一輪內不重複，用完後重新洗牌。
export function makeSession(
  pool: readonly ZhuyinSymbol[],
  count: number,
  kind: QuestionKind,
  rng: Rng = Math.random,
  all: readonly ZhuyinSymbol[] = pool,
): Question[] {
  if (pool.length === 0) throw new RangeError("empty pool");
  const questions: Question[] = [];
  let order: ZhuyinSymbol[] = [];
  while (questions.length < count) {
    if (order.length === 0) order = shuffle(pool, rng);
    const target = order.shift() as ZhuyinSymbol;
    questions.push(makeQuestion(all, target, kind, rng));
  }
  return questions;
}

export interface GradeResult {
  correct: boolean;
  coinDelta: number;
}

// 連一連、描一描這類「其他題型」：答對 +1、答錯 0（暫定，見 content/rules.json）。
export function gradeOther(correct: boolean): GradeResult {
  const c = RULES.coins;
  return { correct, coinDelta: correct ? c.perCorrectOtherAnswer : c.perWrongOtherAnswer };
}

// 從題庫抽 count 個符號：同一輪內不重複，用完後重新洗牌（描一描用）。
export function pickSymbols(pool: readonly ZhuyinSymbol[], count: number, rng: Rng = Math.random): ZhuyinSymbol[] {
  if (pool.length === 0) throw new RangeError("empty pool");
  const out: ZhuyinSymbol[] = [];
  let order: ZhuyinSymbol[] = [];
  while (out.length < count) {
    if (order.length === 0) order = shuffle(pool, rng);
    out.push(order.shift() as ZhuyinSymbol);
  }
  return out;
}

// 聽音題：答對 +1、答錯 -5；其他題型：答對 +1、答錯 0（暫定，見 content/rules.json）。
export function gradeAnswer(question: Question, chosen: string): GradeResult {
  const correct = chosen === question.answer;
  const c = RULES.coins;
  if (question.kind === "listen") {
    return {
      correct,
      coinDelta: correct ? c.perCorrectListeningAnswer : c.perWrongListeningAnswer,
    };
  }
  return {
    correct,
    coinDelta: correct ? c.perCorrectOtherAnswer : c.perWrongOtherAnswer,
  };
}
