import { RULES } from "./rules.ts";

// 套用金幣變動。餘額最低為 RULES.coins.minimumBalance（0），扣款不會讓餘額為負。
export function applyCoinDelta(balance: number, delta: number): number {
  if (!Number.isInteger(balance) || balance < RULES.coins.minimumBalance) {
    throw new RangeError(`invalid balance: ${balance}`);
  }
  if (!Number.isInteger(delta)) {
    throw new RangeError(`invalid delta: ${delta}`);
  }
  return Math.max(RULES.coins.minimumBalance, balance + delta);
}
