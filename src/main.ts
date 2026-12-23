import "./style.css";
import zhuyinData from "../content/zhuyin.json";
import syllableData from "../content/syllables.json";
import { applyCoinDelta } from "./economy/coins.ts";
import { RULES } from "./economy/rules.ts";
import {
  addExp,
  care,
  decay,
  FAIL_TEXT,
  isSad,
  levelOf,
  newPet,
  parseBook,
  pat,
  serializeBook,
  STAGE_NAMES,
  stageOf,
  type Action,
  type PetBook,
} from "./care/care.ts";
import { adoptStarter, ownedPets, starterPets } from "./care/adopt.ts";
import { petEmoji, renderPetView } from "./care/view.ts";
import type { PetAct } from "./room/petact.ts";
import { browserSpeaker, parseVoice, type Voice } from "./audio.ts";
import { buildSyllable, validInitials, type FinalRule } from "./learning/syllables.ts";
import {
  gradeAnswer,
  gradeOther,
  makeSession,
  pickSymbols,
  poolFor,
  type GradeResult,
  type Level,
  type Question,
  type ZhuyinSymbol,
} from "./learning/quiz.ts";
import {
  equationReading,
  gradeMath,
  makeMathSession,
  MATH_TIERS,
  type MathQuestion,
  type MathTier,
} from "./math/quiz.ts";
import { isMatch, makeConnectRounds, type ConnectRound } from "./learning/connect.ts";
import { CUSTOM_INDEX, type FocusPart } from "./room/princess.ts";
import { mountRoom, type RoomApi } from "./room/scene.ts";
import { createTraceBoard, type TraceBoard, type TraceEvent } from "./trace.ts";
import { createThumbs, type Thumbs } from "./room/thumbs.ts";
import { buildRoomControls, savePrincessChoice, savedPrincessIndex, type RoomControls } from "./room/ui.ts";
import {
  designToPreset,
  loadDesign,
  randomDesign,
  saveDesign,
  withOption,
  type DesignSlot,
  type PrincessDesign,
} from "./design/design.ts";
import { renderDesigner } from "./design/view.ts";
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
const MATH_LENGTH = 10; // 算一算：一局幾題
const NEXT_DELAY_MS = 1300;
const CONNECT_DELAY_MS = 1000;
const COIN_KEY = "zhuyin.coins";
const WARDROBE_KEY = "zhuyin.wardrobe";
const PETS_KEY = "zhuyin.pets";
const PET_TICK_MS = 30_000; // 寵物的飽足、心情等數值，每 30 秒重新算一次
const CATALOG = buildCatalog(shopData as unknown as RawShop);
const LEVELS: Level[] = ["初階", "中階", "高階"];

type View = "learn" | "trace" | "quiz" | "pet" | "design" | "shop";
type LearnMode = "symbols" | "spell";
type QuizMode = "listen" | "connect" | "trace" | "math"; // 測驗的四種玩法：聽一聽、連一連、描一描、算一算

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
  mathTier: MathTier; // 算一算：個位數、十位數、百位數
  math: MathQuestion[]; // 算一算：這一局的題目（index、correct 與聽一聽共用）
  locked: boolean;
  coins: number;
  wardrobe: Wardrobe;
  shop: ShopViewState;
  design: PrincessDesign; // 打扮：我的公主目前的搭配
  designSlot: DesignSlot; // 打扮：目前在選哪一類
  petBook: PetBook; // 每隻寵物（商店商品編號）的數值與經驗
  petMsg: string; // 寵物說的話（照顧動作的結果）
  sessionPaid: boolean; // 這一局的完成獎勵（寵物經驗）發過了嗎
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

// ---------- 寵物儲存 ----------
function loadBook(w: Wardrobe): PetBook {
  const ids = ownedPets(w, CATALOG).map((i) => i.id);
  const now = Date.now();
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PETS_KEY);
  } catch {
    // 讀不到就當作新的
  }
  const book = parseBook(raw, ids, now);
  for (const id of ids) book[id] = decay(book[id], now); // 離開的這段時間，數值慢慢下降（有下限）
  return book;
}

function saveBook(book: PetBook): void {
  try {
    localStorage.setItem(PETS_KEY, serializeBook(book));
  } catch {
    // 無法儲存就算了
  }
}

// ---------- 讀音 ----------
// 單一注音符號：教育部《國字標準字體筆順學習網》真人錄音（男聲／女聲可切換）；連不上就退回瀏覽器語音。
// 整體認讀音節（ㄅㄚ）沒有錄音，用瀏覽器語音。見 src/audio.ts。
const VOICE_KEY = "zhuyin.voice";
function loadVoice(): Voice {
  try {
    return parseVoice(localStorage.getItem(VOICE_KEY));
  } catch {
    return "F";
  }
}
let voice: Voice = loadVoice();
// 真人錄音播得出來嗎：null = 還沒試過；false = 連不上或被擋住（例如離線、或網頁不准載入別的網站的聲音），改用瀏覽器語音
let recordings: boolean | null = null;
const speak = browserSpeaker(
  () => voice,
  (ok) => {
    const changed = recordings !== ok;
    recordings = ok;
    if (changed && state.view === "learn" && state.learnMode === "symbols") render();
  },
);
function toggleVoice(): void {
  voice = voice === "F" ? "M" : "F";
  try {
    localStorage.setItem(VOICE_KEY, voice);
  } catch {
    // 無法儲存就算了
  }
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
  mathTier: "個位數",
  math: [],
  locked: false,
  coins: loadCoins(),
  wardrobe: loadWardrobe(),
  shop: { category: "hair", selectedId: null, preview: false },
  design: loadDesign(),
  designSlot: "face",
  petBook: {},
  petMsg: "",
  sessionPaid: false,
};
state.petBook = loadBook(state.wardrobe);

let roomApi: RoomApi | null = null;
let thumbs: Thumbs | null | undefined; // undefined = 還沒建立；null = 這個裝置拍不出縮圖

let nextTimer: number | undefined;

// 開始（或重玩）測驗的某一種玩法
function startMode(mode: QuizMode): void {
  window.clearTimeout(nextTimer);
  state.mode = mode;
  state.locked = false;
  state.sessionPaid = false;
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
  } else if (mode === "math") {
    state.math = makeMathSession(state.mathTier, MATH_LENGTH);
    state.index = 0;
    state.correct = 0;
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
  if (state.mode === "math") return state.index >= state.math.length;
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
        { value: "pet", label: "寵物" },
        { value: "design", label: "打扮" },
        { value: "shop", label: "商店" },
      ],
      state.view,
      (v) => {
        state.view = v;
        window.clearTimeout(nextTimer);
        state.locked = false;
        state.shop.preview = false; // 離開商店時，試穿的東西會脫掉
        state.petMsg = "";
        if (v === "design") selectCustomPrincess(); // 打扮的是「我的公主」，進來就換成她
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
  if (state.view === "learn" && state.learnMode === "symbols") {
    const label = recordings === false ? "🔈 電腦語音" : voice === "F" ? "🔈 女聲" : "🔈 男聲";
    const voiceBtn = el("button", "ghost-btn voice-btn", label);
    if (recordings === false) voiceBtn.title = "連不上真人錄音，暫時用電腦語音";
    voiceBtn.type = "button";
    voiceBtn.setAttribute("aria-label", "切換發音的聲音（男聲、女聲）");
    voiceBtn.addEventListener("click", () => {
      toggleVoice();
      render();
      speak(ALL[state.picked].symbol);
    });
    tabs.append(voiceBtn);
  }
  if (state.view === "quiz" && state.mode === "math") {
    // 算一算有自己的三個難度：個位數、十位數、百位數
    tabs.append(
      tabGroup(
        MATH_TIERS.map((t) => ({ value: t, label: t })),
        state.mathTier,
        (t) => {
          state.mathTier = t;
          startMode("math"); // 換難度，重新開始
        },
      ),
    );
  } else if (state.view === "quiz") {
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
  if (state.view === "design") {
    renderDesignView();
    return;
  }
  if (state.view === "pet") {
    renderPetTab();
    return;
  }

  if (state.mode === null) {
    renderMenu();
    return;
  }
  if (finished()) {
    if (!state.sessionPaid) {
      state.sessionPaid = true; // 完成一局，寵物得到經驗（只發一次）
      awardPetExp(RULES.pet.expPerSession);
    }
    renderSummary();
    return;
  }
  if (state.mode === "connect") renderConnect();
  else if (state.mode === "trace") renderDrill();
  else if (state.mode === "math") renderMath(state.math[state.index]);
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

// ---------- 測驗選單：聽一聽、連一連、描一描、算一算 ----------
const MENU: { mode: QuizMode; icon: string; name: string; desc: string }[] = [
  { mode: "listen", icon: "👂", name: "聽一聽", desc: "聽聲音，選出注音" },
  { mode: "connect", icon: "🔗", name: "連一連", desc: "把聲音連到注音" },
  { mode: "trace", icon: "✏️", name: "描一描", desc: "照筆順描注音" },
  { mode: "math", icon: "🔢", name: "算一算", desc: "加法、減法" },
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
  settleAnswer(gradeAnswer(q, chosen), q.answer, chosen, choices, feedback);
}

// 聽一聽、算一算共用：發金幣、寵物經驗，標出對錯，稍後換下一題
function settleAnswer(
  result: GradeResult,
  answer: string,
  chosen: string,
  choices: HTMLElement,
  feedback: HTMLElement,
): void {
  state.coins = applyCoinDelta(state.coins, result.coinDelta);
  saveCoins(state.coins);
  if (result.correct) {
    state.correct += 1;
    awardPetExp(RULES.pet.expPerCorrect);
  }
  renderCoins();
  showDelta(result.coinDelta);

  for (const node of Array.from(choices.children) as HTMLButtonElement[]) {
    node.disabled = true;
    if (node.textContent === answer) node.classList.add("correct");
    else if (node.textContent === chosen) node.classList.add("wrong");
  }

  if (result.correct) {
    feedback.className = "feedback good";
    feedback.textContent = result.coinDelta > 0 ? `答對了！金幣 +${result.coinDelta}` : "答對了！";
  } else {
    feedback.className = "feedback bad";
    feedback.textContent =
      result.coinDelta < 0 ? `再試試看！金幣 ${result.coinDelta}` : `答案是 ${answer}，再試試看！`;
  }

  state.index += 1;
  nextTimer = window.setTimeout(() => {
    state.locked = false;
    render();
    autoSpeak();
  }, NEXT_DELAY_MS);
}

// 算一算：大大的算式，下面四個答案選項
function renderMath(q: MathQuestion): void {
  const progress = progressRow(`${state.index + 1} / ${state.math.length}`, state.index / state.math.length);

  const prompt = el("div", "prompt math-prompt");
  const eq = el("div", "math-equation");
  eq.setAttribute("role", "img");
  eq.setAttribute("aria-label", equationReading(q));
  const op = q.op === "+" ? "+" : "−";
  eq.append(
    el("span", "num", String(q.a)),
    el("span", "op", op),
    el("span", "num", String(q.b)),
    el("span", "op", "="),
    el("span", "blank", "?"),
  );
  // 還不太會認數字的小朋友，可以按喇叭聽題目
  const say = el("button", "math-say", "🔈");
  say.type = "button";
  say.setAttribute("aria-label", "唸題目給我聽");
  say.addEventListener("click", () => speak(equationReading(q)));
  prompt.append(eq, say);

  const choices = el("div", "choices");
  const feedback = el("div", "feedback");
  feedback.setAttribute("aria-live", "polite");
  for (const choice of q.choices) {
    const b = el("button", "choice", String(choice));
    b.type = "button";
    b.addEventListener("click", () => {
      if (state.locked) return;
      state.locked = true;
      settleAnswer(gradeMath(q, choice), String(q.answer), String(choice), choices, feedback);
    });
    choices.append(b);
  }
  quizRoot.append(progress, prompt, choices, feedback);
}

// ---------- 寵物 ----------
const ACT_OF: Record<Action, PetAct> = { feed: "eat", play: "play", bath: "bath", sleep: "sleep" };
const DONE_TEXT: Record<Action, string> = {
  feed: "好好吃！謝謝你",
  play: "好好玩！再玩一次",
  bath: "香噴噴，好舒服",
  sleep: "呼～睡飽了，有精神",
};

function activePetItem(): Item | null {
  const id = state.wardrobe.worn.pet;
  const item = id ? CATALOG.byId.get(id) : undefined;
  return item && item.category === "pet" ? item : null;
}

// 新買的寵物還沒有數值，補一份新的
function ensureBook(): void {
  const now = Date.now();
  let added = false;
  for (const item of ownedPets(state.wardrobe, CATALOG)) {
    if (!state.petBook[item.id]) {
      state.petBook[item.id] = newPet(now);
      added = true;
    }
  }
  if (added) saveBook(state.petBook);
}

// 把寵物的成長階段與心情送到 3D 房間；商店試穿中的寵物（還沒買）用成年大小
function syncPetScene(preview: Item | null = null): void {
  if (!roomApi) return;
  const shown = preview && preview.category === "pet" ? preview : activePetItem();
  const p = shown ? state.petBook[shown.id] : undefined;
  roomApi.setPetCondition(
    p ? { stage: stageOf(levelOf(p.exp)), sad: isSad(p.stats) } : { stage: "adult", sad: false },
  );
}

let toastTimer: number | undefined;
function showToast(text: string): void {
  const host = document.querySelector(".stage") as HTMLElement | null;
  if (!host) return;
  let t = host.querySelector(".toast") as HTMLElement | null;
  if (!t) {
    t = el("div", "toast");
    t.setAttribute("role", "status");
    host.append(t);
  }
  t.textContent = text;
  void t.offsetWidth;
  t.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t?.classList.remove("show"), 2400);
}

// 答對、描好、完成一局：陪在身邊的寵物得到經驗；升級、長大會有慶祝
function awardPetExp(amount: number): void {
  const item = activePetItem();
  if (!item) return;
  ensureBook();
  const r = addExp(state.petBook[item.id], amount);
  state.petBook[item.id] = r.pet;
  saveBook(state.petBook);
  if (r.stageUp) {
    const stage = stageOf(levelOf(r.pet.exp));
    showToast(`${petEmoji(item)} ${item.name} 長大了，變成${STAGE_NAMES[stage]}！`);
    syncPetScene();
    roomApi?.petAct("grow");
  } else if (r.leveledUp) {
    showToast(`${petEmoji(item)} ${item.name} 升到 Lv.${levelOf(r.pet.exp)}！`);
    roomApi?.petAct("cheer");
  }
}

// 隔一段時間，數值會慢慢下降
function tickPets(): void {
  const now = Date.now();
  let changed = false;
  for (const id of Object.keys(state.petBook)) {
    const next = decay(state.petBook[id], now);
    if (next !== state.petBook[id]) {
      state.petBook[id] = next;
      changed = true;
    }
  }
  if (!changed) return;
  saveBook(state.petBook);
  syncPetScene(previewItem());
  if (state.view === "pet") render();
}

let petMsgTimer: number | undefined;
function setPetMsg(text: string): void {
  state.petMsg = text;
  window.clearTimeout(petMsgTimer);
  petMsgTimer = window.setTimeout(() => {
    state.petMsg = "";
    if (state.view === "pet") render();
  }, 5000);
}

function petAction(action: Action): void {
  const item = activePetItem();
  if (!item) return;
  ensureBook();
  const cur = decay(state.petBook[item.id], Date.now());
  const r = care(action, cur, state.coins);
  if (!r.ok) {
    state.petBook[item.id] = cur;
    setPetMsg(FAIL_TEXT[r.reason]);
    render();
    return;
  }
  state.petBook[item.id] = r.pet;
  saveBook(state.petBook);
  if (r.spent > 0) {
    state.coins = applyCoinDelta(state.coins, -r.spent);
    saveCoins(state.coins);
    renderCoins();
    showDelta(-r.spent);
  }
  roomApi?.petAct(ACT_OF[action]);
  syncPetScene();
  setPetMsg(DONE_TEXT[action]);
  render();
}

// 在 3D 房間裡摸摸寵物
function petPat(): void {
  const item = activePetItem();
  if (!item || state.view !== "pet") return;
  ensureBook();
  state.petBook[item.id] = pat(decay(state.petBook[item.id], Date.now()));
  saveBook(state.petBook);
  roomApi?.petAct("pat");
  syncPetScene();
  setPetMsg("嘻嘻，好癢");
  render();
}

function renderPetTab(): void {
  ensureBook();
  const pets = ownedPets(state.wardrobe, CATALOG);
  const active = activePetItem();
  renderPetView(quizRoot, {
    pets,
    active,
    starters: starterPets(CATALOG),
    stateOf: (id) => state.petBook[id],
    thumb: (item) => getThumbs()?.get(item, roomApi?.princessIndex() ?? 0) ?? null,
    message: state.petMsg,
    onAdopt(item) {
      const w = adoptStarter(state.wardrobe, CATALOG, item.id);
      if (!w) return;
      state.wardrobe = w;
      saveWardrobe(w);
      ensureBook();
      setPetMsg(`${item.name}來到你家了，請多多照顧牠`);
      render();
      applyLooks();
      roomApi?.petAct("cheer");
    },
    onPick(item) {
      state.wardrobe = wear(state.wardrobe, item);
      saveWardrobe(state.wardrobe);
      state.petMsg = "";
      render();
      applyLooks();
    },
    onAct: petAction,
  });
}

// ---------- 打扮：搭配「我的公主」 ----------
let roomControls: RoomControls | null = null;

// 打扮的是「我的公主」：把設計送進 3D 房間並選成目前的公主
function selectCustomPrincess(): void {
  if (!roomApi) return;
  roomApi.setCustomPrincess(designToPreset(state.design), true);
  savePrincessChoice(CUSTOM_INDEX);
  roomControls?.refreshCustom(designToPreset(state.design));
  roomControls?.syncPick();
}

// 挑哪一類，鏡頭就對準那個部位：臉、髮型、髮色、眼睛看頭，洋裝看上半身，裙子看下半身
function designFocus(slot: DesignSlot): FocusPart | null {
  switch (slot) {
    case "face":
    case "hair":
    case "hairColor":
    case "eye":
      return "head";
    case "dress":
      return "upper";
    case "skirt":
      return "lower";
    default:
      return null; // 膚色：看整個人（臉、手、腿都是皮膚）
  }
}

// 商店買的東西會蓋住基本造型：戴著商店的髮型時，換髮型看不出來，所以要提醒、並提供「脫下」
function designCover(slot: DesignSlot): { slot: "hair" | "top" | "bottom"; text: string } | null {
  const map: Partial<Record<DesignSlot, { slot: "hair" | "top" | "bottom"; text: string }>> = {
    hair: { slot: "hair", text: "戴著商店的髮型，先脫下才看得到" },
    hairColor: { slot: "hair", text: "戴著商店的髮型，先脫下才看得到" },
    dress: { slot: "top", text: "穿著商店的上衣，先脫下才看得到" },
    skirt: { slot: "bottom", text: "穿著商店的褲子或裙子，先脫下才看得到" },
  };
  const c = map[slot];
  return c && state.wardrobe.worn[c.slot] !== undefined ? c : null;
}

function changeDesign(next: PrincessDesign): void {
  state.design = next;
  saveDesign(next);
  selectCustomPrincess();
  if (thumbs) thumbs.setCustom(designToPreset(next));
}

function renderDesignView(): void {
  renderDesigner(quizRoot, {
    design: state.design,
    slot: state.designSlot,
    thumb: (slot, id, render) => getThumbs()?.design(slot, id, state.design, render) ?? null,
    covered: (slot) => designCover(slot)?.text ?? null,
    onSlot(slot) {
      state.designSlot = slot;
      render();
      applyLooks();
    },
    onPick(slot, id) {
      changeDesign(withOption(state.design, slot, id));
      render();
      applyLooks();
    },
    onRandom() {
      changeDesign(randomDesign());
      render();
      applyLooks();
    },
    onUncover(slot) {
      const c = designCover(slot);
      if (!c) return;
      state.wardrobe = takeOff(state.wardrobe, c.slot);
      saveWardrobe(state.wardrobe);
      render();
      applyLooks();
    },
  });
}

// ---------- 商店 ----------
function previewItem(): Item | null {
  if (state.view !== "shop" || !state.shop.preview || !state.shop.selectedId) return null;
  return CATALOG.byId.get(state.shop.selectedId) ?? null;
}

// 把目前穿的（加上試穿中的）送到 3D 房間
function applyLooks(): void {
  ensureBook();
  const item = previewItem();
  syncPetScene(item); // 先設好寵物的大小，再換裝，新出現的寵物才不會從別的大小縮放過來
  roomApi?.setLooks(resolveLooks(state.wardrobe, CATALOG, item));
  const petHere = state.view === "pet" && activePetItem() !== null;
  roomApi?.setFocus(item ? focusFor(item) : state.view === "pet" ? (petHere ? "pet" : "room") : state.view === "design" ? designFocus(state.designSlot) : null);
  roomApi?.onPetTap(state.view === "pet" ? petPat : null);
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
  if (thumbs === undefined) {
    thumbs = roomApi ? createThumbs(CATALOG) : null;
    thumbs?.setCustom(designToPreset(state.design));
  }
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

  // 例字：圖、字詞、注音讀法（這個符號標成粉紅色），照「注音寵物島」的表；放在大符號與「聽聽看」中間
  const example = el("div", "example");
  if (cur.word && cur.reading && cur.emoji) {
    const reading = el("span", "example-reading");
    for (const ch of cur.reading) {
      if (ch === cur.symbol) reading.append(el("b", "", ch));
      else reading.append(document.createTextNode(ch));
    }
    example.append(el("span", "example-emoji", cur.emoji), el("span", "example-word", cur.word), reading);
  }
  row.insertBefore(example, hear);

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
        if (e.done) {
          say("全部描好了，好棒！", "good");
          awardPetExp(RULES.pet.expPerCorrect); // 自己練習描好一個字，寵物也有經驗
        }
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
      awardPetExp(RULES.pet.expPerCorrect);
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
        awardPetExp(RULES.pet.expPerCorrect);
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
  } else if (state.mode === "math") {
    label = `${state.mathTier}　答對`;
    total = state.math.length;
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
roomApi = mountRoom(stage3d, savedPrincessIndex(), resolveLooks(state.wardrobe, CATALOG), designToPreset(state.design));
if (roomApi) {
  stage.classList.add("has-3d"); // 隱藏占位畫面
  roomControls = buildRoomControls(stage, roomApi, designToPreset(state.design), () => {
    if (state.view === "shop") render(); // 換公主後，商店縮圖要換成她穿的樣子
  });
  applyLooks(); // 寵物的大小、心情
  window.setInterval(tickPets, PET_TICK_MS);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tickPets();
  });
  // 測試用：網址加上 ?debug 才會把房間狀態開放給 window
  if (new URLSearchParams(location.search).has("debug")) {
    const w = window as unknown as { __room: unknown; __game: unknown };
    w.__room = roomApi;
    w.__game = {
      wardrobe: () => state.wardrobe,
      coins: () => state.coins,
      catalog: CATALOG,
      answer: () => (state.mode === "math" ? String(state.math[state.index]?.answer ?? "") : state.questions[state.index]?.answer) ?? null, // 聽一聽、算一算：目前這題的答案
      design: () => state.design,
      pets: () => state.petBook,
      awardExp: awardPetExp,
      tick: tickPets,
    };
  }
}
