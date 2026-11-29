import type { ZhuyinSymbol } from "./quiz.ts";

export interface FinalRule {
  final: string;
  initials: string[];
}

export interface Syllable {
  zhuyin: string; // 例如 ㄅㄚ
  pinyin: string; // 例如 ba
}

// 聲母＋韻母。沒有這個音就回傳 null。
export function buildSyllable(
  all: readonly ZhuyinSymbol[],
  rules: readonly FinalRule[],
  initial: string,
  final: string,
): Syllable | null {
  const rule = rules.find((r) => r.final === final);
  if (!rule || !rule.initials.includes(initial)) return null;
  const i = all.find((s) => s.symbol === initial && s.type === "聲母");
  const f = all.find((s) => s.symbol === final && s.type === "韻母");
  if (!i || !f) return null;
  return { zhuyin: initial + final, pinyin: i.pinyin + f.pinyin };
}

export function validInitials(rules: readonly FinalRule[], final: string): string[] {
  return rules.find((r) => r.final === final)?.initials ?? [];
}
