// 描注音：大格子裡淡淡的注音符號，小朋友用手指或滑鼠沿著描。
import { maskFromAlpha, scoreTrace, type TraceScore } from "./learning/trace.ts";

const SIZE = 600; // 畫布內部解析度
const MASK = 150; // 判斷像不像時縮小到這個大小，算起來比較快
const PEN = SIZE * 0.075;
const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';

export interface TraceBoard {
  element: HTMLElement;
  clear(): void;
}

function newCanvas(dim: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  return { canvas, ctx };
}

// 把符號放在畫布正中央（用實際筆畫範圍置中，不是字框）。
function placeGlyph(ctx: CanvasRenderingContext2D, text: string, dim: number): { x: number; y: number } {
  ctx.font = `500 ${Math.round(dim * 0.74)}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(text);
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  return {
    x: dim / 2 - w / 2 + m.actualBoundingBoxLeft,
    y: dim / 2 - h / 2 + m.actualBoundingBoxAscent,
  };
}

function drawGrid(ctx: CanvasRenderingContext2D): void {
  // 米字格：幫小朋友抓位置。
  ctx.save();
  ctx.strokeStyle = "#ffd3e0";
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(SIZE / 2, 0);
  ctx.lineTo(SIZE / 2, SIZE);
  ctx.moveTo(0, SIZE / 2);
  ctx.lineTo(SIZE, SIZE / 2);
  ctx.moveTo(0, 0);
  ctx.lineTo(SIZE, SIZE);
  ctx.moveTo(SIZE, 0);
  ctx.lineTo(0, SIZE);
  ctx.stroke();
  ctx.restore();
}

function drawGuide(ctx: CanvasRenderingContext2D, text: string): void {
  ctx.clearRect(0, 0, SIZE, SIZE);
  drawGrid(ctx);
  const { x, y } = placeGlyph(ctx, text, SIZE);
  ctx.fillStyle = "#ffe9f0";
  ctx.fillText(text, x, y);
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#ff8fb1";
  ctx.lineJoin = "round";
  ctx.strokeText(text, x, y);
  ctx.restore();
}

// 符號本身的遮罩，以及加粗一個筆寬後的遮罩。
function glyphMasks(text: string): { glyph: Uint8Array; near: Uint8Array } {
  const { ctx } = newCanvas(MASK);
  const { x, y } = placeGlyph(ctx, text, MASK);
  ctx.fillStyle = "#000";
  ctx.fillText(text, x, y);
  const glyph = maskFromAlpha(ctx.getImageData(0, 0, MASK, MASK).data, 100);
  ctx.strokeStyle = "#000";
  ctx.lineJoin = "round";
  ctx.lineWidth = PEN * (MASK / SIZE);
  ctx.strokeText(text, x, y);
  const near = maskFromAlpha(ctx.getImageData(0, 0, MASK, MASK).data, 100);
  return { glyph, near };
}

// onScore：每畫完一筆就回報一次；按清除時回報 null。
export function createTraceBoard(text: string, onScore: (score: TraceScore | null) => void): TraceBoard {
  const board = document.createElement("div");
  board.className = "trace-board";

  const guide = newCanvas(SIZE);
  const pen = newCanvas(SIZE);
  pen.canvas.className = "trace-pen";
  pen.canvas.setAttribute("aria-label", `描「${text}」`);
  board.append(guide.canvas, pen.canvas);
  drawGuide(guide.ctx, text);

  pen.ctx.strokeStyle = "#ff5d8f";
  pen.ctx.fillStyle = "#ff5d8f";
  pen.ctx.lineWidth = PEN;
  pen.ctx.lineCap = "round";
  pen.ctx.lineJoin = "round";

  let masks: { glyph: Uint8Array; near: Uint8Array } | null = null;
  const evaluate = (): void => {
    masks ??= glyphMasks(text);
    const small = newCanvas(MASK);
    small.ctx.drawImage(pen.canvas, 0, 0, MASK, MASK);
    const penMask = maskFromAlpha(small.ctx.getImageData(0, 0, MASK, MASK).data, 60);
    onScore(scoreTrace(masks.glyph, masks.near, penMask));
  };

  const point = (e: PointerEvent): { x: number; y: number } => {
    const r = pen.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE };
  };

  let last: { x: number; y: number } | null = null;
  pen.canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    try {
      pen.canvas.setPointerCapture(e.pointerId); // 手指滑出格子也繼續畫
    } catch {
      // 少數瀏覽器不支援，不影響描寫
    }
    last = point(e);
    pen.ctx.beginPath();
    pen.ctx.arc(last.x, last.y, PEN / 2, 0, Math.PI * 2);
    pen.ctx.fill();
  });
  pen.canvas.addEventListener("pointermove", (e) => {
    if (!last) return;
    const p = point(e);
    pen.ctx.beginPath();
    pen.ctx.moveTo(last.x, last.y);
    pen.ctx.lineTo(p.x, p.y);
    pen.ctx.stroke();
    last = p;
  });
  const end = (): void => {
    if (!last) return;
    last = null;
    evaluate();
  };
  pen.canvas.addEventListener("pointerup", end);
  pen.canvas.addEventListener("pointercancel", end);

  return {
    element: board,
    clear() {
      pen.ctx.clearRect(0, 0, SIZE, SIZE);
      last = null;
      onScore(null);
    },
  };
}
