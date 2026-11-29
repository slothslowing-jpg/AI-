// 房間裡的動作計畫（純邏輯，不依賴 Three.js，方便測試）。
// 座標：x 向右、z 向前（朝鏡頭）、y 向上。公主預設面向 +z。

export type Pose = "stand" | "sit" | "lie";
export type Furniture = "bed" | "sofa" | null;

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
  | { kind: "sit" }
  | { kind: "lie" };

export interface PlanState {
  furniture: Furniture;
}

// 可自由行走的長方形區域（凸形，直線一定不會穿過家具）。
export const WALK_AREA = { minX: -2.8, maxX: 4.6, minZ: -1.7, maxZ: 2.1 };
export const WALK_SPEED = 2.4;

// 床：長邊沿 z 軸，床頭靠後牆；人躺下時頭朝 -z，剛好順著床的方向。
export const BED = { x: -4.0, z: -1.7, width: 1.8, length: 2.6, top: 0.5 };
export const BED_ACCESS = { x: -2.8, z: -1.5 };
export const BED_SPOT = { x: -4.0, y: BED.top, z: -1.66, yaw: 0 };

// 沙發：靠後牆，面向 +z；坐下時腳朝前。
export const SOFA = { x: 3.2, z: -2.475, width: 2.6, depth: 1.05, seatTop: 0.42 };
export const SOFA_ACCESS = { x: 3.2, z: -1.5 };
export const SOFA_SPOT = { x: 3.2, y: 0, z: -2.35, yaw: 0 };

export function clampToWalkArea(x: number, z: number): { x: number; z: number } {
  return {
    x: Math.min(WALK_AREA.maxX, Math.max(WALK_AREA.minX, x)),
    z: Math.min(WALK_AREA.maxZ, Math.max(WALK_AREA.minZ, z)),
  };
}

function exitSteps(state: PlanState): Step[] {
  if (state.furniture === "bed") {
    return [
      { x: BED_ACCESS.x, y: 0, z: BED_ACCESS.z, yaw: -Math.PI / 2, pose: "stand", walking: false, duration: 0.7, furniture: null },
    ];
  }
  if (state.furniture === "sofa") {
    return [
      { x: SOFA_ACCESS.x, y: 0, z: SOFA_ACCESS.z, yaw: 0, pose: "stand", walking: false, duration: 0.5, furniture: null },
    ];
  }
  return [];
}

function walkStep(x: number, z: number): Step {
  const p = clampToWalkArea(x, z);
  return { x: p.x, y: 0, z: p.z, pose: "stand", walking: true, furniture: null };
}

export function planFor(state: PlanState, action: Action): Step[] {
  switch (action.kind) {
    case "walk":
      return [...exitSteps(state), walkStep(action.x, action.z)];
    case "stand":
      return exitSteps(state);
    case "sit":
      if (state.furniture === "sofa") return [];
      return [
        ...exitSteps(state),
        walkStep(SOFA_ACCESS.x, SOFA_ACCESS.z),
        { x: SOFA_SPOT.x, y: SOFA_SPOT.y, z: SOFA_SPOT.z, yaw: SOFA_SPOT.yaw, pose: "sit", walking: false, duration: 0.7, furniture: "sofa" },
      ];
    case "lie":
      if (state.furniture === "bed") return [];
      return [
        ...exitSteps(state),
        walkStep(BED_ACCESS.x, BED_ACCESS.z),
        { x: BED_SPOT.x, y: BED_SPOT.y, z: BED_SPOT.z, yaw: BED_SPOT.yaw, pose: "lie", walking: false, duration: 0.9, furniture: "bed" },
      ];
  }
}
