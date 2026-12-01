// 第一隻寵物免費領養：從三隻新手寵物裡挑一隻（之後想要更多，到商店用金幣買）。
import { slotOf, type Catalog, type Item } from "../shop/catalog.ts";
import { wear, type Wardrobe } from "../shop/wardrobe.ts";

export const STARTER_PET_IDS: readonly string[] = ["pet-04", "pet-05", "pet-06"]; // 兔兔、小貓、小狗

export function ownedPets(w: Wardrobe, catalog: Catalog): Item[] {
  const out: Item[] = [];
  for (const id of w.owned) {
    const item = catalog.byId.get(id);
    if (item && item.category === "pet") out.push(item);
  }
  return out;
}

export const hasPet = (w: Wardrobe, catalog: Catalog): boolean => ownedPets(w, catalog).length > 0;

export function starterPets(catalog: Catalog): Item[] {
  return STARTER_PET_IDS.map((id) => catalog.byId.get(id)).filter((i): i is Item => i !== undefined);
}

// 領養：一隻寵物都沒有的時候，才能免費領新手寵物；領了就直接帶回家（擺進房間）。
export function adoptStarter(w: Wardrobe, catalog: Catalog, id: string): Wardrobe | null {
  if (!STARTER_PET_IDS.includes(id) || hasPet(w, catalog)) return null;
  const item = catalog.byId.get(id);
  if (!item || item.category !== "pet" || slotOf(item) !== "pet") return null;
  return wear({ owned: [...w.owned, id], worn: w.worn }, item);
}
