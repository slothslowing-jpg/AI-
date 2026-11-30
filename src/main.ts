import "./style.css";
import zhuyinData from "../content/zhuyin.json";
import syllableData from "../content/syllables.json";
import { applyCoinDelta } from "./economy/coins.ts";
import { buildSyllable, validInitials, type FinalRule } from "./learning/syllables.ts";
import {
  gradeAnswer,
  gradeOther,
  makeSession,
  pickSymbols,
  poolFor,
  type Level,
  type Question,
  type ZhuyinSymbol,
} from "./learning/quiz.ts";
import { isMatch, makeConnectRounds, type ConnectRound } from "./learning/connect.ts";
import type { FocusPart } from "./room/princess.ts";
import { mountRoom, type RoomApi } from "./room/scene.ts";
import { createTraceBoard, type TraceBoard, type TraceEvent } from "./trace.ts";
import { createThumbs, type Thumbs } from "./room/thumbs.ts";
import { buildRoomControls, savedPrincessIndex } from "./room/ui.ts";
import shopData from "../content/shop.json";
import { buildCatalog, slotOf, type CategoryId, type Item, type RawShop } from "./shop/catalog.ts";
import { renderShop, type ShopViewState } from "./shop/view.ts";
import { buy, isWorn, parse, resolveLooks, serialize, takeOff, wear, type Wardrobe } from "./shop/wardrobe.ts";

const ALL = (zhuyinData as unknown as { symbols: ZhuyinSymbol[] }).symbols;
const FINAL_RULES = (syllableData as unknown as { finals: FinalRule[] }).finals;
const INITIALS = ALL.filter((s) => s.type === "聲母");
const SESSION_LENGTH = 10; // 聽一聽：一局幾題
const CONNECT_ROUNDS = 4; // 連一連：一局幾輪
const CONNECT_PAIRS = 3; // 連一連：每輪連幾組
const DRILL_LENGTH = 5; // 描一描：一局幾個符號
const NEXT_DELAY_MS = 1300;
const CONNECT_DELAY_MS = 1000;
const COIN_KEY = "zhuyin.coins";
const WARDROBE_KEY = "zhuyin.wardrobe";
const CATALOG = buildCatalog(shopData as unknown as RawShop);
const LEVELS: Level[] = ["初階", "中階", "高階"];

type View = "learn" | "trace" | "quiz" | "shop";
type LearnMode = "symbols" | "spell";
type QuizMode = "listen" | "connect" | "trace"; // 測驗的三種玩法：聽一聽、連一連、描一描

interface ConnectState {
  rounds: ConnectRound[];
  round: number;
  matched: boolean[]; // 這一輪，第 i 個聲音連好了沒
  missed: boolean[]; // 這一輪，第 i 個聲音連錯過沒（連錯過的，連對時不給金幣）
  firstTry: number; // 整局一次就連對的組數
}

interface DrillState {
  symbols: ZhuyinSymbol[];
  index: number;
  passed: number; // 整局描完的符號數
}

interface State {
  view: View;
  learnMode: LearnMode; // 認識注音、拼音：看符號表，或拼音
  picked: number; // 認識注音：目前點的符號（ALL 的索引）
  traceIndex: number; // 描注音：目前要描的符號（ALL 的索引）
  initial: string | null; // 認識拼音：目前選的聲母
  final: string; // 認識拼音：目前選的韻母
  level: Level;
  mode: QuizMode | null; // null = 還在選單，還沒選玩法
  questions: Question[]; // 聽一聽
  index: number;
  correct: number;
  connect: ConnectState | null; // 連一連
  drill: DrillState | null; // 描一描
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
  mode: null,
  questions: [],
  index: 0,
  correct: 0,
  connect: null,
  drill: null,
  locked: false,
  coins: loadCoins(),
  wardrobe: loadWardrobe(),
  shop: { category: "hair", selectedId: null, preview: false },
};

let roomApi: RoomApi | null = null;
let thumbs: Thumbs | null | undefined; // undefined = 還沒建立；null = 這個裝置拍不出縮圖

let nextTimer: number | undefined;

// 開始（或重玩）測驗的某一種玩法
function startMode(mode: QuizMode): void {
  window.clearTimeout(nextTimer);
  state.mode = mode;
  state.locked = false;
  const pool = poolFor(ALL, state.level);
  if (mode === "listen") {
    state.questions = makeSession(pool, SESSION_LENGTH, "listen", Math.random, ALL);
    state.index = 0;
    state.correct = 0;
  } else if (mode === "connect") {
    state.connect = {
      rounds: makeConnectRounds(pool, CONNECT_ROUNDS, CONNECT_PAIRS),
      round: 0,
      matched: new Array<boolean>(CONNECT_PAIRS).fill(false),
      missed: new Array<boolean>(CONNECT_PAIRS).fill(false),
      firstTry: 0,
    };
  } else {
    state.drill = { symbols: pickSymbols(pool, DRILL_LENGTH), index: 0, passed: 0 };
  }
  render();
  autoSpeak();
}

function backToMenu(): void {
  window.clearTimeout(nextTimer);
  state.mode = null;
  state.locked = false;
  render();
}

function autoSpeak(): void {
  if (state.view !== "quiz" || state.mode !== "listen") return;
  const q = state.questions[state.index];
  if (q) speak(q.target.symbol);
}

// 這一局結束了嗎
function finished(): boolean {
  if (state.mode === "listen") return state.index >= state.questions.length;
  if (state.mode === "connect") return !state.connect || state.connect.round >= state.connect.rounds.length;
  if (state.mode === "trace") return !state.drill || state.drill.index >= state.drill.symbols.length;
  return false;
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

let cleanup: (() => void) | null = null; // 目前畫面上的描寫板、連線板要收拾的東西

function render(): void {
  cleanup?.();
  cleanup = null;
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
          if (state.mode) startMode(state.mode); // 換階段，重新開始目前這個玩法
          else render();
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

  if (state.mode === null) {
    renderMenu();
    return;
  }
  if (finished()) {
    renderSummary();
    return;
  }
  if (state.mode === "connect") renderConnect();
  else if (state.mode === "trace") renderDrill();
  else renderQuestion(state.questions[state.index]);
}

// 進度列：左邊「‹ 選單」，中間第幾題，右邊進度條
function progressRow(label: string, fraction: number): HTMLElement {
  const progress = el("div", "progress");
  const back = el("button", "back-btn", "‹ 選單");
  back.type = "button";
  back.addEventListener("click", backToMenu);
  const bar = el("div", "progress-bar");
  const fill = el("div", "progress-fill");
  fill.style.width = `${fraction * 100}%`;
  bar.append(fill);
  progress.append(back, el("span", "progress-count", label), bar);
  return progress;
}

// ---------- 測驗選單：聽一聽、連一連、描一描 ----------
const MENU: { mode: QuizMode; icon: string; name: string; desc: string }[] = [
  { mode: "listen", icon: "👂", name: "聽一聽", desc: "聽聲音，選出注音" },
  { mode: "connect", icon: "🔗", name: "連一連", desc: "把聲音連到注音" },
  { mode: "trace", icon: "✏️", name: "描一描", desc: "照筆順描注音" },
];

function renderMenu(): void {
  const cards = el("div", "menu-cards");
  for (const m of MENU) {
    const card = el("button", `menu-card mode-${m.mode}`);
    card.type = "button";
    const icon = el("span", "menu-icon", m.icon);
    icon.setAttribute("aria-hidden", "true");
    card.append(icon, el("span", "menu-name", m.name), el("span", "menu-desc", m.desc));
    card.addEventListener("click", () => startMode(m.mode));
    cards.append(card);
  }
  quizRoot.append(el("div", "menu-title", "選一個遊戲"), cards);
}

function renderQuestion(q: Question): void {
  const progress = progressRow(`${state.index + 1} / ${state.questions.length}`, state.index / state.questions.length);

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

// ---------- 描注音：照筆畫順序，一筆一筆描 ----------
function actionButton(text: string, className: string, onClick: () => void, label?: string): HTMLButtonElement {
  const b = el("button", className, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
}

function renderTrace(): void {
  const cur = ALL[state.traceIndex];
  const feedback = el("div", "feedback");
  feedback.setAttribute("aria-live", "polite");
  const say = (text: string, tone: "" | "good" | "bad" = ""): void => {
    feedback.className = `feedback ${tone}`.trim();
    feedback.textContent = text;
  };

  const board = createTraceBoard(
    cur.symbol,
    (e: TraceEvent) => {
      if (e.type === "ready") say(`「${cur.symbol}」共 ${e.total} 筆，照著數字順序描`);
      else if (e.type === "demo") say("看看筆順，一筆一筆來");
      else if (e.type === "demo-end") say("換你描描看，從 1 開始");
      else if (e.type === "reset") say(`從 1 開始，一筆一筆描`);
      else if (e.type === "stroke") {
        if (e.done) say("全部描好了，好棒！", "good");
        else say(`第 ${e.index + 1} 筆好棒！接著描第 ${e.index + 2} 筆`, "good");
      } else if (e.type === "miss") {
        say(e.reason === "direction" ? `從第 ${e.index + 1} 筆的圓點開始描喔` : "照著粉紅虛線，再描一次", "bad");
      }
    },
    { autoDemo: true },
  );
  cleanup = board.dispose;
  const stage = el("div", "trace-stage");
  stage.append(board.element);

  const move = (step: number): void => {
    state.traceIndex = (state.traceIndex + step + ALL.length) % ALL.length;
    render();
  };
  const controls = el("div", "trace-controls");
  controls.append(
    actionButton("‹", "ghost-btn", () => move(-1), "上一個"),
    el("div", "trace-cur", cur.symbol),
    actionButton("›", "ghost-btn", () => move(1), "下一個"),
    actionButton("看筆順", "ghost-btn wide", () => board.demo(), "看筆順示範"),
    actionButton("聽聽看", "speak-btn small", () => speak(cur.symbol)),
    actionButton("重寫", "ghost-btn wide", () => board.reset()),
  );

  quizRoot.append(stage, feedback, controls);
}

// ---------- 測驗：描一描 ----------
function renderDrill(): void {
  const d = state.drill as DrillState;
  const cur = d.symbols[d.index];
  const progress = progressRow(`${d.index + 1} / ${d.symbols.length}`, d.index / d.symbols.length);

  const feedback = el("div", "feedback", `照著數字順序，描「${cur.symbol}」`);
  feedback.setAttribute("aria-live", "polite");
  const say = (text: string, tone: "" | "good" | "bad" = ""): void => {
    feedback.className = `feedback ${tone}`.trim();
    feedback.textContent = text;
  };

  const next = (): void => {
    state.locked = false;
    render();
  };
  const board = createTraceBoard(cur.symbol, (e: TraceEvent) => {
    if (e.type === "demo") say("看看筆順，一筆一筆來");
    else if (e.type === "demo-end" || e.type === "reset") say(`換你描「${cur.symbol}」，從 1 開始`);
    else if (e.type === "stroke") {
      if (!e.done) {
        say(`第 ${e.index + 1} 筆好棒！接著描第 ${e.index + 2} 筆`, "good");
        return;
      }
      const r = gradeOther(true);
      state.coins = applyCoinDelta(state.coins, r.coinDelta);
      saveCoins(state.coins);
      renderCoins();
      showDelta(r.coinDelta);
      d.passed += 1;
      d.index += 1; // 先記下來；畫面等一下才換，小朋友可以看到自己描好的字
      state.locked = true;
      say(r.coinDelta > 0 ? `描好了！金幣 +${r.coinDelta}` : "描好了！", "good");
      nextTimer = window.setTimeout(next, NEXT_DELAY_MS);
    } else if (e.type === "miss") {
      say(e.reason === "direction" ? `從第 ${e.index + 1} 筆的圓點開始描喔` : "照著粉紅虛線，再描一次", "bad");
    }
  });
  cleanup = board.dispose;
  const stage = el("div", "trace-stage");
  stage.append(board.element);

  const controls = el("div", "trace-controls");
  controls.append(
    el("div", "trace-cur", cur.symbol),
    actionButton("看筆順", "ghost-btn wide", () => board.demo(), "看筆順示範"),
    actionButton("聽聽看", "speak-btn small", () => speak(cur.symbol)),
    actionButton("跳過", "ghost-btn wide", () => {
      if (state.locked) return;
      d.index += 1;
      render();
    }),
  );

  quizRoot.append(progress, stage, feedback, controls);
}

// ---------- 測驗：連一連（把聲音連到注音） ----------
const SVG_NS = "http://www.w3.org/2000/svg";
const PAIR_COLORS = ["#ff7aa8", "#2fbf96", "#f0a21a"]; // 三組各一種顏色，連好的線和符號跟著變色

function renderConnect(): void {
  const c = state.connect as ConnectState;
  const rd = c.rounds[c.round];
  const matched = c.matched; // 這一輪專用的陣列；下一輪會換成新的
  const missed = c.missed;
  const progress = progressRow(`${c.round + 1} / ${c.rounds.length}`, c.round / c.rounds.length);

  const feedback = el("div", "feedback", "按喇叭聽聲音，再連到對的注音");
  feedback.setAttribute("aria-live", "polite");
  const say = (text: string, tone: "" | "good" | "bad" = ""): void => {
    feedback.className = `feedback ${tone}`.trim();
    feedback.textContent = text;
  };

  const board = el("div", "connect");
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "connect-lines");
  svg.setAttribute("aria-hidden", "true");
  const soundsCol = el("div", "connect-col sounds");
  const symbolsCol = el("div", "connect-col symbols");
  board.append(svg, soundsCol, symbolsCol);

  const soundBtns = rd.targets.map((t, i) => {
    const b = el("button", "sound-btn");
    b.type = "button";
    b.style.setProperty("--pair", PAIR_COLORS[i % PAIR_COLORS.length]);
    b.setAttribute("aria-label", `聽第 ${i + 1} 個聲音`);
    b.append(el("span", "sound-icon", "🔊"));
    b.dataset.symbol = t.symbol;
    soundsCol.append(b);
    return b;
  });
  const symBtns = rd.symbols.map((symbol) => {
    const b = el("button", "sym-btn", symbol);
    b.type = "button";
    symbolsCol.append(b);
    return b;
  });
  const symUsed = symBtns.map(() => false);
  let selected: number | null = null;

  const select = (i: number | null): void => {
    selected = i;
    soundBtns.forEach((b, k) => b.classList.toggle("selected", k === i));
  };

  // 連線：座標以連線板左上角為原點
  const anchor = (b: HTMLElement, side: "right" | "left"): { x: number; y: number } => {
    const o = board.getBoundingClientRect();
    const r = b.getBoundingClientRect();
    return { x: (side === "right" ? r.right : r.left) - o.left, y: r.top + r.height / 2 - o.top };
  };
  const addLine = (from: HTMLElement, to: { x: number; y: number } | HTMLElement, color: string): SVGLineElement => {
    const p1 = anchor(from, "right");
    const p2 = to instanceof HTMLElement ? anchor(to, "left") : to;
    const ln = document.createElementNS(SVG_NS, "line");
    ln.setAttribute("x1", String(p1.x));
    ln.setAttribute("y1", String(p1.y));
    ln.setAttribute("x2", String(p2.x));
    ln.setAttribute("y2", String(p2.y));
    ln.setAttribute("stroke", color);
    ln.setAttribute("stroke-width", "7");
    ln.setAttribute("stroke-linecap", "round");
    svg.append(ln);
    return ln;
  };
  const links: { sound: number; sym: number; line: SVGLineElement }[] = [];
  const redraw = (): void => {
    for (const l of links) {
      const p1 = anchor(soundBtns[l.sound], "right");
      const p2 = anchor(symBtns[l.sym], "left");
      l.line.setAttribute("x1", String(p1.x));
      l.line.setAttribute("y1", String(p1.y));
      l.line.setAttribute("x2", String(p2.x));
      l.line.setAttribute("y2", String(p2.y));
    }
  };
  const observer = new ResizeObserver(redraw);
  observer.observe(board);
  cleanup = () => observer.disconnect();

  const attempt = (si: number, yi: number): void => {
    if (state.locked || matched[si] || symUsed[yi]) return;
    const ok = isMatch(rd, si, rd.symbols[yi]);
    const first = !missed[si];
    const color = PAIR_COLORS[si % PAIR_COLORS.length];
    if (ok) {
      matched[si] = true;
      symUsed[yi] = true;
      links.push({ sound: si, sym: yi, line: addLine(soundBtns[si], symBtns[yi], color) });
      soundBtns[si].classList.add("matched");
      soundBtns[si].disabled = true;
      symBtns[yi].classList.add("matched");
      symBtns[yi].style.setProperty("--pair", color);
      symBtns[yi].disabled = true;
      select(null);
      let delta = 0;
      if (first) {
        const r = gradeOther(true);
        delta = r.coinDelta;
        state.coins = applyCoinDelta(state.coins, delta);
        saveCoins(state.coins);
        c.firstTry += 1;
        renderCoins();
        showDelta(delta);
      }
      if (matched.every(Boolean)) {
        say(delta > 0 ? `全部連對了！金幣 +${delta}` : "全部連對了！", "good");
        // 先記下來；畫面等一下才換，小朋友可以看到自己連好的線
        c.round += 1;
        c.matched = new Array<boolean>(CONNECT_PAIRS).fill(false);
        c.missed = new Array<boolean>(CONNECT_PAIRS).fill(false);
        state.locked = true;
        nextTimer = window.setTimeout(() => {
          state.locked = false;
          render();
        }, CONNECT_DELAY_MS);
      } else {
        say(delta > 0 ? `連對了！金幣 +${delta}` : "連對了！", "good");
      }
    } else {
      missed[si] = true;
      const r = gradeOther(false);
      if (r.coinDelta !== 0) {
        state.coins = applyCoinDelta(state.coins, r.coinDelta);
        saveCoins(state.coins);
        renderCoins();
        showDelta(r.coinDelta);
      }
      const ln = addLine(soundBtns[si], symBtns[yi], "#ef6b6b");
      window.setTimeout(() => ln.remove(), 450);
      symBtns[yi].classList.remove("shake");
      void symBtns[yi].offsetWidth;
      symBtns[yi].classList.add("shake");
      say("不是這個，再聽聽看", "bad");
    }
  };

  // 聲音按鈕：按一下＝聽＋選取；按住拖到符號上放開＝連線
  soundBtns.forEach((b, i) => {
    let drag: { line: SVGLineElement; id: number } | null = null;
    b.addEventListener("pointerdown", (e) => {
      if (state.locked || matched[i]) return;
      e.preventDefault();
      select(i);
      speak(rd.targets[i].symbol);
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        // 少數瀏覽器不支援，不影響連線
      }
      const o = board.getBoundingClientRect();
      drag = { line: addLine(b, { x: e.clientX - o.left, y: e.clientY - o.top }, PAIR_COLORS[i % PAIR_COLORS.length]), id: e.pointerId };
    });
    b.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const o = board.getBoundingClientRect();
      drag.line.setAttribute("x2", String(e.clientX - o.left));
      drag.line.setAttribute("y2", String(e.clientY - o.top));
    });
    const drop = (e: PointerEvent): void => {
      if (!drag) return;
      drag.line.remove();
      drag = null;
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest(".sym-btn");
      const yi = hit ? symBtns.indexOf(hit as HTMLButtonElement) : -1;
      if (yi >= 0) attempt(i, yi);
    };
    b.addEventListener("pointerup", drop);
    b.addEventListener("pointercancel", () => {
      drag?.line.remove();
      drag = null;
    });
    // 鍵盤（Enter／空白鍵）也能玩
    b.addEventListener("click", (e) => {
      if (e.detail !== 0 || state.locked || matched[i]) return;
      select(i);
      speak(rd.targets[i].symbol);
    });
  });
  // 符號按鈕：先選了聲音，再按符號＝連線
  symBtns.forEach((b, yi) => {
    b.addEventListener("click", () => {
      if (state.locked || symUsed[yi]) return;
      if (selected === null) {
        say("先按左邊的喇叭，聽聽聲音", "");
        return;
      }
      attempt(selected, yi);
    });
  });

  quizRoot.append(progress, board, feedback);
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
  let label = "答對";
  let right = state.correct;
  let total = state.questions.length;
  if (state.mode === "connect" && state.connect) {
    label = "一次連對";
    right = state.connect.firstTry;
    total = state.connect.rounds.length * CONNECT_PAIRS;
  } else if (state.mode === "trace" && state.drill) {
    label = "描好";
    right = state.drill.passed;
    total = state.drill.symbols.length;
  }
  const box = el("div", "summary");
  box.append(
    el("div", "summary-score", `${label} ${right} / ${total}`),
    el("div", "summary-note", `目前共有 ${state.coins} 枚金幣`),
  );
  const again = el("button", "speak-btn", "再玩一次");
  again.type = "button";
  again.addEventListener("click", () => startMode(state.mode as QuizMode));
  const menu = el("button", "ghost-btn wide", "回選單");
  menu.type = "button";
  menu.addEventListener("click", backToMenu);
  const row = el("div", "summary-actions");
  row.append(again, menu);
  box.append(row);
  quizRoot.append(box);
}

render();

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
    w.__game = {
      wardrobe: () => state.wardrobe,
      coins: () => state.coins,
      catalog: CATALOG,
      answer: () => state.questions[state.index]?.answer ?? null, // 聽一聽：目前這題的答案
    };
  }
}
