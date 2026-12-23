// 搭配公主：小朋友自己選臉型、髮型、髮色、膚色、眼睛、洋裝顏色、裙子，組出「我的公主」。
// 這裡只有選項與規則（純數字，沒有 three，也不碰畫面），所以可以直接用 Node 測試。
// 選項都是免費的「基本造型」；商店買的髮型、衣服、鞋子、首飾仍然會穿在上面。
import { FACE_SHAPE_IDS, FACE_SHAPES, type FaceShapeId } from "../room/faceshape.ts";
import type { PrincessPreset } from "../room/princess.ts";
import { HAIR_SHAPES, SKIRT_SHAPES, type HairShape, type SkirtShape } from "../shop/catalog.ts";

export const DESIGN_KEY = "zhuyin.design";
export const CUSTOM_ID = "mine";
export const CUSTOM_NAME = "我的公主";

export type DesignSlot = "face" | "hair" | "hairColor" | "skin" | "eye" | "dress" | "skirt";

export interface DesignOption {
  id: string;
  name: string;
  color?: number; // 顏色類的選項：格子裡顯示的顏色
}

// 畫面上的分頁：順序就是小朋友從上到下裝扮的順序
export const DESIGN_SLOTS: { id: DesignSlot; label: string; title: string }[] = [
  { id: "face", label: "臉型", title: "選臉型" },
  { id: "hair", label: "髮型", title: "選髮型" },
  { id: "hairColor", label: "髮色", title: "選頭髮的顏色" },
  { id: "skin", label: "膚色", title: "選皮膚的顏色" },
  { id: "eye", label: "眼睛", title: "選眼睛的顏色" },
  { id: "dress", label: "洋裝", title: "選洋裝的顏色" },
  { id: "skirt", label: "裙子", title: "選裙子的款式" },
];

const HAIR_NAMES: Record<HairShape, string> = {
  long: "長直髮",
  twin: "雙馬尾",
  bun: "丸子頭",
  bob: "鮑伯頭",
  ponytail: "高馬尾",
  braid: "麻花辮",
  curly: "捲髮",
  sidePony: "側邊馬尾",
  pixie: "俏皮短髮",
  twinBuns: "雙丸子",
};

const SKIRT_NAMES: Record<SkirtShape, string> = {
  aline: "A字裙",
  mini: "短裙",
  long: "長裙",
  tutu: "蓬蓬裙",
  pleated: "百褶裙",
  ruffle: "荷葉裙",
  balloon: "泡泡裙",
};

const SKIN_TONES: DesignOption[] = [
  { id: "porcelain", name: "粉白", color: 0xfae3d4 },
  { id: "peach", name: "蜜桃", color: 0xf6cdb2 },
  { id: "honey", name: "蜂蜜", color: 0xeebb98 },
  { id: "wheat", name: "小麥", color: 0xe2ac84 },
  { id: "caramel", name: "焦糖", color: 0xc98b62 },
  { id: "cocoa", name: "可可", color: 0x9a6544 },
];

const HAIR_COLORS: DesignOption[] = [
  { id: "black", name: "墨黑", color: 0x24202e },
  { id: "darkBrown", name: "深棕", color: 0x4a2f22 },
  { id: "chestnut", name: "栗色", color: 0x7a4a2f },
  { id: "caramel", name: "焦糖", color: 0xc98a4b },
  { id: "blonde", name: "金色", color: 0xe8c36a },
  { id: "ginger", name: "薑紅", color: 0xd96a4a },
  { id: "pink", name: "粉紅", color: 0xf29bb8 },
  { id: "lilac", name: "淡紫", color: 0xc9b8ec },
  { id: "sky", name: "天藍", color: 0x7fb6e8 },
  { id: "silver", name: "銀白", color: 0xf2efe6 },
];

const EYE_COLORS: DesignOption[] = [
  { id: "brown", name: "咖啡", color: 0x5a3a28 },
  { id: "black", name: "墨黑", color: 0x2a2433 },
  { id: "amber", name: "琥珀", color: 0xc4572e },
  { id: "green", name: "森林綠", color: 0x2f6f55 },
  { id: "teal", name: "湖水綠", color: 0x3c9aa8 },
  { id: "blue", name: "海洋藍", color: 0x3f6fc0 },
  { id: "violet", name: "葡萄紫", color: 0x7a58c4 },
  { id: "rose", name: "玫瑰粉", color: 0xd0679a },
];

// 洋裝顏色，每一色配一個搭得起來的點綴色（髮圈、鞋子、領口）
const DRESS_COLORS: (DesignOption & { color: number; accent: number })[] = [
  { id: "pink", name: "粉紅", color: 0xff8fb1, accent: 0xffd36b },
  { id: "red", name: "蘋果紅", color: 0xf26a6a, accent: 0xfff1a8 },
  { id: "orange", name: "橘子", color: 0xff9a5a, accent: 0xfff1a8 },
  { id: "yellow", name: "檸檬黃", color: 0xffd36b, accent: 0xff8fb1 },
  { id: "green", name: "草綠", color: 0x9be28a, accent: 0xffffff },
  { id: "mint", name: "薄荷", color: 0x5fcfc0, accent: 0xfff1a8 },
  { id: "sky", name: "天空藍", color: 0x8fc4ff, accent: 0xffffff },
  { id: "purple", name: "葡萄紫", color: 0xa88bf0, accent: 0xffd36b },
  { id: "lilac", name: "薰衣草", color: 0xd4b8f5, accent: 0xff8fb1 },
  { id: "white", name: "雲朵白", color: 0xfdf7f2, accent: 0xff8fb1 },
];

export interface PrincessDesign {
  face: FaceShapeId;
  hair: HairShape;
  hairColor: string;
  skin: string;
  eye: string;
  dress: string;
  skirt: SkirtShape;
}

export const DEFAULT_DESIGN: PrincessDesign = {
  face: "egg",
  hair: "ponytail",
  hairColor: "blonde",
  skin: "honey",
  eye: "blue",
  dress: "orange",
  skirt: "aline",
};

// 某一類有哪些選項（畫面上一格一個）
export function optionsFor(slot: DesignSlot): DesignOption[] {
  switch (slot) {
    case "face":
      return FACE_SHAPE_IDS.map((id) => ({ id, name: FACE_SHAPES[id].name }));
    case "hair":
      return HAIR_SHAPES.map((id) => ({ id, name: HAIR_NAMES[id] }));
    case "hairColor":
      return HAIR_COLORS;
    case "skin":
      return SKIN_TONES;
    case "eye":
      return EYE_COLORS;
    case "dress":
      return DRESS_COLORS;
    case "skirt":
      return SKIRT_SHAPES.map((id) => ({ id, name: SKIRT_NAMES[id] }));
  }
}

// 設計裡存的欄位名稱（hair 存髮型、hairColor 存髮色）
const FIELD: Record<DesignSlot, keyof PrincessDesign> = {
  face: "face",
  hair: "hair",
  hairColor: "hairColor",
  skin: "skin",
  eye: "eye",
  dress: "dress",
  skirt: "skirt",
};

export function currentOf(design: PrincessDesign, slot: DesignSlot): string {
  return design[FIELD[slot]];
}

const isOption = (slot: DesignSlot, id: unknown): id is string => typeof id === "string" && optionsFor(slot).some((o) => o.id === id);

// 換一個選項。選項不存在就原封不動回傳。
export function withOption(design: PrincessDesign, slot: DesignSlot, id: string): PrincessDesign {
  if (!isOption(slot, id)) return design;
  return { ...design, [FIELD[slot]]: id } as PrincessDesign;
}

const colorOf = (slot: "skin" | "hairColor" | "eye", id: string): number => {
  const opts = optionsFor(slot);
  return (opts.find((o) => o.id === id) ?? opts[0]).color as number; // 顏色類的選項一定有 color
};

// 設計 → 3D 公主用的「預設造型」
export function designToPreset(design: PrincessDesign): PrincessPreset {
  const shape = FACE_SHAPES[design.face] ?? FACE_SHAPES.egg;
  const dress = DRESS_COLORS.find((d) => d.id === design.dress) ?? DRESS_COLORS[0];
  return {
    id: CUSTOM_ID,
    name: CUSTOM_NAME,
    skin: colorOf("skin", design.skin),
    hair: colorOf("hairColor", design.hairColor),
    hairStyle: design.hair,
    eye: colorOf("eye", design.eye),
    dress: dress.color,
    accent: dress.accent,
    faceW: shape.faceW,
    faceH: shape.faceH,
    eyeSize: 0.037,
    eyeGap: 0.082,
    mouth: "smile",
    freckles: false,
    faceShape: design.face,
    skirt: design.skirt,
  };
}

// 縮圖的快取鍵：只算這一類縮圖看得到的部分，換洋裝顏色不用重拍臉和髮型的縮圖
export function thumbKey(design: PrincessDesign, slot: DesignSlot): string {
  switch (slot) {
    case "face":
      return [design.face, design.skin, design.hairColor, design.eye].join("|"); // 臉型縮圖固定用盤髮，不受髮型影響
    case "hair":
    case "hairColor":
      return [design.hair, design.hairColor, design.face, design.skin].join("|");
    default:
      return JSON.stringify(design);
  }
}

// ---------- 存檔 ----------
export function serializeDesign(design: PrincessDesign): string {
  return JSON.stringify({ v: 1, ...design });
}

// 讀檔：什麼都讀不到、壞掉、或某個欄位不認得，都回到預設，一個欄位壞了不會連累其他欄位。
export function parseDesign(raw: string | null | undefined): PrincessDesign {
  if (!raw) return DEFAULT_DESIGN;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_DESIGN;
  }
  if (typeof data !== "object" || data === null) return DEFAULT_DESIGN;
  const rec = data as Record<string, unknown>;
  let out = DEFAULT_DESIGN;
  for (const slot of DESIGN_SLOTS) {
    const v = rec[FIELD[slot.id]];
    if (isOption(slot.id, v)) out = withOption(out, slot.id, v);
  }
  return out;
}

export function loadDesign(): PrincessDesign {
  try {
    return parseDesign(localStorage.getItem(DESIGN_KEY));
  } catch {
    return DEFAULT_DESIGN;
  }
}

export function saveDesign(design: PrincessDesign): void {
  try {
    localStorage.setItem(DESIGN_KEY, serializeDesign(design));
  } catch {
    // 無法儲存就算了
  }
}

// 「隨機」按鈕：每一類各抽一個。rng 要回傳 [0, 1)。
export function randomDesign(rng: () => number = Math.random): PrincessDesign {
  let out = DEFAULT_DESIGN;
  for (const slot of DESIGN_SLOTS) {
    const opts = optionsFor(slot.id);
    out = withOption(out, slot.id, opts[Math.min(opts.length - 1, Math.floor(rng() * opts.length))].id);
  }
  return out;
}
