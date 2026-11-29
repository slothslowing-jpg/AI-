import "./style.css";
import zhuyinData from "../content/zhuyin.json";
import syllableData from "../content/syllables.json";
import { applyCoinDelta } from "./economy/coins.ts";
import { buildSyllable, validInitials, type FinalRule } from "./learning/syllables.ts";
import {
  gradeAnswer,
  makeSession,
  poolFor,
  type Level,
  type Question,
  type ZhuyinSymbol,
} from "./learning/quiz.ts";
import type { FocusPart } from "./room/princess.ts";
import { mountRoom, type RoomApi } from "./room/scene.ts";
import { createTraceBoard } from "./trace.ts";
import { createThumbs, type Thumbs } from "./room/thumbs.ts";
import { buildRoomControls, savedPrincessIndex } from "./room/ui.ts";
import shopData from "../content/shop.json";
import { buildCatalog, slotOf, type CategoryId, type Item, type RawShop } from "./shop/catalog.ts";
import { renderShop, type ShopViewState } from "./shop/view.ts";
import { buy, isWorn, parse, resolveLooks, serialize, takeOff, wear, type Wardrobe } from "./shop/wardrobe.ts";

const ALL = (zhuyinData as unknown as { symbols: ZhuyinSymbol[] }).symbols;
const FINAL_RULES = (syllableData as unknown as { finals: FinalRule[] }).finals;
const INITIALS = ALL.filter((s) => s.type === "聲母");
const SESSION_LENGTH = 10;
const NEXT_DELAY_MS = 1300;
const COIN_KEY = "zhuyin.coins";
const WARDROBE_KEY = "zhuyin.wardrobe";
const CATALOG = buildCatalog(shopData as unknown as RawShop);
const LEVELS: Level[] = ["初階", "中階", "高階"];

type View = "learn" | "trace" | "quiz" | "shop";
type LearnMode = "symbols" | "spell";

interface State {
  view: View;
  learnMode: LearnMode; // 認識注音、拼音：看符號表，或拼音
  picked: number; // 認識注音：目前點的符號（ALL 的索引）
  traceIndex: number; // 描注音：目前要描的符號（ALL 的索引）
  initial: string | null; // 認識拼音：目前選的聲母
  final: string; // 認識拼音：目前選的韻母
  level: Level;
  questions: Question[];
  index: number;
  correct: number;
  locked: boolean;
  coins: number;
  wardrobe: Wardrobe;
  shop: ShopViewState;
}

// ---------- 金幣儲存 ----------
function loadCoins(): number {
  try {
    const v = Number(localStorage.getItem(COIN_KEY));
    return Number.isInteger(v) && v >= 0 ? v : 0;
  } catch {
    return 0;
  }
}

function saveCoins(n: number): void {
  try {
    localStorage.setItem(COIN_KEY, String(n));
  } catch {
    // 無痕模式等情況無法儲存，忽略即可。
  }
}

// ---------- 衣櫃儲存 ----------
function loadWardrobe(): Wardrobe {
  try {
    return parse(localStorage.getItem(WARDROBE_KEY), CATALOG);
  } catch {
    return parse(null, CATALOG);
  }
}

function saveWardrobe(w: Wardrobe): void {
  try {
    localStorage.setItem(WARDROBE_KEY, serialize(w));
  } catch {
    // 無法儲存就算了
  }
}

// ---------- 讀音 ----------
// 目前用瀏覽器內建語音；之後會換成預錄音檔（見 docs/GDD.md 第 6 節）。
function speak(text: string): void {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-TW";
  u.rate = 0.7;
  window.speechSynthesis.speak(u);
}

// ---------- 狀態 ----------
const state: State = {
  view: "learn",
  learnMode: "symbols",
  picked: 0,
  traceIndex: 0,
  initial: "ㄅ",
  final: "ㄚ",
  level: "初階",
  questions: [],
  index: 0,
  correct: 0,
  locked: false,
  coins: loadCoins(),
  wardrobe: loadWardrobe(),
  shop: { category: "hair", selectedId: null, preview: false },
};

let roomApi: RoomApi | null = null;
let thumbs: Thumbs | null | undefined; // undefined = 還沒建立；null = 這個裝置拍不出縮圖

let nextTimer: number | undefined;

function startSession(): void {
  window.clearTimeout(nextTimer);
  state.questions = makeSession(poolFor(ALL, state.level), SESSION_LENGTH, "listen", Math.random, ALL);
  state.index = 0;
  state.correct = 0;
  state.locked = false;
  render();
  autoSpeak();
}

function autoSpeak(): void {
  const q = state.questions[state.index];
  if (q && state.view === "quiz") speak(q.target.symbol);
}

// ---------- 畫面 ----------
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const quizRoot = document.getElementById("quiz") as HTMLElement;
const coinsEl = document.getElementById("coins") as HTMLElement;
const deltaEl = document.getElementById("coin-delta") as HTMLElement;

function renderCoins(): void {
  coinsEl.textContent = String(state.coins);
}

function showDelta(delta: number): void {
  if (delta === 0) return;
  deltaEl.textContent = delta > 0 ? `+${delta}` : String(delta);
  deltaEl.className = `coin-delta ${delta > 0 ? "gain" : "loss"}`;
  // 重新觸發動畫
  void deltaEl.offsetWidth;
  deltaEl.classList.add("show");
}

function tabGroup<T>(
  items: { value: T; label: string }[],
  current: T,
  onPick: (v: T) => void,
): HTMLElement {
  const group = el("div", "tab-group");
  for (const item of items) {
    const b = el("button", "tab", item.label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(item.value === current));
    b.addEventListener("click", () => {
      if (item.value !== current) onPick(item.value);
    });
    group.append(b);
  }
  return group;
}

function render(): void {
  renderCoins();
  quizRoot.replaceChildren();

  const tabs = el("div", "tabs");
  tabs.append(
    tabGroup<View>(
      [
        { value: "learn", label: "認識注音、拼音" },
        { value: "trace", label: "描注音" },
        { value: "quiz", label: "測驗" },
        { value: "shop", label: "商店" },
      ],
      state.view,
      (v) => {
        state.view = v;
        window.clearTimeout(nextTimer);
        state.locked = false;
        state.shop.preview = false; // 離開商店時，試穿的東西會脫掉
        render();
        applyLooks();
      },
    ),
  );
  if (state.view === "learn") {
    tabs.append(
      tabGroup<LearnMode>(
        [
          { value: "symbols", label: "注音" },
          { value: "spell", label: "拼音" },
        ],
        state.learnMode,
        (m) => {
          state.learnMode = m;
          render();
        },
      ),
    );
  }
  if (state.view === "quiz") {
    tabs.append(
      tabGroup(
        LEVELS.map((l) => ({ value: l, label: l })),
        state.level,
        (l) => {
          state.level = l;
          startSession();
        },
      ),
    );
  }
  quizRoot.append(tabs);

  if (state.view === "learn") {
    if (state.learnMode === "spell") renderSpell();
    else renderSymbols();
    return;
  }
  if (state.view === "trace") {
    renderTrace();
    return;
  }
  if (state.view === "shop") {
    renderShopView();
    return;
  }

  if (state.index >= state.questions.length) {
    renderSummary();
    return;
  }
  renderQuestion(state.questions[state.index]);
}

function renderQuestion(q: Question): void {
  const progress = el("div", "progress");
  const bar = el("div", "progress-bar");
  const fill = el("div", "progress-fill");
  fill.style.width = `${(state.index / state.questions.length) * 100}%`;
  bar.append(fill);
  progress.append(el("span", "", `${state.index + 1} / ${state.questions.length}`), bar);

  const prompt = el("div", "prompt");
  const btn = el("button", "speak-btn", "再聽一次");
  btn.type = "button";
  btn.addEventListener("click", () => speak(q.target.symbol));
  prompt.append(el("div", "prompt-text", "聽聽看，是哪一個注音？"), btn);

  const choices = el("div", "choices");
  const feedback = el("div", "feedback");
  feedback.setAttribute("aria-live", "polite");

  for (const choice of q.choices) {
    const b = el("button", "choice", choice);
    b.type = "button";
    b.addEventListener("click", () => onAnswer(q, choice, choices, feedback));
    choices.append(b);
  }

  quizRoot.append(progress, prompt, choices, feedback);
}

function onAnswer(q: Question, chosen: string, choices: HTMLElement, feedback: HTMLElement): void {
  if (state.locked) return;
  state.locked = true;

  const result = gradeAnswer(q, chosen);
  state.coins = applyCoinDelta(state.coins, result.coinDelta);
  saveCoins(state.coins);
  if (result.correct) state.correct += 1;
  renderCoins();
  showDelta(result.coinDelta);

  for (const node of Array.from(choices.children) as HTMLButtonElement[]) {
    node.disabled = true;
    if (node.textContent === q.answer) node.classList.add("correct");
    else if (node.textContent === chosen) node.classList.add("wrong");
  }

  if (result.correct) {
    feedback.className = "feedback good";
    feedback.textContent = result.coinDelta > 0 ? `答對了！金幣 +${result.coinDelta}` : "答對了！";
  } else {
    feedback.className = "feedback bad";
    feedback.textContent =
      result.coinDelta < 0
        ? `再試試看！金幣 ${result.coinDelta}`
        : `答案是 ${q.answer}，再試試看！`;
  }

  state.index += 1;
  nextTimer = window.setTimeout(() => {
    state.locked = false;
    render();
    autoSpeak();
  }, NEXT_DELAY_MS);
}

// ---------- 商店 ----------
function previewItem(): Item | null {
  if (state.view !== "shop" || !state.shop.preview || !state.shop.selectedId) return null;
  return CATALOG.byId.get(state.shop.selectedId) ?? null;
}

// 把目前穿的（加上試穿中的）送到 3D 房間
function applyLooks(): void {
  const item = previewItem();
  roomApi?.setLooks(resolveLooks(state.wardrobe, CATALOG, item));
  roomApi?.setFocus(item ? focusFor(item) : null);
}

// 試穿時鏡頭對準的部位：髮型、眼鏡、頭飾耳環拉到頭，上衣項鍊到上半身，褲裙戒指到下半身，鞋子到腳。
function focusFor(item: Item): FocusPart | "room" {
  switch (item.category) {
    case "hair":
    case "glasses":
      return "head";
    case "top":
      return "upper";
    case "pants":
    case "skirt":
      return "lower";
    case "shoes":
      return "feet";
    case "jewelry": {
      const style = (item.look as { style?: string }).style;
      return style === "necklace" ? "upper" : style === "ring" ? "lower" : "head";
    }
    default:
      return "room"; // 家具、壁紙、地板、寵物：要看整個房間
  }
}

function getThumbs(): Thumbs | null {
  if (thumbs === undefined) thumbs = roomApi ? createThumbs(CATALOG) : null;
  return thumbs;
}

function renderShopView(): void {
  renderShop(quizRoot, {
    catalog: CATALOG,
    state: state.shop,
    coins: state.coins,
    wardrobe: state.wardrobe,
    thumb: (item) => getThumbs()?.get(item, roomApi?.princessIndex() ?? 0) ?? null,
    onSelect(item) {
      state.shop.selectedId = item.id;
      state.shop.preview = true;
      render();
      applyLooks();
    },
    onCategory(category: CategoryId) {
      state.shop = { category, selectedId: null, preview: false };
      render();
      applyLooks();
    },
    onBuy(item) {
      const r = buy(state.wardrobe, item, state.coins);
      if (!r.ok) return;
      state.wardrobe = r.wardrobe;
      state.coins = r.coins;
      saveCoins(state.coins);
      saveWardrobe(state.wardrobe);
      state.shop.preview = false;
      render();
      showDelta(-item.price);
      applyLooks();
    },
    onToggle(item) {
      state.wardrobe = isWorn(state.wardrobe, item) ? takeOff(state.wardrobe, slotOf(item)) : wear(state.wardrobe, item);
      saveWardrobe(state.wardrobe);
      state.shop.preview = false;
      render();
      applyLooks();
    },
  });
}

// ---------- 認識注音：點符號，看它、聽它 ----------
function renderSymbols(): void {
  const cur = ALL[state.picked];

  const big = el("div", "slot slot-result");
  big.append(el("div", "slot-zhuyin", cur.symbol), el("div", "slot-kind", cur.type));
  const hear = el("button", "speak-btn", "聽聽看");
  hear.type = "button";
  hear.addEventListener("click", () => speak(cur.symbol));
  const row = el("div", "syllable-row");
  row.append(big, hear);

  const group = (type: ZhuyinSymbol["type"], className: string): HTMLElement => {
    const wrap = el("div", `chips ${className}`);
    ALL.forEach((s, i) => {
      if (s.type !== type) return;
      const b = el("button", `chip compact ${type === "韻母" ? "rime" : ""}`.trim(), s.symbol);
      b.type = "button";
      if (i === state.picked) b.classList.add("selected");
      b.addEventListener("click", () => {
        state.picked = i;
        render();
        speak(s.symbol);
      });
      wrap.append(b);
    });
    return wrap;
  };

  quizRoot.append(row, group("聲母", "initials"), group("韻母", "rimes"));
}

// ---------- 描注音：照著淡淡的符號描 ----------
function renderTrace(): void {
  const cur = ALL[state.traceIndex];
  const HINT = "照著粉紅虛線描描看";
  const feedback = el("div", "feedback", HINT);
  feedback.setAttribute("aria-live", "polite");

  const board = createTraceBoard(cur.symbol, (score) => {
    if (score?.passed) {
      feedback.className = "feedback good";
      feedback.textContent = "描得真棒！";
    } else {
      feedback.className = "feedback";
      feedback.textContent = score ? "再描一點點，照著虛線走" : HINT;
    }
  });
  const stage = el("div", "trace-stage");
  stage.append(board.element);

  const move = (step: number): void => {
    state.traceIndex = (state.traceIndex + step + ALL.length) % ALL.length;
    render();
  };
  const button = (text: string, className: string, onClick: () => void, label?: string): HTMLButtonElement => {
    const b = el("button", className, text);
    b.type = "button";
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", onClick);
    return b;
  };
  const controls = el("div", "trace-controls");
  controls.append(
    button("‹", "ghost-btn", () => move(-1), "上一個"),
    el("div", "trace-cur", cur.symbol),
    button("›", "ghost-btn", () => move(1), "下一個"),
    button("聽聽看", "speak-btn", () => speak(cur.symbol)),
    button("清除", "ghost-btn wide", () => board.clear()),
  );

  quizRoot.append(stage, feedback, controls);
}

// ---------- 認識拼音：聲母＋韻母拼讀 ----------
function renderSpell(): void {
  const valid = new Set(validInitials(FINAL_RULES, state.final));
  const syllable = state.initial
    ? buildSyllable(ALL, FINAL_RULES, state.initial, state.final)
    : null;

  const slot = (text: string, extra = ""): HTMLElement => el("div", `slot ${extra}`.trim(), text);
  const row = el("div", "syllable-row");
  const result = el("div", "slot slot-result");
  if (syllable) {
    result.append(el("div", "slot-zhuyin", syllable.zhuyin));
  } else {
    result.append(el("div", "slot-zhuyin", "？"));
  }
  row.append(
    slot(state.initial ?? "？", state.initial ? "" : "empty"),
    el("div", "op", "+"),
    slot(state.final),
    el("div", "op", "="),
    result,
  );
  if (syllable) {
    const hear = el("button", "speak-btn", "聽聽看");
    hear.type = "button";
    hear.addEventListener("click", () => speak(syllable.zhuyin));
    row.append(hear);
  }

  const hint = el(
    "div",
    "feedback",
    syllable ? "拼出來了！" : "先選一個聲母，再選韻母。變灰的不能和這個韻母拼在一起。",
  );

  const initials = el("div", "chips initials");
  for (const s of INITIALS) {
    const b = el("button", "chip", s.symbol);
    b.type = "button";
    b.disabled = !valid.has(s.symbol);
    if (s.symbol === state.initial) b.classList.add("selected");
    b.addEventListener("click", () => {
      state.initial = s.symbol;
      render();
      const built = buildSyllable(ALL, FINAL_RULES, s.symbol, state.final);
      speak(built ? built.zhuyin : s.symbol);
    });
    initials.append(b);
  }

  const finals = el("div", "chips finals");
  for (const rule of FINAL_RULES) {
    const b = el("button", "chip big", rule.final);
    b.type = "button";
    if (rule.final === state.final) b.classList.add("selected");
    b.addEventListener("click", () => {
      state.final = rule.final;
      if (state.initial && !validInitials(FINAL_RULES, rule.final).includes(state.initial)) {
        state.initial = null;
      }
      render();
      const built = state.initial
        ? buildSyllable(ALL, FINAL_RULES, state.initial, rule.final)
        : null;
      speak(built ? built.zhuyin : rule.final);
    });
    finals.append(b);
  }

  quizRoot.append(row, hint, initials, finals);
}

function renderSummary(): void {
  const box = el("div", "summary");
  box.append(
    el("div", "summary-score", `答對 ${state.correct} / ${state.questions.length}`),
    el("div", "summary-note", `目前共有 ${state.coins} 枚金幣`),
  );
  const again = el("button", "speak-btn", "再玩一次");
  again.type = "button";
  again.addEventListener("click", startSession);
  box.append(again);
  quizRoot.append(box);
}

startSession();

// ---------- 上半屏：3D 公主房間 ----------
const stage = document.querySelector(".stage") as HTMLElement;
const stage3d = document.getElementById("stage3d") as HTMLElement;
roomApi = mountRoom(stage3d, savedPrincessIndex(), resolveLooks(state.wardrobe, CATALOG));
if (roomApi) {
  stage.classList.add("has-3d"); // 隱藏占位畫面
  buildRoomControls(stage, roomApi, () => {
    if (state.view === "shop") render(); // 換公主後，商店縮圖要換成她穿的樣子
  });
  // 測試用：網址加上 ?debug 才會把房間狀態開放給 window
  if (new URLSearchParams(location.search).has("debug")) {
    const w = window as unknown as { __room: unknown; __game: unknown };
    w.__room = roomApi;
    w.__game = { wardrobe: () => state.wardrobe, coins: () => state.coins, catalog: CATALOG };
  }
}
