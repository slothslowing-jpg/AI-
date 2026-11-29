// 商品目錄：型別、款式列舉、檢查規則（純邏輯，不依賴 Three.js，方便測試）。
// 資料本身在 content/shop.json（由 tools/generate-shop.mjs 產生）。

export const CATEGORY_IDS = [
  "hair",
  "glasses",
  "top",
  "pants",
  "skirt",
  "shoes",
  "jewelry",
  "furniture",
  "wallpaper",
  "floor",
  "pet",
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export type Color = string; // "#rrggbb"

// ---------- 款式 ----------
export const HAIR_SHAPES = ["long", "twin", "bun", "bob", "ponytail", "braid", "curly", "sidePony", "pixie", "twinBuns"] as const;
export type HairShape = (typeof HAIR_SHAPES)[number];
export interface HairLook {
  shape: HairShape;
  color: Color;
  tie: Color; // 髮圈、蝴蝶結的顏色
}

export const GLASSES_SHAPES = ["round", "square", "cat", "heart", "star", "oval", "sun"] as const;
export type GlassesShape = (typeof GLASSES_SHAPES)[number];
export interface GlassesLook {
  shape: GlassesShape;
  frame: Color;
  lens: Color;
  lensOpacity: number;
}

export const TOP_STYLES = ["dress", "tee", "tank", "long", "puff", "hoodie", "cardigan", "blouse", "ruffle"] as const;
export type TopStyle = (typeof TOP_STYLES)[number];
export const PATTERNS = ["none", "stripe", "dots", "stars"] as const;
export type Pattern = (typeof PATTERNS)[number];
export interface TopLook {
  style: TopStyle; // "dress" 是公主出場時穿的洋裝上身，商店裡沒有
  color: Color;
  trim: Color;
  pattern: Pattern;
  patternColor: Color;
}

export const PANTS_LENGTHS = ["long", "capri", "bermuda", "shorts", "bloomers"] as const;
export type PantsLength = (typeof PANTS_LENGTHS)[number];
// 褲管從髖部往下蓋到哪裡（單位同 3D 場景；膝蓋 0.43、腳踝 0.86）。
export const PANTS_COVER: Record<PantsLength, number> = {
  long: 0.8,
  capri: 0.6,
  bermuda: 0.44,
  shorts: 0.26,
  bloomers: 0.16,
};
export const MIN_PANTS_COVER = 0.14; // 再短就不算褲子，商店不能賣
export interface PantsLook {
  length: PantsLength;
  color: Color;
  trim: Color;
  pattern: Pattern;
  patternColor: Color;
}

export const SKIRT_SHAPES = ["aline", "mini", "long", "tutu", "pleated", "ruffle", "balloon"] as const;
export type SkirtShape = (typeof SKIRT_SHAPES)[number];
export interface SkirtLook {
  shape: SkirtShape;
  color: Color;
  trim: Color;
  pattern: Pattern;
  patternColor: Color;
}

export const SHOE_TYPES = ["sneaker", "flat", "ankleBoot", "longBoot", "slipper", "heel", "sandal", "platform"] as const;
export type ShoeType = (typeof SHOE_TYPES)[number];
export interface ShoesLook {
  type: ShoeType;
  color: Color;
  sole: Color;
  trim: Color;
}

export const JEWELRY_STYLES = ["headwear", "earring", "ring", "necklace"] as const;
export type JewelryStyle = (typeof JEWELRY_STYLES)[number];
export const JEWELRY_KINDS = {
  headwear: ["crown", "flowerCrown", "bowBand", "catEars", "starClip"],
  earring: ["pearl", "hoop", "starDrop", "heartDrop", "flower"],
  ring: ["gem", "heart", "flower", "band", "star"],
  necklace: ["pearl", "heartPendant", "starPendant", "chain", "beads"],
} as const satisfies Record<JewelryStyle, readonly string[]>;
export interface JewelryLook {
  style: JewelryStyle;
  kind: string;
  color: Color;
  gem: Color;
}

// ---------- 房間：家具位置 ----------
export const FURNITURE_SLOTS_IDS = ["back-left", "back-mid", "left-front", "edge"] as const;
export type FurnitureSlot = (typeof FURNITURE_SLOTS_IDS)[number];

// 家具只放在公主走不到的地方（WALK_AREA 之外、床與沙發之外），走路路線永遠不會穿過家具。
// x、z 是位置中心；w 是沿牆方向的寬、d 是離牆的深；yaw 讓家具正面朝向房間。
export const FURNITURE_SLOTS: Record<FurnitureSlot, { x: number; z: number; w: number; d: number; maxH: number; yaw: number }> = {
  "back-left": { x: -1.75, z: -2.45, w: 1.3, d: 1.0, maxH: 2.1, yaw: 0 },
  "back-mid": { x: 0.2, z: -2.6, w: 1.7, d: 0.8, maxH: 0.8, yaw: 0 }, // 在窗戶下方，不能擋住窗
  "left-front": { x: -4.1, z: 0.95, w: 1.9, d: 1.6, maxH: 1.6, yaw: Math.PI / 2 },
  edge: { x: 4.85, z: 0.4, w: 0.3, d: 0.3, maxH: 1.7, yaw: 0 },
};

// 每種家具的尺寸（w 寬、d 深、h 高），必須放得進所屬位置。
export const FURNITURE_KINDS = {
  wardrobe: { slot: "back-left", w: 1.2, d: 0.8, h: 1.9 },
  bookshelf: { slot: "back-left", w: 1.2, d: 0.45, h: 1.8 },
  dresser: { slot: "back-left", w: 1.2, d: 0.7, h: 1.0 },
  castleCupboard: { slot: "back-left", w: 1.2, d: 0.75, h: 2.0 },
  showcase: { slot: "back-left", w: 1.0, d: 0.55, h: 1.7 },
  toyChest: { slot: "back-mid", w: 1.3, d: 0.65, h: 0.6 },
  bench: { slot: "back-mid", w: 1.5, d: 0.5, h: 0.5 },
  lowShelf: { slot: "back-mid", w: 1.6, d: 0.4, h: 0.75 },
  fishTank: { slot: "back-mid", w: 1.4, d: 0.6, h: 0.78 },
  toyPiano: { slot: "back-mid", w: 1.3, d: 0.6, h: 0.75 },
  desk: { slot: "left-front", w: 1.5, d: 1.1, h: 0.95 },
  dressingTable: { slot: "left-front", w: 1.3, d: 1.0, h: 1.5 },
  playTent: { slot: "left-front", w: 1.7, d: 1.6, h: 1.5 },
  dollhouse: { slot: "left-front", w: 1.5, d: 0.9, h: 1.5 },
  easel: { slot: "left-front", w: 1.0, d: 0.9, h: 1.5 },
  floorLamp: { slot: "edge", w: 0.3, d: 0.3, h: 1.6 },
  plant: { slot: "edge", w: 0.3, d: 0.3, h: 1.1 },
  globe: { slot: "edge", w: 0.3, d: 0.3, h: 1.0 },
  hatStand: { slot: "edge", w: 0.3, d: 0.3, h: 1.6 },
  vaseStand: { slot: "edge", w: 0.3, d: 0.3, h: 1.2 },
} as const satisfies Record<string, { slot: FurnitureSlot; w: number; d: number; h: number }>;
export type FurnitureKind = keyof typeof FURNITURE_KINDS;
export interface FurnitureLook {
  kind: FurnitureKind;
  slot: FurnitureSlot;
  color: Color;
  accent: Color;
}

// ---------- 房間：壁紙、地板、寵物 ----------
export const WALLPAPER_PATTERNS = ["stripe", "dots", "hearts", "stars", "checks", "flowers", "clouds", "diamonds", "waves", "zigzag"] as const;
export type WallpaperPattern = (typeof WALLPAPER_PATTERNS)[number];
export interface WallpaperLook {
  pattern: WallpaperPattern;
  base: Color;
  accent: Color;
}

export const FLOOR_PATTERNS = ["planks", "checker", "tiles", "diagonal", "carpet", "grass", "stripes", "dots", "wave", "parquet"] as const;
export type FloorPattern = (typeof FLOOR_PATTERNS)[number];
export interface FloorLook {
  pattern: FloorPattern;
  base: Color;
  accent: Color;
}

export const PET_KINDS = ["cat", "dog", "rabbit", "hamster", "bear", "duck", "chick", "penguin", "pig", "fox"] as const;
export type PetKind = (typeof PET_KINDS)[number];
export interface PetLook {
  kind: PetKind;
  color: Color;
  accent: Color;
}

export interface LookMap {
  hair: HairLook;
  glasses: GlassesLook;
  top: TopLook;
  pants: PantsLook;
  skirt: SkirtLook;
  shoes: ShoesLook;
  jewelry: JewelryLook;
  furniture: FurnitureLook;
  wallpaper: WallpaperLook;
  floor: FloorLook;
  pet: PetLook;
}

// ---------- 商品 ----------
export type Item = {
  [C in CategoryId]: {
    id: string;
    category: C;
    name: string;
    basePrice: number; // 調整前的價格
    price: number; // 實際售價 = basePrice + RULES.shop.priceAdjustmentPerItem
    look: LookMap[C];
    coversChest?: boolean; // 上衣：一定要蓋住胸口
    coversHips?: boolean; // 褲子、裙子：一定要蓋住髖部
  };
}[CategoryId];

export interface Category {
  id: CategoryId;
  name: string;
  items: Item[];
}

export interface Catalog {
  categories: Category[];
  items: Item[]; // 全部商品
  byId: Map<string, Item>;
}

// 穿戴位置：同一個位置同時只能有一件。褲子與裙子共用「下身」；首飾依款式分成四個位置；每個家具位置各放一件。
export type SlotKey =
  | "hair"
  | "glasses"
  | "top"
  | "bottom"
  | "shoes"
  | JewelryStyle
  | "wallpaper"
  | "floor"
  | "pet"
  | `furniture:${FurnitureSlot}`;

export function slotOf(item: Item): SlotKey {
  switch (item.category) {
    case "pants":
    case "skirt":
      return "bottom";
    case "jewelry":
      return item.look.style;
    case "furniture":
      return `furniture:${item.look.slot}`;
    default:
      return item.category;
  }
}

// ---------- 檢查 ----------
const HEX = /^#[0-9a-fA-F]{6}$/;
const isColor = (v: unknown): v is Color => typeof v === "string" && HEX.test(v);
const oneOf = (list: readonly string[], v: unknown): boolean => typeof v === "string" && list.includes(v);

export function hexToRgb(c: Color): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colorDistance(a: Color, b: Color): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

// 回傳錯誤訊息；沒有問題時回傳 null。
export function validateLook(category: CategoryId, look: unknown): string | null {
  if (typeof look !== "object" || look === null) return "look 必須是物件";
  const l = look as Record<string, unknown>;
  const colors = (...keys: string[]): string | null => {
    for (const k of keys) if (!isColor(l[k])) return `${k} 必須是 #rrggbb 色碼`;
    return null;
  };
  switch (category) {
    case "hair":
      return !oneOf(HAIR_SHAPES, l.shape) ? "未知的髮型" : colors("color", "tie");
    case "glasses":
      if (!oneOf(GLASSES_SHAPES, l.shape)) return "未知的鏡框";
      if (typeof l.lensOpacity !== "number" || l.lensOpacity < 0 || l.lensOpacity > 1) return "lensOpacity 必須介於 0 到 1";
      return colors("frame", "lens");
    case "top":
      if (!oneOf(TOP_STYLES, l.style) || l.style === "dress") return "未知的上衣款式";
      if (!oneOf(PATTERNS, l.pattern)) return "未知的花紋";
      return colors("color", "trim", "patternColor");
    case "pants":
      if (!oneOf(PANTS_LENGTHS, l.length)) return "未知的褲長";
      if (!oneOf(PATTERNS, l.pattern)) return "未知的花紋";
      return colors("color", "trim", "patternColor");
    case "skirt":
      if (!oneOf(SKIRT_SHAPES, l.shape)) return "未知的裙型";
      if (!oneOf(PATTERNS, l.pattern)) return "未知的花紋";
      return colors("color", "trim", "patternColor");
    case "shoes":
      return !oneOf(SHOE_TYPES, l.type) ? "未知的鞋型" : colors("color", "sole", "trim");
    case "jewelry":
      if (!oneOf(JEWELRY_STYLES, l.style)) return "未知的首飾款式";
      if (!oneOf(JEWELRY_KINDS[l.style as JewelryStyle], l.kind)) return "首飾種類與款式不符";
      return colors("color", "gem");
    case "furniture": {
      if (!oneOf(Object.keys(FURNITURE_KINDS), l.kind)) return "未知的家具";
      if (FURNITURE_KINDS[l.kind as FurnitureKind].slot !== l.slot) return "家具放錯位置";
      return colors("color", "accent");
    }
    case "wallpaper":
      return !oneOf(WALLPAPER_PATTERNS, l.pattern) ? "未知的壁紙花紋" : colors("base", "accent");
    case "floor":
      return !oneOf(FLOOR_PATTERNS, l.pattern) ? "未知的地板花紋" : colors("base", "accent");
    case "pet":
      return !oneOf(PET_KINDS, l.kind) ? "未知的寵物" : colors("color", "accent");
  }
}

// 讓「兩件商品的外觀是否相同」可以比較。
export function lookSignature(look: unknown): string {
  const l = look as Record<string, unknown>;
  return JSON.stringify(Object.keys(l).sort().map((k) => [k, l[k]]));
}

// ---------- 讀取 content/shop.json ----------
export interface RawItem {
  id: string;
  name: string;
  basePrice: number;
  price: number;
  look: unknown;
  coversChest?: boolean;
  coversHips?: boolean;
}
export interface RawShop {
  categories: { id: string; name: string; items: RawItem[] }[];
}

export function buildCatalog(raw: RawShop): Catalog {
  const categories: Category[] = [];
  const items: Item[] = [];
  const byId = new Map<string, Item>();
  for (const rc of raw.categories) {
    if (!(CATEGORY_IDS as readonly string[]).includes(rc.id)) throw new Error(`未知的商品類別：${rc.id}`);
    const id = rc.id as CategoryId;
    const list: Item[] = [];
    for (const ri of rc.items) {
      const err = validateLook(id, ri.look);
      if (err) throw new Error(`${ri.id}：${err}`);
      if (byId.has(ri.id)) throw new Error(`商品編號重複：${ri.id}`);
      const item = { ...ri, category: id } as Item;
      list.push(item);
      items.push(item);
      byId.set(item.id, item);
    }
    categories.push({ id, name: rc.name, items: list });
  }
  return { categories, items, byId };
}
