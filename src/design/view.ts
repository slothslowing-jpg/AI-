// 「打扮」分頁（下半屏）：一排分類（臉型、髮型、髮色、膚色、眼睛、洋裝、裙子），下面是大格子，
// 點一格，上面房間裡的「我的公主」就馬上換。版面固定在一個畫面內，不上下捲動。
// 臉型、髮型、裙子用縮圖（現拍的 3D 小圖），顏色用大色塊；小朋友看圖就會選，不用認字。
import { DESIGN_SLOTS, currentOf, optionsFor, type DesignSlot, type PrincessDesign } from "./design.ts";

export interface DesignerDeps {
  design: PrincessDesign;
  slot: DesignSlot;
  // 縮圖的 data URL。render 為 false 時只看快取（沒有就回傳 null）；為 true 時現拍。3D 不能用時回傳 null。
  thumb(slot: DesignSlot, optionId: string, render: boolean): string | null;
  // 目前這一類被商店買的東西蓋住了（例如戴著商店的髮型）：回傳要顯示的提示，沒有就回傳 null
  covered(slot: DesignSlot): string | null;
  onSlot(slot: DesignSlot): void;
  onPick(slot: DesignSlot, optionId: string): void;
  onRandom(): void;
  onUncover(slot: DesignSlot): void;
}

// 這幾類用縮圖，其餘是色塊
const THUMB_SLOTS = new Set<DesignSlot>(["face", "hair", "skirt"]);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// n 個格子放進 w × h 的區域：試每一種欄數，挑「每格能放的正方形縮圖」最大的那一種
const NAME_H = 20; // 格子下方的名字佔的高度
const GAP = 6;
export function gridShape(n: number, w: number, h: number): { cols: number; rows: number } {
  let best = { cols: Math.min(n, 5), rows: Math.ceil(n / Math.min(n, 5)) };
  let bestSize = -1;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cellW = (w - GAP * (cols - 1)) / cols;
    const cellH = (h - GAP * (rows - 1)) / rows;
    const size = Math.min(cellW, cellH - NAME_H);
    if (size > bestSize + 0.5) {
      bestSize = size;
      best = { cols, rows };
    }
  }
  return best;
}

const css = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

export function renderDesigner(host: HTMLElement, deps: DesignerDeps): void {
  const { design, slot } = deps;
  const opts = optionsFor(slot);
  const current = currentOf(design, slot);
  const currentName = opts.find((o) => o.id === current)?.name ?? "";
  const meta = DESIGN_SLOTS.find((s) => s.id === slot) ?? DESIGN_SLOTS[0];

  const root = el("section", "shop design");
  root.setAttribute("aria-label", "打扮公主");

  // ---- 分類 ----
  const cats = el("div", "shop-cats design-cats");
  cats.setAttribute("role", "tablist");
  for (const s of DESIGN_SLOTS) {
    const b = el("button", "shop-cat", s.label);
    b.type = "button";
    b.title = s.title;
    b.dataset.slot = s.id;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(s.id === slot));
    b.addEventListener("click", () => {
      if (s.id !== slot) deps.onSlot(s.id);
    });
    cats.append(b);
  }

  // ---- 目前選的、隨機、商店衣物蓋住時的提示 ----
  const detail = el("div", "shop-detail design-detail");
  const info = el("div", "shop-info");
  info.append(el("div", "shop-name", `${meta.label}：${currentName}`));
  const hint = deps.covered(slot);
  if (hint) info.append(el("div", "shop-status", hint));
  detail.append(info);
  if (hint) {
    const off = el("button", "shop-act buy", "脫下");
    off.type = "button";
    off.addEventListener("click", () => deps.onUncover(slot));
    detail.append(off);
  }
  const dice = el("button", "shop-act", "🎲 隨機");
  dice.type = "button";
  dice.setAttribute("aria-label", "隨機搭配一位公主");
  dice.addEventListener("click", () => deps.onRandom());
  detail.append(dice);

  // ---- 大格子 ----
  const wrap = el("div", "shop-grid-wrap");
  const grid = el("div", "shop-grid design-grid");
  // 欄數先暫定；放進畫面後，依格子區的寬高再算（見 fitGrid）
  const initial = gridShape(opts.length, 1.6, 1);
  grid.style.gridTemplateColumns = `repeat(${initial.cols}, minmax(0, 1fr))`;
  grid.style.gridTemplateRows = `repeat(${initial.rows}, minmax(0, 1fr))`;
  const pending: { img: HTMLImageElement; id: string }[] = [];
  for (const o of opts) {
    const b = el("button", "shop-item design-item");
    b.type = "button";
    b.dataset.id = o.id;
    b.setAttribute("aria-label", `${meta.label}：${o.name}`);
    b.setAttribute("aria-pressed", String(o.id === current));
    const frame = el("div", "shop-thumb-frame");
    if (THUMB_SLOTS.has(slot)) {
      const img = el("img", "shop-thumb");
      img.alt = "";
      img.draggable = false;
      const cached = deps.thumb(slot, o.id, false);
      if (cached) img.src = cached;
      else pending.push({ img, id: o.id });
      frame.append(img);
    } else {
      const dot = el("span", "design-swatch");
      dot.style.background = css(o.color ?? 0xcccccc);
      frame.append(dot);
    }
    b.append(frame, el("div", "shop-foot design-name", o.name));
    b.addEventListener("click", () => deps.onPick(slot, o.id));
    grid.append(b);
  }
  wrap.append(grid);

  root.append(cats, detail, wrap);
  host.append(root);

  // 格子區的形狀隨螢幕變（平板橫放是又高又窄、手機橫放是又寬又扁）：依寬高挑一個欄數，讓每格的縮圖最大
  const fitGrid = (): void => {
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w <= 0 || h <= 0) return;
    const shape = gridShape(opts.length, w, h);
    grid.style.gridTemplateColumns = `repeat(${shape.cols}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${shape.rows}, minmax(0, 1fr))`;
  };
  fitGrid();
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      if (!grid.isConnected) ro.disconnect();
      else fitGrid();
    });
    ro.observe(wrap);
  }

  // 縮圖一張一張慢慢拍，才不會卡住畫面
  if (pending.length > 0) {
    let i = 0;
    const step = (): void => {
      const t0 = performance.now();
      while (i < pending.length && performance.now() - t0 < 14) {
        const { img, id } = pending[i++];
        if (!img.isConnected) return; // 畫面已經換掉了
        const url = deps.thumb(slot, id, true);
        if (url) img.src = url;
      }
      if (i < pending.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
