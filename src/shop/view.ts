// 商店畫面（下半屏）：分類、20 格商品、品名／價格／購買或穿脫按鈕。
// 版面固定在一個畫面內，不上下捲動。商品縮圖由 thumb() 現拍並快取。
import type { Catalog, CategoryId, Item } from "./catalog.ts";
import { slotOf } from "./catalog.ts";
import { isOwned, isWorn, type Wardrobe } from "./wardrobe.ts";

export const SHORT_NAMES: Record<CategoryId, string> = {
  hair: "髮型",
  glasses: "眼鏡",
  top: "上衣",
  pants: "褲子",
  skirt: "裙子",
  shoes: "鞋子",
  jewelry: "首飾",
  furniture: "家具",
  wallpaper: "壁紙",
  floor: "地板",
  pet: "寵物",
};

const STYLE_LABEL: Record<string, string> = { headwear: "頭飾", earring: "耳環", ring: "戒指", necklace: "項鍊" };

// 房間用品（放進房間）與身上穿的（穿上）用不同的字
const ROOM_CATEGORIES: CategoryId[] = ["furniture", "wallpaper", "floor", "pet"];
export const isRoomItem = (item: Item): boolean => ROOM_CATEGORIES.includes(item.category);

export interface ShopViewState {
  category: CategoryId;
  selectedId: string | null;
  preview: boolean; // 目前是不是在試穿選中的商品
}

export interface ShopDeps {
  catalog: Catalog;
  state: ShopViewState;
  coins: number;
  wardrobe: Wardrobe;
  thumb(item: Item): string | null; // 縮圖的 data URL；3D 不能用時回傳 null
  onSelect(item: Item): void;
  onCategory(category: CategoryId): void;
  onBuy(item: Item): void;
  onToggle(item: Item): void; // 穿上／脫下，放進房間／收起來
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function renderShop(host: HTMLElement, deps: ShopDeps): void {
  const { catalog, state, wardrobe } = deps;
  const category = catalog.categories.find((c) => c.id === state.category) ?? catalog.categories[0];
  const selected = state.selectedId ? catalog.byId.get(state.selectedId) ?? null : null;

  const shop = el("section", "shop");
  shop.setAttribute("aria-label", "商店");

  // ---- 分類 ----
  const cats = el("div", "shop-cats");
  cats.setAttribute("role", "tablist");
  for (const c of catalog.categories) {
    const b = el("button", "shop-cat", SHORT_NAMES[c.id]);
    b.type = "button";
    b.title = c.name;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(c.id === category.id));
    if (c.items.some((i) => isWorn(wardrobe, i))) b.classList.add("has-worn");
    b.addEventListener("click", () => {
      if (c.id !== category.id) deps.onCategory(c.id);
    });
    cats.append(b);
  }

  // ---- 選中的商品：品名、價格、按鈕 ----
  const detail = el("div", "shop-detail");
  if (selected) {
    const owned = isOwned(wardrobe, selected);
    const worn = isWorn(wardrobe, selected);
    const room = isRoomItem(selected);
    const info = el("div", "shop-info");
    const style = selected.category === "jewelry" ? `${STYLE_LABEL[selected.look.style]}・` : "";
    info.append(el("div", "shop-name", selected.name), el("div", "shop-status", `${style}${owned ? (worn ? (room ? "已放在房間" : "穿著中") : "已擁有") : state.preview ? "試穿中" : "還沒買"}`));
    const price = el("div", "shop-price");
    price.append(el("span", "coin-icon small"), el("span", "", String(selected.price)));
    price.setAttribute("aria-label", `${selected.price} 枚金幣`);

    const act = el("button", "shop-act");
    act.type = "button";
    if (!owned) {
      const missing = selected.price - deps.coins;
      if (missing > 0) {
        act.textContent = `還差 ${missing} 枚`;
        act.disabled = true;
      } else {
        act.textContent = "購買";
        act.classList.add("buy");
        act.addEventListener("click", () => deps.onBuy(selected));
      }
    } else {
      act.textContent = worn ? (room ? "收起來" : "脫下") : room ? "放進房間" : "穿上";
      act.addEventListener("click", () => deps.onToggle(selected));
    }
    detail.append(info, price, act);
  } else {
    detail.classList.add("empty");
    detail.append(el("div", "shop-hint", "點一件商品，就能在上面的房間裡試穿！"));
  }

  // ---- 20 格商品 ----
  const wrap = el("div", "shop-grid-wrap");
  const grid = el("div", "shop-grid");
  const pending: { img: HTMLImageElement; item: Item }[] = [];
  for (const item of category.items) {
    const owned = isOwned(wardrobe, item);
    const worn = isWorn(wardrobe, item);
    const b = el("button", "shop-item");
    b.type = "button";
    b.dataset.id = item.id;
    b.setAttribute("aria-label", `${item.name}，${item.price} 枚金幣${owned ? "，已擁有" : ""}`);
    b.setAttribute("aria-pressed", String(item.id === state.selectedId));
    if (owned) b.classList.add("owned");
    if (worn) b.classList.add("worn");
    if (!owned && item.price > deps.coins) b.classList.add("pricey");

    const img = el("img", "shop-thumb");
    img.alt = "";
    img.draggable = false;
    const cached = deps.thumb(item);
    if (cached) img.src = cached;
    else pending.push({ img, item });
    const frame = el("div", "shop-thumb-frame");
    frame.append(img);
    b.append(frame);

    const foot = el("div", "shop-foot");
    if (owned) foot.append(el("span", "badge", worn ? (isRoomItem(item) ? "放" : "穿") : "有"));
    else {
      foot.append(el("span", "coin-icon tiny"), el("span", "shop-cost", String(item.price)));
    }
    b.append(foot);
    if (item.category === "jewelry") b.append(el("span", "style-tag", STYLE_LABEL[slotOf(item)]));
    b.addEventListener("click", () => deps.onSelect(item));
    grid.append(b);
  }
  wrap.append(grid);

  shop.append(cats, detail, wrap);
  host.append(shop);

  // 縮圖一張一張慢慢拍，才不會卡住畫面
  if (pending.length > 0) {
    let i = 0;
    const step = (): void => {
      const t0 = performance.now();
      while (i < pending.length && performance.now() - t0 < 14) {
        const { img, item } = pending[i++];
        if (!img.isConnected) return; // 畫面已經換掉了
        const url = deps.thumb(item);
        if (url) img.src = url;
      }
      if (i < pending.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
