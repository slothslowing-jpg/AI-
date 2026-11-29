import "./style.css";
import zhuyinData from "../content/zhuyin.json";
import { applyCoinDelta } from "./economy/coins.ts";
import {
  gradeAnswer,
  makeSession,
  poolFor,
  type Level,
  type Question,
  type QuestionKind,
  type ZhuyinSymbol,
} from "./learning/quiz.ts";

const ALL = (zhuyinData as unknown as { symbols: ZhuyinSymbol[] }).symbols;
const SESSION_LENGTH = 10;
const NEXT_DELAY_MS = 1300;
const COIN_KEY = "zhuyin.coins";
const LEVELS: Level[] = ["初階", "中階", "高階"];
const KINDS: { kind: QuestionKind; label: string }[] = [
  { kind: "listen", label: "聽音測驗" },
  { kind: "match", label: "看符號選拼音" },
];

interface State {
  level: Level;
  kind: QuestionKind;
  questions: Question[];
  index: number;
  correct: number;
  locked: boolean;
  coins: number;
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
  level: "初階",
  kind: "listen",
  questions: [],
  index: 0,
  correct: 0,
  locked: false,
  coins: loadCoins(),
};

let nextTimer: number | undefined;

function startSession(): void {
  window.clearTimeout(nextTimer);
  state.questions = makeSession(poolFor(ALL, state.level), SESSION_LENGTH, state.kind, Math.random, ALL);
  state.index = 0;
  state.correct = 0;
  state.locked = false;
  render();
  autoSpeak();
}

function autoSpeak(): void {
  const q = state.questions[state.index];
  if (q && q.kind === "listen") speak(q.target.symbol);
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
    tabGroup(
      LEVELS.map((l) => ({ value: l, label: l })),
      state.level,
      (l) => {
        state.level = l;
        startSession();
      },
    ),
    tabGroup(
      KINDS.map((k) => ({ value: k.kind, label: k.label })),
      state.kind,
      (k) => {
        state.kind = k;
        startSession();
      },
    ),
  );
  quizRoot.append(tabs);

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
  if (q.kind === "listen") {
    const btn = el("button", "speak-btn", "再聽一次");
    btn.type = "button";
    btn.addEventListener("click", () => speak(q.target.symbol));
    prompt.append(el("div", "prompt-text", "聽聽看，是哪一個符號？"), btn);
  } else {
    prompt.append(
      el("div", "prompt-symbol", q.target.symbol),
      el("div", "prompt-text", "它的拼音是？"),
    );
  }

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
