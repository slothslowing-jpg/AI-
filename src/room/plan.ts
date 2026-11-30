// 屋子裡的動作計畫（純邏輯，不依賴 Three.js，方便測試）。
// 座標：x 向右、z 向前（朝鏡頭）、y 向上。公主預設面向 +z。
//
// 屋子的平面（單位：公尺）：
//   臥室＋客廳  x -5～5，z -3～2.4（床在左、沙發在後牆右邊）
//   廚房        x 5～10，z -3～2.4（接在客廳右邊，沒有牆隔開）
//   庭院        z 2.4～6.8（在屋子前面，整排都是）

export type Pose = "stand" | "sit" | "lie";
// 公主現在在哪件家具上：床、或是某個座位
export type SeatId = "sofa" | "bench" | "swing" | "stool1" | "stool2";
export type Furniture = "bed" | SeatId | null;

export interface Step {
  x: number;
  y: number;
  z: number;
  yaw?: number; // 步驟結束時的朝向；走路步驟會自動朝移動方向
  pose: Pose;
  walking: boolean;
  duration?: number; // 非走路步驟的時間（秒）
  furniture: Furniture; // 步驟完成後所在的家具
}

export type Action =
  | { kind: "walk"; x: number; z: number }
  | { kind: "stand" }
  | { kind: "sit"; on?: SeatId } // 沒指定就是沙發
  | { kind: "lie" };

export interface PlanState {
  furniture: Furniture;
  // 目前的位置（有給的話，走路會自動繞過障礙物；沒給就直接走直線）
  x?: number;
  z?: number;
}

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// 公主可以走的範圍（長方形）。範圍裡面的家具與擺設另外列在 OBSTACLES，走路時會繞過去。
export const WALK_AREA: Rect = { minX: -4.6, maxX: 9.4, minZ: -1.7, maxZ: 6.2 };
export const WALK_SPEED = 2.4;
export const BODY_RADIUS = 0.3; // 公主的「身體半徑」：路線離障礙物至少這麼遠

// 屋子的範圍（客廳＋臥室、廚房、庭院）：鏡頭與地板都用它
export const HOUSE = { minX: -5, maxX: 10, minZ: -3, maxZ: 6.8, wallHeight: 2.4 };
export const LIVING = { minX: -5, maxX: 5, minZ: -3, maxZ: 2.4 };
export const KITCHEN = { minX: 5, maxX: 10, minZ: -3, maxZ: 2.4 };
export const YARD = { minX: -5, maxX: 10, minZ: 2.4, maxZ: 6.8 };

// 床：長邊沿 z 軸，床頭靠後牆；人躺下時頭朝 -z，剛好順著床的方向。
export const BED = { x: -4.0, z: -1.7, width: 1.8, length: 2.6, top: 0.5 };
export const BED_ACCESS = { x: -2.8, z: -1.5 };
export const BED_SPOT = { x: -4.0, y: BED.top, z: -1.66, yaw: 0 };

// 沙發：靠後牆，面向 +z；坐下時腳朝前。
export const SOFA = { x: 3.2, z: -2.475, width: 2.6, depth: 1.05, seatTop: 0.42 };
export const SOFA_ACCESS = { x: 3.2, z: -1.5 };
export const SOFA_SPOT = { x: 3.2, y: 0, z: -2.35, yaw: 0 };

// 庭院長椅：椅背在北側，坐的人面向 +z（朝鏡頭）。
export const BENCH = { x: 1.9, z: 4.6, width: 1.6, depth: 0.5, seatTop: 0.44 };
// 鞦韆：吊在櫻花樹的樹枝上。
export const TREE = { x: -3.5, z: 5.3 };
export const SWING = { x: -2.3, z: 5.3, width: 0.62, depth: 0.32, seatTop: 0.43 };
// 廚房的餐檯（島台）與兩張小凳子（凳子在餐檯後面，坐的人面向 +z）
export const ISLAND = { x: 7.4, z: 0.35, width: 2.2, depth: 0.9, top: 0.95 };
export const STOOLS = [
  { x: 6.95, z: -0.65, seatTop: 0.45 },
  { x: 7.85, z: -0.65, seatTop: 0.45 },
] as const;
// 小池塘（圓形）
export const POND = { x: 6.6, z: 5.0, r: 0.95 };

interface Seat {
  access: { x: number; z: number };
  spot: { x: number; y: number; z: number; yaw: number };
}

// 每個座位：先走到「入口」，再坐進「座位點」。坐的時候都是大腿朝前、腳朝前。
export const SEATS: Record<SeatId, Seat> = {
  sofa: { access: SOFA_ACCESS, spot: SOFA_SPOT },
  bench: { access: { x: BENCH.x, z: BENCH.z + 0.75 }, spot: { x: BENCH.x, y: 0, z: BENCH.z - 0.1, yaw: 0 } },
  swing: { access: { x: SWING.x, z: SWING.z + 0.85 }, spot: { x: SWING.x, y: 0, z: SWING.z - 0.1, yaw: 0 } },
  stool1: { access: { x: STOOLS[0].x, z: STOOLS[0].z - 0.6 }, spot: { x: STOOLS[0].x, y: 0, z: STOOLS[0].z - 0.05, yaw: 0 } },
  stool2: { access: { x: STOOLS[1].x, z: STOOLS[1].z - 0.6 }, spot: { x: STOOLS[1].x, y: 0, z: STOOLS[1].z - 0.05, yaw: 0 } },
};

// 公主現在在哪一區（區域按鈕用來亮起來）：先看庭院與廚房，再分臥室與客廳
export function zoneAt(x: number, z: number): ZoneId {
  if (z > LIVING.maxZ) return "yard";
  if (x > LIVING.maxX) return "kitchen";
  return x < -1.4 ? "bedroom" : "living";
}

// 各區的「集合點」：區域按鈕按下去，公主走到這裡。
export const ZONE_IDS = ["bedroom", "living", "kitchen", "yard"] as const;
export type ZoneId = (typeof ZONE_IDS)[number];
export const ZONE_ANCHORS: Record<ZoneId, { x: number; z: number }> = {
  bedroom: { x: -2.3, z: 0.3 },
  living: { x: 1.2, z: 0.9 },
  kitchen: { x: 7.4, z: 1.7 },
  yard: { x: 0, z: 4.9 },
};

// 走路時要繞開的東西（長方形）。家具位置（FURNITURE_SLOTS）的長方形也在裡面，
// 因為買了家具之後它就在那裡；tests/shop.test.ts 會檢查兩邊是一致的。
export const OBSTACLES: { id: string; rect: Rect }[] = [
  { id: "bed", rect: { minX: BED.x - BED.width / 2, maxX: BED.x + BED.width / 2, minZ: BED.z - BED.length / 2, maxZ: BED.z + BED.length / 2 } },
  { id: "sofa", rect: { minX: SOFA.x - SOFA.width / 2, maxX: SOFA.x + SOFA.width / 2, minZ: SOFA.z - SOFA.depth / 2, maxZ: SOFA.z + SOFA.depth / 2 } },
  { id: "slot:back-left", rect: { minX: -2.4, maxX: -1.1, minZ: -2.95, maxZ: -1.95 } },
  { id: "slot:back-mid", rect: { minX: -0.65, maxX: 1.05, minZ: -3.0, maxZ: -2.2 } },
  { id: "slot:left-front", rect: { minX: -4.9, maxX: -3.3, minZ: 0.0, maxZ: 1.9 } },
  { id: "slot:edge", rect: { minX: 4.7, maxX: 5.0, minZ: 0.25, maxZ: 0.55 } },
  { id: "island", rect: { minX: ISLAND.x - ISLAND.width / 2, maxX: ISLAND.x + ISLAND.width / 2, minZ: ISLAND.z - ISLAND.depth / 2, maxZ: ISLAND.z + ISLAND.depth / 2 } },
  { id: "stool1", rect: { minX: STOOLS[0].x - 0.22, maxX: STOOLS[0].x + 0.22, minZ: STOOLS[0].z - 0.22, maxZ: STOOLS[0].z + 0.22 } },
  { id: "stool2", rect: { minX: STOOLS[1].x - 0.22, maxX: STOOLS[1].x + 0.22, minZ: STOOLS[1].z - 0.22, maxZ: STOOLS[1].z + 0.22 } },
  { id: "bench", rect: { minX: BENCH.x - BENCH.width / 2, maxX: BENCH.x + BENCH.width / 2, minZ: BENCH.z - BENCH.depth / 2, maxZ: BENCH.z + BENCH.depth / 2 } },
  { id: "tree", rect: { minX: TREE.x - 0.4, maxX: TREE.x + 0.4, minZ: TREE.z - 0.4, maxZ: TREE.z + 0.4 } },
  { id: "swing", rect: { minX: SWING.x - SWING.width / 2, maxX: SWING.x + SWING.width / 2, minZ: SWING.z - SWING.depth / 2, maxZ: SWING.z + SWING.depth / 2 } },
  { id: "pond", rect: { minX: POND.x - POND.r, maxX: POND.x + POND.r, minZ: POND.z - POND.r, maxZ: POND.z + POND.r } },
  { id: "flowerbed-left", rect: { minX: -4.5, maxX: -2.3, minZ: 3.5, maxZ: 4.0 } },
  { id: "flowerbed-mid", rect: { minX: 3.6, maxX: 5.2, minZ: 3.5, maxZ: 4.0 } },
  { id: "flowerbed-right", rect: { minX: 8.4, maxX: 9.4, minZ: 3.5, maxZ: 4.4 } },
];

const EPS = 1e-6;

export function inflate(r: Rect, d: number): Rect {
  return { minX: r.minX - d, maxX: r.maxX + d, minZ: r.minZ - d, maxZ: r.maxZ + d };
}

export function insideStrict(x: number, z: number, r: Rect): boolean {
  return x > r.minX + EPS && x < r.maxX - EPS && z > r.minZ + EPS && z < r.maxZ - EPS;
}

// 線段有沒有穿過長方形「內部」（只擦過邊不算）
export function segmentCrossesRect(ax: number, az: number, bx: number, bz: number, r: Rect): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-12) return q >= 0; // 平行於這一邊：在裡面才可能相交
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  if (!clip(-dx, ax - r.minX) || !clip(dx, r.maxX - ax) || !clip(-dz, az - r.minZ) || !clip(dz, r.maxZ - az)) return false;
  if (t1 - t0 < 1e-9) return false;
  const tm = (t0 + t1) / 2;
  return insideStrict(ax + dx * tm, az + dz * tm, r);
}

export function clampToWalkArea(x: number, z: number): { x: number; z: number } {
  return {
    x: Math.min(WALK_AREA.maxX, Math.max(WALK_AREA.minX, x)),
    z: Math.min(WALK_AREA.maxZ, Math.max(WALK_AREA.minZ, z)),
  };
}

const INFLATED = OBSTACLES.map((o) => inflate(o.rect, BODY_RADIUS));

function blockedAt(x: number, z: number, skip = -1): boolean {
  return INFLATED.some((r, i) => i !== skip && insideStrict(x, z, r));
}

// 把一個點移到最近的「走得到」的地方：先夾進範圍，若落在障礙物裡就推到障礙物外面。
export function nearestFree(x: number, z: number): { x: number; z: number } {
  let p = clampToWalkArea(x, z);
  for (let guard = 0; guard < 8; guard++) {
    const hit = INFLATED.findIndex((r) => insideStrict(p.x, p.z, r));
    if (hit < 0) return p;
    const r = INFLATED[hit];
    const outs = [
      { x: r.minX, z: p.z },
      { x: r.maxX, z: p.z },
      { x: p.x, z: r.minZ },
      { x: p.x, z: r.maxZ },
    ]
      .filter((c) => c.x >= WALK_AREA.minX && c.x <= WALK_AREA.maxX && c.z >= WALK_AREA.minZ && c.z <= WALK_AREA.maxZ)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    if (outs.length === 0) return p;
    p = outs.find((c) => !blockedAt(c.x, c.z)) ?? outs[0];
  }
  return p;
}

function clearLine(ax: number, az: number, bx: number, bz: number): boolean {
  return !INFLATED.some((r) => segmentCrossesRect(ax, az, bx, bz, r));
}

// 從 (fx,fz) 走到 (tx,tz) 的路線：回傳要經過的點（不含起點，含終點）。
// 直線走得通就直接走；否則沿著障礙物的角繞過去（最短路徑）。
export function findPath(fx: number, fz: number, tx: number, tz: number): { x: number; z: number }[] {
  const goal = nearestFree(tx, tz);
  if (clearLine(fx, fz, goal.x, goal.z)) return [goal];
  const nodes: { x: number; z: number }[] = [{ x: fx, z: fz }, goal];
  INFLATED.forEach((r, i) => {
    for (const [x, z] of [[r.minX, r.minZ], [r.maxX, r.minZ], [r.minX, r.maxZ], [r.maxX, r.maxZ]] as const) {
      if (x < WALK_AREA.minX - EPS || x > WALK_AREA.maxX + EPS || z < WALK_AREA.minZ - EPS || z > WALK_AREA.maxZ + EPS) continue;
      if (blockedAt(x, z, i)) continue;
      nodes.push({ x, z });
    }
  });
  const n = nodes.length;
  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const done = new Array<boolean>(n).fill(false);
  dist[0] = 0;
  for (let step = 0; step < n; step++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || dist[u] === Infinity) break;
    done[u] = true;
    if (u === 1) break;
    for (let v = 0; v < n; v++) {
      if (done[v]) continue;
      const d = Math.hypot(nodes[u].x - nodes[v].x, nodes[u].z - nodes[v].z);
      if (dist[u] + d >= dist[v]) continue;
      if (!clearLine(nodes[u].x, nodes[u].z, nodes[v].x, nodes[v].z)) continue;
      dist[v] = dist[u] + d;
      prev[v] = u;
    }
  }
  if (prev[1] < 0) return [goal]; // 找不到路（不該發生）：直接走過去
  const out: { x: number; z: number }[] = [];
  for (let i = 1; i >= 0 && i !== 0; i = prev[i]) out.unshift(nodes[i]);
  return out;
}

function exitSteps(state: PlanState): Step[] {
  if (state.furniture === "bed") {
    return [
      { x: BED_ACCESS.x, y: 0, z: BED_ACCESS.z, yaw: -Math.PI / 2, pose: "stand", walking: false, duration: 0.7, furniture: null },
    ];
  }
  if (state.furniture) {
    const a = SEATS[state.furniture].access;
    return [{ x: a.x, y: 0, z: a.z, yaw: 0, pose: "stand", walking: false, duration: 0.5, furniture: null }];
  }
  return [];
}

// 走到 (x,z)：知道目前位置就繞過障礙物，不知道就直接走過去。
function walkSteps(from: { x: number; z: number } | null, x: number, z: number): Step[] {
  const goal = clampToWalkArea(x, z);
  const points = from ? findPath(from.x, from.z, goal.x, goal.z) : [goal];
  return points.map((p) => ({ x: p.x, y: 0, z: p.z, pose: "stand" as const, walking: true, furniture: null }));
}

// 目前走到哪（用來接續下一段路）：最後一步的位置，沒有就用狀態裡的位置
function endOf(steps: Step[], state: PlanState): { x: number; z: number } | null {
  const last = steps.at(-1);
  if (last) return { x: last.x, z: last.z };
  return state.x !== undefined && state.z !== undefined ? { x: state.x, z: state.z } : null;
}

export function planFor(state: PlanState, action: Action): Step[] {
  switch (action.kind) {
    case "walk": {
      const steps = exitSteps(state);
      return [...steps, ...walkSteps(endOf(steps, state), action.x, action.z)];
    }
    case "stand":
      return exitSteps(state);
    case "sit": {
      const id = action.on ?? "sofa";
      if (state.furniture === id) return [];
      const seat = SEATS[id];
      const steps = exitSteps(state);
      const walk = walkSteps(endOf(steps, state), seat.access.x, seat.access.z);
      return [
        ...steps,
        ...walk,
        { x: seat.spot.x, y: seat.spot.y, z: seat.spot.z, yaw: seat.spot.yaw, pose: "sit", walking: false, duration: 0.7, furniture: id },
      ];
    }
    case "lie": {
      if (state.furniture === "bed") return [];
      const steps = exitSteps(state);
      const walk = walkSteps(endOf(steps, state), BED_ACCESS.x, BED_ACCESS.z);
      return [
        ...steps,
        ...walk,
        { x: BED_SPOT.x, y: BED_SPOT.y, z: BED_SPOT.z, yaw: BED_SPOT.yaw, pose: "lie", walking: false, duration: 0.9, furniture: "bed" },
      ];
    }
  }
}
