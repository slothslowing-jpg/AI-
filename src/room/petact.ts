// 寵物的小動作（純邏輯）：給時間 t，回傳身體要歪多少、跳多高、縮放多少。畫面端只要套用。
export type PetAct = "eat" | "play" | "bath" | "sleep" | "happy" | "cheer" | "grow" | "pat";
export type PetStage = "baby" | "teen" | "adult";

// 長大：寶寶、少年、成年的大小（成年 = 商店裡的原尺寸）
export const STAGE_SCALE: Record<PetStage, number> = { baby: 0.62, teen: 0.82, adult: 1 };

export const ACT_SECONDS: Record<PetAct, number> = {
  eat: 2.2,
  play: 3.2,
  bath: 2.8,
  sleep: 3.6,
  happy: 1.6,
  cheer: 2.2,
  grow: 2.6,
  pat: 0.7,
};

// 動作進行中，頭上飄出來的小圖
export const ACT_EMOTES: Record<PetAct, string[]> = {
  eat: ["🍖", "😋"],
  play: ["🎵", "💗"],
  bath: ["🫧", "🫧", "✨"],
  sleep: ["💤"],
  happy: ["💗"],
  cheer: ["⭐", "🎉"],
  grow: ["✨", "⭐", "✨"],
  pat: ["💗"],
};

export interface ActPose {
  dy: number; // 往上跳多高
  pitch: number; // 低頭（正）／抬頭（負），弧度
  roll: number; // 左右歪，弧度
  spin: number; // 多轉的角度，弧度
  sx: number;
  sy: number;
  sz: number;
}

export const NEUTRAL: ActPose = { dy: 0, pitch: 0, roll: 0, spin: 0, sx: 1, sy: 1, sz: 1 };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (v: number): number => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};

export function actPose(act: PetAct, t: number): ActPose {
  const dur = ACT_SECONDS[act];
  if (!(t > 0) || t >= dur) return NEUTRAL;
  const u = t / dur;
  // 開頭與結尾慢慢進出，不會突然跳一下
  const env = Math.min(smooth(t / 0.25), smooth((dur - t) / 0.25));
  switch (act) {
    case "eat": // 點頭吃東西
      return { ...NEUTRAL, pitch: 0.38 * env * (0.5 + 0.5 * Math.sin(t * 9)), sy: 1 - 0.03 * env * Math.sin(t * 9) };
    case "play": // 蹦蹦跳跳，轉一圈半
      return { ...NEUTRAL, dy: 0.2 * env * Math.abs(Math.sin(t * 7)), spin: 3 * Math.PI * smooth(u), roll: 0.12 * env * Math.sin(t * 7) };
    case "bath": // 抖一抖
      return { ...NEUTRAL, roll: 0.26 * env * Math.sin(t * 20), sx: 1 + 0.03 * env * Math.sin(t * 20), sy: 1 - 0.03 * env * Math.sin(t * 20) };
    case "sleep": // 趴下來，輕輕呼吸
      return { ...NEUTRAL, pitch: 0.42 * env, sy: 1 - 0.16 * env + 0.025 * env * Math.sin(t * 3), sx: 1 + 0.05 * env, sz: 1 + 0.05 * env };
    case "happy": // 開心跳兩下
      return { ...NEUTRAL, dy: 0.16 * env * Math.abs(Math.sin(t * Math.PI * 2.5)), roll: 0.1 * env * Math.sin(t * 12) };
    case "cheer": // 轉圈圈歡呼
      return { ...NEUTRAL, dy: 0.14 * env * Math.abs(Math.sin(t * 8)), spin: 2 * Math.PI * smooth(u) };
    case "grow": { // 長大：轉一圈，身體一下大一下小
      const pulse = Math.sin(Math.PI * u);
      return { ...NEUTRAL, dy: 0.1 * pulse, spin: 2 * Math.PI * smooth(u), sx: 1 + 0.22 * pulse, sy: 1 + 0.22 * pulse, sz: 1 + 0.22 * pulse };
    }
    case "pat": { // 被摸摸：軟軟地壓一下
      const p = Math.sin(Math.PI * u);
      return { ...NEUTRAL, sy: 1 - 0.1 * p, sx: 1 + 0.05 * p, sz: 1 + 0.05 * p };
    }
  }
}
