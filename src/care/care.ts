// 寵物飼養的規則與狀態（純邏輯，不碰畫面）。數值來自 RULES.pet（照「注音寵物島」）。
import { RULES } from "../economy/rules.ts";

const R = RULES.pet;
const MINUTE_MS = 60_000;

export type StatKey = "food" | "mood" | "clean" | "energy";
export const STAT_KEYS: readonly StatKey[] = ["food", "mood", "clean", "energy"];
export type Stats = Record<StatKey, number>;

export interface PetState {
  stats: Stats;
  exp: number;
  at: number; // 上一次算「時間流逝」的時間（毫秒）
}

export type Stage = "baby" | "teen" | "adult";
export const STAGE_NAMES: Record<Stage, string> = { baby: "寶寶", teen: "少年", adult: "成年" };

const clamp = (n: number): number => Math.max(0, Math.min(100, Math.round(n)));

export function newPet(now: number): PetState {
  const v = R.startStat;
  return { stats: { food: v, mood: v, clean: v, energy: v }, exp: 0, at: now };
}

// ---------- 等級與成長 ----------
export const levelOf = (exp: number): number => 1 + Math.floor(Math.max(0, exp) / R.expPerLevel);

export function stageOf(level: number): Stage {
  if (level >= R.stageLevels[2]) return "adult";
  if (level >= R.stageLevels[1]) return "teen";
  return "baby";
}

// 目前這一級已經累積的經驗（0 ～ expPerLevel-1）
export const expInLevel = (exp: number): number => Math.max(0, exp) % R.expPerLevel;

// 離下一級還差多少
export const expToNext = (exp: number): number => R.expPerLevel - expInLevel(exp);

// 離下一個成長階段還差幾級；已經是成年就回傳 null
export function levelsToNextStage(level: number): number | null {
  const stage = stageOf(level);
  if (stage === "adult") return null;
  return (stage === "baby" ? R.stageLevels[1] : R.stageLevels[2]) - level;
}

export interface ExpResult {
  pet: PetState;
  leveledUp: boolean;
  stageUp: boolean;
}

export function addExp(p: PetState, amount: number): ExpResult {
  if (!(amount > 0)) return { pet: p, leveledUp: false, stageUp: false };
  const before = levelOf(p.exp);
  const exp = p.exp + Math.floor(amount);
  const after = levelOf(exp);
  return {
    pet: { ...p, exp },
    leveledUp: after > before,
    stageUp: stageOf(after) !== stageOf(before),
  };
}

// ---------- 時間流逝 ----------
// 每 decayEveryMinutes 分鐘，四項各降 1。
// 離開很久再回來，數值也只會降到 decayFloor 為止（寵物不會餓壞）；原本就比 decayFloor 低的不會再往下掉。
export function decay(p: PetState, now: number): PetState {
  if (now < p.at) return { ...p, at: now }; // 手機時間被調回去，從現在重新算
  const interval = R.decayEveryMinutes * MINUTE_MS;
  const ticks = Math.floor((now - p.at) / interval);
  if (ticks <= 0) return p;
  const stats = { ...p.stats };
  for (const k of STAT_KEYS) {
    stats[k] = stats[k] <= R.decayFloor ? stats[k] : Math.max(R.decayFloor, stats[k] - ticks);
  }
  return { ...p, stats, at: p.at + ticks * interval };
}

// ---------- 心情與需求 ----------
export const isSad = (s: Stats): boolean => STAT_KEYS.some((k) => s[k] < R.sadBelow);

export interface Need {
  key: StatKey;
  text: string; // 寵物說的話
  action: Action; // 建議做的事
}

const NEED_TEXT: Record<StatKey, { text: string; action: Action }> = {
  food: { text: "肚子餓了，想吃東西", action: "feed" },
  mood: { text: "好無聊，想玩", action: "play" },
  clean: { text: "身體髒髒的，想洗澡", action: "bath" },
  energy: { text: "好想睡覺", action: "sleep" },
};

// 最需要照顧的那一項（低於 60 才算需要）；都還好就回 null
export function topNeed(s: Stats): Need | null {
  let worst: StatKey | null = null;
  for (const k of STAT_KEYS) if (s[k] < 60 && (worst === null || s[k] < s[worst])) worst = k;
  return worst ? { key: worst, ...NEED_TEXT[worst] } : null;
}

// ---------- 四個照顧動作 ----------
export type Action = "feed" | "play" | "bath" | "sleep";
export type Fail = "insufficient" | "full" | "tired" | "hungry" | "clean" | "rested";

export type CareResult =
  | { ok: true; pet: PetState; coins: number; spent: number }
  | { ok: false; reason: Fail; missing: number };

const bump = (p: PetState, d: Partial<Stats>): PetState => {
  const stats = { ...p.stats };
  for (const k of STAT_KEYS) if (d[k] !== undefined) stats[k] = clamp(stats[k] + (d[k] as number));
  return { ...p, stats };
};

// 餵食：要花金幣；已經飽了不能再餵（不浪費金幣）。
export function feed(p: PetState, coins: number): CareResult {
  if (p.stats.food >= 100) return { ok: false, reason: "full", missing: 0 };
  if (coins < R.feedCost) return { ok: false, reason: "insufficient", missing: R.feedCost - coins };
  return {
    ok: true,
    pet: bump(p, { food: R.feedFood, mood: R.feedMood }),
    coins: coins - R.feedCost,
    spent: R.feedCost,
  };
}

// 玩耍：太累或太餓都玩不動。
export function play(p: PetState, coins: number): CareResult {
  if (p.stats.energy < R.playMinEnergy) return { ok: false, reason: "tired", missing: R.playMinEnergy - p.stats.energy };
  if (p.stats.food < R.playMinFood) return { ok: false, reason: "hungry", missing: R.playMinFood - p.stats.food };
  return {
    ok: true,
    pet: bump(p, { mood: R.playMood, food: R.playFood, clean: R.playClean, energy: R.playEnergy }),
    coins,
    spent: 0,
  };
}

export function bath(p: PetState, coins: number): CareResult {
  if (p.stats.clean >= 100) return { ok: false, reason: "clean", missing: 0 };
  return { ok: true, pet: bump(p, { clean: R.bathClean, mood: R.bathMood }), coins, spent: 0 };
}

export function sleep(p: PetState, coins: number): CareResult {
  if (p.stats.energy >= 100) return { ok: false, reason: "rested", missing: 0 };
  return { ok: true, pet: bump(p, { energy: R.sleepEnergy, mood: R.sleepMood }), coins, spent: 0 };
}

export function care(action: Action, p: PetState, coins: number): CareResult {
  switch (action) {
    case "feed":
      return feed(p, coins);
    case "play":
      return play(p, coins);
    case "bath":
      return bath(p, coins);
    case "sleep":
      return sleep(p, coins);
  }
}

// 摸摸牠：心情小小增加
export const pat = (p: PetState): PetState => bump(p, { mood: R.tapMood });

export const FAIL_TEXT: Record<Fail, string> = {
  insufficient: "金幣不夠喔，多答幾題就有了",
  full: "吃得好飽，吃不下了",
  tired: "太累了，先睡一下吧",
  hungry: "肚子太餓了，先餵牠吃東西",
  clean: "已經香噴噴了",
  rested: "精神很好，不想睡",
};

// ---------- 存檔 ----------
// 每隻寵物（商店商品編號）各有各的狀態。
export type PetBook = Record<string, PetState>;
const VERSION = 1;

export function serializeBook(book: PetBook): string {
  return JSON.stringify({ v: VERSION, pets: book });
}

const num = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fallback;

// 讀檔：只留下仍然擁有的寵物；壞掉的數字用預設值，存檔壞了不會讓遊戲當掉。
export function parseBook(raw: string | null, ownedIds: readonly string[], now: number): PetBook {
  const book: PetBook = {};
  let pets: Record<string, unknown> = {};
  if (raw) {
    try {
      const data = JSON.parse(raw) as { pets?: unknown };
      if (typeof data === "object" && data !== null && typeof data.pets === "object" && data.pets !== null) {
        pets = data.pets as Record<string, unknown>;
      }
    } catch {
      // 壞掉的存檔，當作沒有
    }
  }
  for (const id of ownedIds) {
    const d = pets[id];
    if (typeof d !== "object" || d === null) {
      book[id] = newPet(now);
      continue;
    }
    const o = d as { stats?: Record<string, unknown>; exp?: unknown; at?: unknown };
    const s = (typeof o.stats === "object" && o.stats !== null ? o.stats : {}) as Record<string, unknown>;
    const at = typeof o.at === "number" && Number.isFinite(o.at) ? o.at : now;
    book[id] = {
      stats: {
        food: num(s.food, 0, 100, R.startStat),
        mood: num(s.mood, 0, 100, R.startStat),
        clean: num(s.clean, 0, 100, R.startStat),
        energy: num(s.energy, 0, 100, R.startStat),
      },
      exp: num(o.exp, 0, 1_000_000, 0),
      at,
    };
  }
  return book;
}
