// 「寵物」分頁的畫面：領養、照顧（餵食／玩耍／洗澡／睡覺）、數值條、等級與成長。
// 版面固定在一個畫面內，不上下捲動。
import { RULES } from "../economy/rules.ts";
import type { Item } from "../shop/catalog.ts";
import {
  expInLevel,
  levelOf,
  levelsToNextStage,
  STAGE_NAMES,
  stageOf,
  topNeed,
  type Action,
  type PetState,
  type StatKey,
} from "./care.ts";

const R = RULES.pet;

export interface PetViewDeps {
  pets: Item[]; // 已經擁有的寵物
  active: Item | null; // 目前陪在房間裡的那一隻
  starters: Item[]; // 可以免費領養的新手寵物
  stateOf(id: string): PetState;
  thumb(item: Item): string | null;
  message: string; // 寵物說的話／上一個動作的結果
  onAdopt(item: Item): void;
  onPick(item: Item): void;
  onAct(action: Action): void;
}

const STATS: { key: StatKey; icon: string; name: string }[] = [
  { key: "food", icon: "🍖", name: "飽足" },
  { key: "mood", icon: "💗", name: "心情" },
  { key: "clean", icon: "🫧", name: "清潔" },
  { key: "energy", icon: "⚡", name: "體力" },
];

const ACTIONS: { action: Action; icon: string; name: string; cost?: number }[] = [
  { action: "feed", icon: "🍖", name: "餵食", cost: R.feedCost },
  { action: "play", icon: "🎾", name: "玩耍" },
  { action: "bath", icon: "🛁", name: "洗澡" },
  { action: "sleep", icon: "😴", name: "睡覺" },
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const KIND_EMOJI: Record<string, string> = {
  cat: "🐱",
  dog: "🐶",
  rabbit: "🐰",
  hamster: "🐹",
  bear: "🐻",
  duck: "🦆",
  chick: "🐤",
  penguin: "🐧",
  pig: "🐷",
  fox: "🦊",
};
export const petEmoji = (item: Item): string => KIND_EMOJI[(item.look as { kind?: string }).kind ?? ""] ?? "🐾";

function chipRow(deps: PetViewDeps): HTMLElement {
  const row = el("div", "pet-switch");
  for (const item of deps.pets) {
    const b = el("button", "pet-chip", `${petEmoji(item)} ${item.name}`);
    b.type = "button";
    b.setAttribute("aria-pressed", String(deps.active?.id === item.id));
    b.addEventListener("click", () => {
      if (deps.active?.id !== item.id) deps.onPick(item);
    });
    row.append(b);
  }
  return row;
}

function adoptView(root: HTMLElement, deps: PetViewDeps): void {
  root.classList.add("adopting");
  root.append(el("div", "pet-title", "領養一隻寵物，免費喔！"));
  const row = el("div", "adopt-row");
  for (const item of deps.starters) {
    const card = el("button", "adopt-card");
    card.type = "button";
    card.setAttribute("aria-label", `領養${item.name}`);
    const url = deps.thumb(item);
    if (url) {
      const img = el("img", "adopt-thumb");
      img.alt = "";
      img.src = url;
      card.append(img);
    } else {
      card.append(el("div", "adopt-emoji", petEmoji(item)));
    }
    card.append(el("div", "adopt-name", item.name), el("div", "adopt-go", "帶回家"));
    card.addEventListener("click", () => deps.onAdopt(item));
    row.append(card);
  }
  root.append(row, el("div", "pet-hint", "答對題目、描注音，寵物就會長大"));
}

function careView(root: HTMLElement, deps: PetViewDeps, item: Item): void {
  const p = deps.stateOf(item.id);
  const level = levelOf(p.exp);
  const stage = stageOf(level);
  const toStage = levelsToNextStage(level);

  const head = el("div", "pet-head");
  head.append(
    el("div", "pet-name", `${petEmoji(item)} ${item.name}`),
    el("div", "pet-level", `Lv.${level} ${STAGE_NAMES[stage]}`),
  );
  const growth = el(
    "div",
    "pet-growth",
    toStage === null
      ? "已經長大了"
      : `再 ${toStage} 級長大成「${STAGE_NAMES[stage === "baby" ? "teen" : "adult"]}」`,
  );

  const expRow = el("div", "pet-exp");
  const bar = el("div", "bar exp");
  const fill = el("i");
  fill.style.width = `${(expInLevel(p.exp) / R.expPerLevel) * 100}%`;
  bar.append(fill);
  expRow.append(el("span", "pet-exp-label", "經驗"), bar, el("b", "", `${expInLevel(p.exp)}/${R.expPerLevel}`), growth);

  const stats = el("div", "pet-stats");
  for (const s of STATS) {
    const v = p.stats[s.key];
    const row = el("div", "stat");
    const b = el("div", `bar ${v < R.sadBelow ? "low" : v < 50 ? "mid" : "ok"}`);
    const f = el("i");
    f.style.width = `${v}%`;
    b.append(f);
    row.append(el("span", "stat-icon", s.icon), el("span", "stat-name", s.name), b, el("b", "stat-val", String(v)));
    stats.append(row);
  }

  const need = topNeed(p.stats);
  const say = el("div", `pet-say${deps.message ? "" : need ? " need" : ""}`);
  say.setAttribute("aria-live", "polite");
  say.textContent = `💬 ${deps.message || (need ? need.text : "今天心情很好！")}`;

  const acts = el("div", "pet-actions");
  for (const a of ACTIONS) {
    const b = el("button", `pet-act${need?.action === a.action ? " suggest" : ""}`);
    b.type = "button";
    b.append(el("span", "pet-act-icon", a.icon), el("span", "pet-act-name", a.name));
    if (a.cost) b.append(el("small", "pet-act-cost", `${a.cost} 金幣`));
    b.addEventListener("click", () => deps.onAct(a.action));
    acts.append(b);
  }

  root.append(head, expRow, stats, say, acts);
  if (deps.pets.length > 1) root.append(chipRow(deps));
}

export function renderPetView(quizRoot: HTMLElement, deps: PetViewDeps): void {
  const root = el("div", "pet-view");
  if (deps.pets.length === 0) adoptView(root, deps);
  else if (!deps.active) {
    root.append(el("div", "pet-title", "選一隻寵物出來玩"), chipRow(deps));
  } else careView(root, deps, deps.active);
  quizRoot.append(root);
}
