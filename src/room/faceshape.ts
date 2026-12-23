// 臉型：四種都是「上半部窄、下巴收尖」的鵝蛋系臉，沒有圓臉，也沒有寬額頭。
// 純數字，不依賴 three，測試與「搭配公主」的選項都直接用它。
export const FACE_SHAPE_IDS = ["egg", "melon", "sweet", "slim"] as const;
export type FaceShapeId = (typeof FACE_SHAPE_IDS)[number];

export interface FaceShape {
  id: FaceShapeId;
  name: string;
  skullW: number; // 整顆頭的橫向寬度（1＝正圓）；越小，額頭與太陽穴越窄
  jawTaper: number; // 下巴處再比臉頰窄多少（0＝不收）
  chinDrop: number; // 下巴比球形往下多拉多少
  faceW: number; // 頭整體的橫向縮放
  faceH: number; // 頭整體的縱向縮放
}

export const FACE_SHAPES: Record<FaceShapeId, FaceShape> = {
  // 鵝蛋臉：原本的標準臉型
  egg: { id: "egg", name: "鵝蛋臉", skullW: 0.86, jawTaper: 0.22, chinDrop: 0.15, faceW: 0.98, faceH: 1.02 },
  // 瓜子臉：下巴更尖、更長
  melon: { id: "melon", name: "瓜子臉", skullW: 0.83, jawTaper: 0.36, chinDrop: 0.21, faceW: 0.95, faceH: 1.04 },
  // 甜美臉：臉頰稍微豐潤、下巴短一點，但還是鵝蛋形，不是圓臉
  sweet: { id: "sweet", name: "甜美臉", skullW: 0.89, jawTaper: 0.14, chinDrop: 0.08, faceW: 1.0, faceH: 0.99 },
  // 修長臉：窄而長，像小模特兒
  slim: { id: "slim", name: "修長臉", skullW: 0.8, jawTaper: 0.25, chinDrop: 0.24, faceW: 0.93, faceH: 1.07 },
};

export const DEFAULT_FACE_SHAPE: FaceShapeId = "egg";

export function faceShapeOf(id: FaceShapeId | undefined): FaceShape {
  return FACE_SHAPES[id ?? DEFAULT_FACE_SHAPE] ?? FACE_SHAPES[DEFAULT_FACE_SHAPE];
}

// 髮型、頭飾、耳飾都是照「標準鵝蛋臉」做的；臉型換了，要照頭寬等比例橫向縮放。
export const BASE_SKULL_W = FACE_SHAPES.egg.skullW;
