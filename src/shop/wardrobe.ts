// 衣櫃與房間佈置的狀態與規則（純邏輯）：買東西、穿上／脫下、存檔與讀檔、算出 3D 場景要穿什麼。
import { applyCoinDelta } from "../economy/coins.ts";
import {
  slotOf,
  type Catalog,
  type FloorLook,
  type FurnitureLook,
  type FurnitureSlot,
  type GlassesLook,
  type HairLook,
  type Item,
  type JewelryLook,
  type PantsLook,
  type PetLook,
  type ShoesLook,
  type SkirtLook,
  type SlotKey,
  type TopLook,
  type WallpaperLook,
} from "./catalog.ts";

export interface Wardrobe {
  owned: string[]; // 已購買的商品編號
  worn: Partial<Record<SlotKey, string>>; // 每個位置目前穿著／擺放的商品編號
}

export function emptyWardrobe(): Wardrobe {
  return { owned: [], worn: {} };
}

export type BuyResult =
  | { ok: true; wardrobe: Wardrobe; coins: number }
  | { ok: false; reason: "owned" | "insufficient"; missing: number };

export const isOwned = (w: Wardrobe, item: Item): boolean => w.owned.includes(item.id);
export const isWorn = (w: Wardrobe, item: Item): boolean => w.worn[slotOf(item)] === item.id;

// 買下商品：金幣不夠就不買，金幣絕不會變成負數。買完會直接穿上（或擺進房間）。
export function buy(w: Wardrobe, item: Item, coins: number): BuyResult {
  if (isOwned(w, item)) return { ok: false, reason: "owned", missing: 0 };
  if (coins < item.price) return { ok: false, reason: "insufficient", missing: item.price - coins };
  const left = applyCoinDelta(coins, -item.price);
  const bought: Wardrobe = { owned: [...w.owned, item.id], worn: w.worn };
  return { ok: true, wardrobe: wear(bought, item), coins: left };
}

// 穿上：必須已經擁有。同一個位置原本的那件會自動換下來（褲子與裙子共用下身）。
export function wear(w: Wardrobe, item: Item): Wardrobe {
  if (!isOwned(w, item)) return w;
  return { owned: w.owned, worn: { ...w.worn, [slotOf(item)]: item.id } };
}

export function takeOff(w: Wardrobe, slot: SlotKey): Wardrobe {
  if (w.worn[slot] === undefined) return w;
  const worn = { ...w.worn };
  delete worn[slot];
  return { owned: w.owned, worn };
}

export function ownedCount(w: Wardrobe, catalog: Catalog, category: Item["category"]): number {
  const cat = catalog.categories.find((c) => c.id === category);
  return cat ? cat.items.filter((i) => w.owned.includes(i.id)).length : 0;
}

// ---------- 存檔 ----------
const VERSION = 1;

export function serialize(w: Wardrobe): string {
  return JSON.stringify({ v: VERSION, owned: w.owned, worn: w.worn });
}

// 讀檔時把不認得的商品、沒買過卻穿著的東西、位置不對的東西都濾掉，壞掉的存檔不會讓遊戲當掉。
export function parse(raw: string | null, catalog: Catalog): Wardrobe {
  if (!raw) return emptyWardrobe();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return emptyWardrobe();
  }
  if (typeof data !== "object" || data === null) return emptyWardrobe();
  const d = data as { owned?: unknown; worn?: unknown };
  const owned: string[] = [];
  if (Array.isArray(d.owned)) {
    for (const id of d.owned) {
      if (typeof id === "string" && catalog.byId.has(id) && !owned.includes(id)) owned.push(id);
    }
  }
  const worn: Wardrobe["worn"] = {};
  if (typeof d.worn === "object" && d.worn !== null) {
    for (const [slot, id] of Object.entries(d.worn as Record<string, unknown>)) {
      const item = typeof id === "string" ? catalog.byId.get(id) : undefined;
      if (item && owned.includes(item.id) && slotOf(item) === slot) worn[slot as SlotKey] = item.id;
    }
  }
  return { owned, worn };
}

// ---------- 3D 場景要穿什麼、擺什麼 ----------
export type BottomLook = { kind: "pants"; look: PantsLook } | { kind: "skirt"; look: SkirtLook };

export interface SceneLooks {
  hair?: HairLook;
  glasses?: GlassesLook;
  top?: TopLook;
  bottom?: BottomLook;
  shoes?: ShoesLook;
  headwear?: JewelryLook;
  earring?: JewelryLook;
  ring?: JewelryLook;
  necklace?: JewelryLook;
  wallpaper?: WallpaperLook;
  floor?: FloorLook;
  pet?: PetLook;
  furniture: Partial<Record<FurnitureSlot, FurnitureLook>>;
}

function put(looks: SceneLooks, item: Item): void {
  switch (item.category) {
    case "hair":
      looks.hair = item.look;
      break;
    case "glasses":
      looks.glasses = item.look;
      break;
    case "top":
      looks.top = item.look;
      break;
    case "pants":
      looks.bottom = { kind: "pants", look: item.look };
      break;
    case "skirt":
      looks.bottom = { kind: "skirt", look: item.look };
      break;
    case "shoes":
      looks.shoes = item.look;
      break;
    case "jewelry":
      looks[item.look.style] = item.look;
      break;
    case "furniture":
      looks.furniture[item.look.slot] = item.look;
      break;
    case "wallpaper":
      looks.wallpaper = item.look;
      break;
    case "floor":
      looks.floor = item.look;
      break;
    case "pet":
      looks.pet = item.look;
      break;
  }
}

// 目前穿著的樣子；preview 是試穿中（還沒買）的商品，會暫時取代同一個位置的那件。
export function resolveLooks(w: Wardrobe, catalog: Catalog, preview?: Item | null): SceneLooks {
  const looks: SceneLooks = { furniture: {} };
  const wornSlots = Object.entries(w.worn) as [SlotKey, string][];
  for (const [slot, id] of wornSlots) {
    const item = catalog.byId.get(id);
    if (item && slotOf(item) === slot) put(looks, item);
  }
  if (preview) {
    // 先清掉同一個位置，再放上試穿的商品
    clearSlot(looks, slotOf(preview));
    put(looks, preview);
  }
  return looks;
}

function clearSlot(looks: SceneLooks, slot: SlotKey): void {
  if (slot.startsWith("furniture:")) {
    delete looks.furniture[slot.slice("furniture:".length) as FurnitureSlot];
  } else {
    delete (looks as unknown as Record<string, unknown>)[slot];
  }
}
