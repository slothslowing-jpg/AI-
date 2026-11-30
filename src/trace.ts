// 描注音：照筆畫順序，一筆一筆描。
// 底下是淡淡的符號與數字圓點；小朋友每畫完一筆，就判斷像不像，像就換成漂亮的線，再換下一筆。
import { STROKE_PATHS } from "./learning/strokes.ts";
import { flattenPath, headOf, pathLength, pointAt, type Point } from "./learning/path.ts";
import { scoreStroke } from "./learning/trace.ts";

const PX = 600; // 畫布內部解析度；座標 0～100 對應 0～600 像素
const U = PX / 100;
const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
const PEN_COLOR = "#ff5d8f";
const ATTEMPT_COLOR = "#ff9ab9";
const DEMO_COLOR = "#1c9c7e";
const LINE_WIDTH = 7.5;
const DEMO_SPEED = 70; // 示範時每秒走幾個單位
const MARKER_OFFSET = 5; // 數字圓點離起點多遠
const MARKER_GAP = 11; // 兩個數字圓點中心至少隔多遠（圓點直徑約 9.6）

export type TraceEvent =
  | { type: "ready"; total: number }
  | { type: "demo" } // 開始示範
  | { type: "demo-end" }
  | { type: "stroke"; index: number; total: number; done: boolean } // 第 index+1 筆通過了
  | { type: "miss"; index: number; reason: "direction" | "shape" }
  | { type: "reset" };

export interface TraceBoard {
  element: HTMLElement;
  strokeCount: number;
  demo(): void; // 播放筆順
  reset(): void; // 重寫
  dispose(): void;
}

function newCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = PX;
  canvas.height = PX;
  return { canvas, ctx: canvas.getContext("2d") as CanvasRenderingContext2D };
}

function line(ctx: CanvasRenderingContext2D, pts: readonly Point[], width: number, color: string, alpha = 1): void {
  if (pts.length === 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width * U;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x * U, pts[0].y * U, (width * U) / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x * U, p.y * U) : ctx.moveTo(p.x * U, p.y * U)));
    ctx.stroke();
  }
  ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D): void {
  // 米字格：幫小朋友抓位置。
  ctx.save();
  ctx.strokeStyle = "#ffd9e5";
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(PX / 2, 0);
  ctx.lineTo(PX / 2, PX);
  ctx.moveTo(0, PX / 2);
  ctx.lineTo(PX, PX / 2);
  ctx.moveTo(0, 0);
  ctx.lineTo(PX, PX);
  ctx.moveTo(PX, 0);
  ctx.lineTo(0, PX);
  ctx.stroke();
  ctx.restore();
}

function marker(ctx: CanvasRenderingContext2D, at: Point, n: number, current: boolean): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(at.x * U, at.y * U, 4.8 * U, 0, Math.PI * 2);
  ctx.fillStyle = current ? PEN_COLOR : "#ffffff";
  ctx.fill();
  ctx.lineWidth = 0.9 * U;
  ctx.strokeStyle = PEN_COLOR;
  ctx.stroke();
  ctx.fillStyle = current ? "#ffffff" : PEN_COLOR;
  ctx.font = `800 ${6.2 * U}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(n), at.x * U, at.y * U + 0.3 * U);
  ctx.restore();
}

export function createTraceBoard(
  symbol: string,
  onEvent: (e: TraceEvent) => void,
  options: { autoDemo?: boolean } = {},
): TraceBoard {
  const strokes = (STROKE_PATHS[symbol] ?? []).map(flattenPath);
  const total = strokes.length;

  const board = document.createElement("div");
  board.className = "trace-board";
  const guide = newCanvas();
  const ink = newCanvas();
  ink.canvas.className = "trace-pen";
  ink.canvas.setAttribute("aria-label", `描「${symbol}」`);
  board.append(guide.canvas, ink.canvas);

  // 數字圓點的位置：預設在起點往筆畫方向 5 單位處；若和前面的圓點太近（例如兩筆從同一個角落出發），就沿著筆畫再往前挪，免得疊在一起
  const markerAt: Point[] = [];
  strokes.forEach((stroke, i) => {
    let offset = MARKER_OFFSET;
    let at = pointAt(stroke, offset);
    for (let tries = 0; tries < 6 && markerAt.some((m) => Math.hypot(m.x - at.x, m.y - at.y) < MARKER_GAP); tries++) {
      offset += 4;
      at = pointAt(stroke, offset);
    }
    markerAt[i] = at;
  });

  let done = 0; // 已經寫好幾筆
  let attempt: Point[] | null = null;
  let demo: { stroke: number; dist: number; pause: number } | null = null;
  let raf = 0;
  let timer = 0;
  let disposed = false;
  let attached = false;
  let last = 0;

  const paintGuide = (): void => {
    guide.ctx.clearRect(0, 0, PX, PX);
    drawGrid(guide.ctx);
    for (let i = done; i < total; i++) {
      line(guide.ctx, strokes[i], 9, i === done ? "#ffc4d6" : "#ffe6ee");
    }
    for (let i = done; i < total; i++) {
      marker(guide.ctx, markerAt[i], i + 1, i === done);
    }
  };

  const paintInk = (): void => {
    ink.ctx.clearRect(0, 0, PX, PX);
    if (demo) {
      for (let i = 0; i < demo.stroke; i++) line(ink.ctx, strokes[i], LINE_WIDTH, DEMO_COLOR);
      if (demo.stroke < total) {
        const head = headOf(strokes[demo.stroke], demo.dist);
        line(ink.ctx, head, LINE_WIDTH, DEMO_COLOR);
        const tip = head[head.length - 1];
        ink.ctx.save();
        ink.ctx.beginPath();
        ink.ctx.arc(tip.x * U, tip.y * U, 5.2 * U, 0, Math.PI * 2);
        ink.ctx.fillStyle = "#0e6f58";
        ink.ctx.fill();
        ink.ctx.restore();
      }
      return;
    }
    for (let i = 0; i < done; i++) line(ink.ctx, strokes[i], LINE_WIDTH, PEN_COLOR);
    if (attempt) line(ink.ctx, attempt, LINE_WIDTH, ATTEMPT_COLOR, 0.9);
  };

  const stopDemo = (): void => {
    if (!demo) return;
    demo = null;
    cancelAnimationFrame(raf);
    paintGuide();
    paintInk();
  };

  const frame = (ts: number): void => {
    if (disposed) return;
    if (board.isConnected) attached = true;
    else if (attached) {
      dispose();
      return;
    }
    const dt = last ? Math.min(0.2, (ts - last) / 1000) : 0;
    last = ts;
    if (demo) {
      if (demo.pause > 0) {
        demo.pause -= dt;
      } else if (demo.stroke < total) {
        demo.dist += DEMO_SPEED * dt;
        if (demo.dist >= pathLength(strokes[demo.stroke])) {
          demo.stroke += 1;
          demo.dist = 0;
          demo.pause = demo.stroke >= total ? 1.0 : 0.3; // 寫完先停一下，讓小朋友看清楚
        }
      } else {
        demo = null;
        paintGuide();
        paintInk();
        onEvent({ type: "demo-end" });
        return;
      }
      paintInk();
      raf = requestAnimationFrame(frame);
    }
  };

  const startDemo = (): void => {
    if (disposed || total === 0) return;
    done = 0;
    attempt = null;
    board.classList.remove("done");
    demo = { stroke: 0, dist: 0, pause: 0.2 };
    last = 0;
    paintGuide();
    paintInk();
    onEvent({ type: "demo" });
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  };

  const dispose = (): void => {
    disposed = true;
    demo = null;
    cancelAnimationFrame(raf);
    window.clearTimeout(timer);
  };

  const point = (e: PointerEvent): Point => {
    const r = ink.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };

  ink.canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (demo) stopDemo();
    if (done >= total) return;
    try {
      ink.canvas.setPointerCapture(e.pointerId); // 手指滑出格子也繼續畫
    } catch {
      // 少數瀏覽器不支援，不影響描寫
    }
    attempt = [point(e)];
    paintInk();
  });
  ink.canvas.addEventListener("pointermove", (e) => {
    if (!attempt) return;
    attempt.push(point(e));
    paintInk();
  });
  const finish = (): void => {
    if (!attempt) return;
    const drawn = attempt;
    attempt = null;
    const score = scoreStroke(strokes[done], drawn);
    if (score.passed) {
      done += 1;
      paintGuide();
      paintInk();
      if (done >= total) board.classList.add("done");
      onEvent({ type: "stroke", index: done - 1, total, done: done >= total });
    } else {
      paintInk();
      board.classList.remove("shake");
      void board.offsetWidth; // 重新觸發抖動動畫
      board.classList.add("shake");
      onEvent({ type: "miss", index: done, reason: score.startOk ? "shape" : "direction" });
    }
  };
  ink.canvas.addEventListener("pointerup", finish);
  ink.canvas.addEventListener("pointercancel", finish);

  paintGuide();
  paintInk();
  onEvent({ type: "ready", total });
  if (options.autoDemo) {
    timer = window.setTimeout(startDemo, 500);
  }
  raf = 0;

  return {
    element: board,
    strokeCount: total,
    demo: startDemo,
    reset(): void {
      stopDemo();
      done = 0;
      attempt = null;
      board.classList.remove("done", "shake");
      paintGuide();
      paintInk();
      onEvent({ type: "reset" });
    },
    dispose,
  };
}
