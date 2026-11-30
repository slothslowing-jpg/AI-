// 連一連：左邊是幾個「聲音」（按下去會唸出來），右邊是打散的注音符號，把聲音連到對的符號。
import { shuffle, type Rng, type ZhuyinSymbol } from "./quiz.ts";

export interface ConnectRound {
  targets: ZhuyinSymbol[]; // 第 i 個聲音唸的符號
  symbols: string[]; // 右邊打散後的符號
}

export function makeConnectRound(pool: readonly ZhuyinSymbol[], pairs = 3, rng: Rng = Math.random): ConnectRound {
  if (pool.length < pairs) throw new RangeError("not enough symbols for a round");
  const targets = shuffle(pool, rng).slice(0, pairs);
  return { targets, symbols: shuffle(targets.map((t) => t.symbol), rng) };
}

// 一局：每一輪的符號盡量不重複（題庫夠大時，同一局不會再出現同一個符號）。
export function makeConnectRounds(
  pool: readonly ZhuyinSymbol[],
  rounds: number,
  pairs = 3,
  rng: Rng = Math.random,
): ConnectRound[] {
  if (pool.length < pairs) throw new RangeError("not enough symbols for a round");
  const out: ConnectRound[] = [];
  let order: ZhuyinSymbol[] = [];
  for (let r = 0; r < rounds; r++) {
    const targets: ZhuyinSymbol[] = [];
    while (targets.length < pairs) {
      if (order.length === 0) order = shuffle(pool, rng);
      const next = order.shift() as ZhuyinSymbol;
      if (!targets.some((t) => t.symbol === next.symbol)) targets.push(next);
    }
    out.push({ targets, symbols: shuffle(targets.map((t) => t.symbol), rng) });
  }
  return out;
}

export function isMatch(round: ConnectRound, soundIndex: number, symbol: string): boolean {
  return round.targets[soundIndex]?.symbol === symbol;
}
