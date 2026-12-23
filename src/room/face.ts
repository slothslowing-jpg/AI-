// 公主的臉：用 2D 畫布畫出五官（大眼睛、睫毛、眉毛、腮紅、小嘴），貼在頭部前面的球面片上。
// 這樣眼睛有層次的虹膜與高光，比用小球拼的五官精緻很多。只在瀏覽器執行（Node 測試裡沒有畫布，會略過）。
import {
  CanvasTexture,
  Color,
  MeshStandardMaterial,
  SRGBColorSpace,
  SphereGeometry,
  type Texture,
} from "three";
import { darken, makeCanvas } from "./kit.ts";
import { FACE_SHAPES, type FaceShape } from "./faceshape.ts";

export type MouthStyle = "smile" | "open" | "grin";

export interface FaceSpec {
  skin: number;
  hair: number;
  eye: number;
  eyeSize: number;
  eyeGap: number;
  mouth: MouthStyle;
  freckles: boolean;
  skullW?: number; // 頭的橫向寬度（臉型決定）；沒給就是鵝蛋臉的 0.86
}

export const HEAD_R = 0.2;
// 臉部貼片涵蓋的範圍（弧度）：經度 ±LON/2、緯度從 THETA0 開始往下 THETA_LEN
const LON = 2.2;
const THETA0 = 0.85;
const THETA_LEN = 1.5;
const W = 880;
const H = 600;
// 眼睛偏低、嘴巴小、臉頰圓：臉部下半部的「娃娃臉」比例才可愛
export const EYE_Y = -0.03;
// 頭的寬度、下巴的收法由臉型決定（faceshape.ts）；鵝蛋臉是預設。
const specSkullW = (spec: FaceSpec): number => spec.skullW ?? FACE_SHAPES.egg.skullW;
// 五官是畫在「圓球」座標上，頭收窄後會被一起壓扁；這裡把眼睛的寬度與位置補回來，眼睛才不會變成直長的橢圓。
// 眼距比原本略近、眼睛略小，眼睛離臉的邊緣才有空間。
export const EYE_GAP_SCALE = 0.93; // 眼距（實際）相對原本
const EYE_W_SCALE = 0.95; // 眼寬（實際）相對原本

// 頭的形狀：上半球保持圓（有頭髮遮著），從臉頰往下巴逐漸收窄、拉長，成為鵝蛋臉／瓜子臉，
// 下巴小而有輪廓，臉頰不鼓。臉貼片也要套同樣的變形才會貼合。
export function deformHead(geo: SphereGeometry, grow = 0, shape: FaceShape = FACE_SHAPES.egg): void {
  const { skullW, jawTaper, chinDrop } = shape;
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = Math.max(0, -y / HEAD_R); // 0 在眼睛以上，1 在下巴
    x *= skullW * (1 - jawTaper * Math.pow(t, 1.15)); // 上半部先整體收窄，越靠近下巴再收窄
    z *= 1 - 0.14 * Math.pow(t, 1.5); // 下巴不要往前凸成圓球
    y *= 1 + chinDrop * Math.pow(t, 1.1); // 臉型拉長，下巴往下延伸
    const len = Math.hypot(x, y, z);
    if (grow > 0 && len > 0) {
      x += (x / len) * grow;
      y += (y / len) * grow;
      z += (z / len) * grow;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
}

export function faceGeometry(shape: FaceShape = FACE_SHAPES.egg): SphereGeometry {
  const g = new SphereGeometry(HEAD_R, 56, 40, Math.PI / 2 - LON / 2, LON, THETA0, THETA_LEN);
  deformHead(g, 0.0012, shape);
  return g;
}

// 同色相、更亮更飽和（虹膜下緣的透光感，不會發灰）
function brighter(c: Color, dl: number): Color {
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return new Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.1 + 0.08), Math.min(0.72, hsl.l + dl));
}

const hexCss = (n: number | Color): string => `#${(n instanceof Color ? n : new Color(n)).getHexString()}`;

function toPixel(x: number, y: number): [number, number] {
  const theta = Math.acos(Math.max(-1, Math.min(1, y / HEAD_R)));
  const lon = Math.asin(Math.max(-1, Math.min(1, x / (HEAD_R * Math.sin(theta)))));
  return [W * (lon / LON + 0.5), H * ((theta - THETA0) / THETA_LEN)];
}
const K = W / (HEAD_R * LON); // 每 1 單位長度的像素數

type Ctx = CanvasRenderingContext2D;

function drawEye(ctx: Ctx, spec: FaceSpec, side: number, open: number): void {
  const [cx, cy] = toPixel((side * spec.eyeGap * EYE_GAP_SCALE) / specSkullW(spec), EYE_Y);
  const rx = (spec.eyeSize * 1.3 * K * EYE_W_SCALE) / specSkullW(spec);
  const ry = spec.eyeSize * 1.52 * K * Math.max(0.0001, open);
  const outer = side; // 外側（朝臉頰）的方向
  const lashColor = hexCss(darken(spec.hair, 0.55));

  if (open < 0.12) {
    // 閉眼：向下彎的弧線加外側的睫毛
    ctx.strokeStyle = lashColor;
    ctx.lineCap = "round";
    ctx.lineWidth = rx * 0.24;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.95, cy - ry * 0.0 - rx * 0.05);
    ctx.quadraticCurveTo(cx, cy + rx * 0.62, cx + rx * 0.95, cy - rx * 0.05);
    ctx.stroke();
    ctx.lineWidth = rx * 0.14;
    for (const [dx, dy] of [[1.0, -0.05], [1.12, 0.15], [0.9, 0.3]]) {
      ctx.beginPath();
      ctx.moveTo(cx + outer * rx * (dx - 0.1), cy + rx * (dy - 0.04));
      ctx.lineTo(cx + outer * rx * (dx + 0.32), cy + rx * (dy + 0.12));
      ctx.stroke();
    }
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // 眼白：只露出一點點，其餘被虹膜蓋住。上緣被眼皮遮住的地方略帶灰粉的陰影
  ctx.fillStyle = "#fffafa";
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  const lidShade = ctx.createLinearGradient(0, cy - ry, 0, cy - ry * 0.3);
  lidShade.addColorStop(0, "rgba(150,115,125,0.4)");
  lidShade.addColorStop(1, "rgba(150,115,125,0)");
  ctx.fillStyle = lidShade;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 0.7);

  // 虹膜：上深下淺的漸層
  const iris = new Color(spec.eye);
  const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  g.addColorStop(0, hexCss(darken(iris, 0.72)));
  g.addColorStop(0.45, hexCss(iris));
  g.addColorStop(1, hexCss(brighter(iris, 0.2)));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.01, rx * 0.99, ry * 1.0, 0, 0, Math.PI * 2);
  ctx.fill();

  // 虹膜紋路：從瞳孔往外的細放射線（一深一淺交錯），外緣再加一圈深色的邊，眼珠才有「球」的立體感
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.01, rx * 0.99, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  const fibers = 52;
  for (let i = 0; i < fibers; i++) {
    const a = (i / fibers) * Math.PI * 2 + (i % 3) * 0.05;
    const r0 = 0.4 + (i % 4) * 0.03;
    const r1 = 0.78 + (i % 5) * 0.045;
    ctx.strokeStyle = i % 2 ? "rgba(255,255,255,0.13)" : "rgba(0,0,0,0.16)";
    ctx.lineWidth = rx * (0.014 + (i % 3) * 0.006);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rx * r0, cy + Math.sin(a) * ry * r0);
    ctx.lineTo(cx + Math.cos(a) * rx * r1, cy + Math.sin(a) * ry * r1);
    ctx.stroke();
  }
  ctx.translate(cx, cy + ry * 0.01);
  ctx.scale(1, ry / rx);
  const limbal = ctx.createRadialGradient(0, 0, rx * 0.72, 0, 0, rx);
  limbal.addColorStop(0, "rgba(0,0,0,0)");
  limbal.addColorStop(1, "rgba(15,5,12,0.3)");
  ctx.fillStyle = limbal;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();

  // 下方的光暈
  const glow = ctx.createRadialGradient(cx, cy + ry * 0.55, 0, cx, cy + ry * 0.55, rx * 0.75);
  glow.addColorStop(0, "rgba(255,240,230,0.3)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - rx, cy, rx * 2, ry);

  // 瞳孔
  ctx.fillStyle = "rgba(20,10,16,0.96)";
  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.03, rx * 0.37, ry * 0.47, 0, 0, Math.PI * 2);
  ctx.fill();

  // 高光：一大一小加一點閃光
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.3, cy - ry * 0.36, rx * 0.3, ry * 0.26, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + rx * 0.34, cy + ry * 0.34, rx * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.arc(cx + rx * 0.02, cy + ry * 0.66, rx * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // 下緣一彎淡淡的水光，眼睛看起來水汪汪
  ctx.strokeStyle = "rgba(255,255,255,0.38)";
  ctx.lineWidth = rx * 0.07;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.8, ry * 0.8, 0, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
  ctx.restore();

  // 上眼線：粗而深，往外側拉出一個翹起的眼尾
  ctx.strokeStyle = lashColor;
  ctx.fillStyle = lashColor;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = rx * 0.17;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.02, ry * 1.02, 0, Math.PI * 1.04, Math.PI * 1.96);
  ctx.stroke();
  // 眼尾：小小的、圓潤的上揚，不是銳利的尖角
  ctx.beginPath();
  ctx.moveTo(cx + outer * rx * 0.88, cy - ry * 0.46);
  ctx.quadraticCurveTo(cx + outer * rx * 1.2, cy - ry * 0.5, cx + outer * rx * 1.34, cy - ry * 0.72);
  ctx.quadraticCurveTo(cx + outer * rx * 1.12, cy - ry * 0.58, cx + outer * rx * 0.78, cy - ry * 0.3);
  ctx.closePath();
  ctx.fill();
  // 上睫毛
  ctx.lineWidth = rx * 0.11;
  for (const f of [0.64, 0.82, 0.95]) {
    const ex = cx + outer * rx * f;
    const ey = cy - ry * Math.sqrt(Math.max(0, 1 - f * f)) * 1.02;
    const len = 0.13 + 0.12 * f; // 只在眼尾幾根，越靠眼尾越長
    ctx.lineWidth = rx * (0.05 + 0.035 * f);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.quadraticCurveTo(ex + outer * rx * len * 0.35, ey - ry * len * 0.9, ex + outer * rx * len * 1.1, ey - ry * len * 1.25);
    ctx.stroke();
  }
  // 雙眼皮的摺線：在上眼線上方一點，淡淡的細線
  ctx.strokeStyle = "rgba(125,72,72,0.34)";
  ctx.lineWidth = rx * 0.05;
  ctx.beginPath();
  ctx.ellipse(cx + outer * rx * 0.04, cy - ry * 0.1, rx * 1.02, ry * 1.2, 0, Math.PI * 1.14, Math.PI * 1.86);
  ctx.stroke();
  ctx.strokeStyle = lashColor;
  // 下眼線：淡淡的
  ctx.strokeStyle = "rgba(90,50,52,0.55)";
  ctx.lineWidth = rx * 0.07;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.98, ry * 0.99, 0, Math.PI * 0.12, Math.PI * 0.88);
  ctx.stroke();
  // 眼睛下方一抹粉粉的臥蠶，笑起來才甜
  const under = ctx.createRadialGradient(cx, cy + ry * 1.12, 0, cx, cy + ry * 1.12, rx * 0.95);
  under.addColorStop(0, "rgba(255,150,165,0.3)");
  under.addColorStop(1, "rgba(255,150,165,0)");
  ctx.fillStyle = under;
  ctx.fillRect(cx - rx, cy + ry * 0.9, rx * 2, ry * 0.9);
}

function drawBrow(ctx: Ctx, spec: FaceSpec, side: number): void {
  const browY = EYE_Y + spec.eyeSize * 1.52 + 0.03;
  const gap = (spec.eyeGap * EYE_GAP_SCALE) / specSkullW(spec);
  const half = (spec.eyeSize * 1.0 * EYE_W_SCALE) / specSkullW(spec);
  const [x0, y0] = toPixel(side * (gap - half), browY - 0.004);
  const [x1, y1] = toPixel(side * gap, browY + 0.012);
  const [x2, y2] = toPixel(side * (gap + half * 1.05), browY - 0.002);
  ctx.strokeStyle = hexCss(darken(spec.hair, 0.3));
  ctx.globalAlpha = 0.62;
  ctx.lineCap = "round";
  // 眉毛：一整塊由粗（眉頭）漸細到眉尾的弧形，一次填滿（分段畫半透明線會出現一顆一顆的珠子）
  const N = 16;
  const up: [number, number][] = [];
  const dn: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * x1 + t * t * x2;
    const py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * y1 + t * t * y2;
    const dx = 2 * (1 - t) * (x1 - x0) + 2 * t * (x2 - x1);
    const dy = 2 * (1 - t) * (y1 - y0) + 2 * t * (y2 - y1);
    const len = Math.hypot(dx, dy) || 1;
    const hw = ((0.0058 - 0.0034 * t * t) * K) / 2;
    up.push([px - (dy / len) * hw, py + (dx / len) * hw]);
    dn.push([px + (dy / len) * hw, py - (dx / len) * hw]);
  }
  ctx.fillStyle = hexCss(darken(spec.hair, 0.3));
  ctx.beginPath();
  ctx.moveTo(up[0][0], up[0][1]);
  for (const [x, y] of up) ctx.lineTo(x, y);
  for (let i = dn.length - 1; i >= 0; i--) ctx.lineTo(dn[i][0], dn[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawBlush(ctx: Ctx, side: number): void {
  const [cx, cy] = toPixel(side * 0.128, -0.086);
  const r = 0.06 * K;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, "rgba(255,105,135,0.58)");
  g.addColorStop(0.6, "rgba(255,130,150,0.28)");
  g.addColorStop(1, "rgba(255,140,160,0)");
  ctx.fillStyle = g;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.25, 0.78);
  ctx.translate(-cx, -cy);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // 腮紅上的小高光
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(cx - side * r * 0.1, cy - r * 0.18, r * 0.2, r * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawMouth(ctx: Ctx, spec: FaceSpec): void {
  const [cx, cy] = toPixel(0, -0.113);
  const lip = "#c85a73";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (spec.mouth === "smile") {
    // 小小的微笑：像一彎月牙，下唇是一小塊飽滿的粉色，兩端各一個小梨渦
    const w = 0.02 * K;
    const d = 0.016 * K;
    const body = ctx.createLinearGradient(0, cy, 0, cy + d);
    body.addColorStop(0, "rgba(232,105,128,0.92)");
    body.addColorStop(1, "rgba(250,150,168,0.9)");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(cx - w, cy);
    ctx.quadraticCurveTo(cx, cy + d * 1.55, cx + w, cy);
    ctx.quadraticCurveTo(cx, cy + d * 0.42, cx - w, cy);
    ctx.fill();
    ctx.strokeStyle = lip;
    ctx.lineWidth = 0.0026 * K;
    ctx.beginPath();
    ctx.moveTo(cx - w, cy);
    ctx.quadraticCurveTo(cx, cy + d * 0.42, cx + w, cy);
    ctx.stroke();
    ctx.lineWidth = 0.0024 * K;
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + sd * (w + 0.0015 * K), cy - 0.0008 * K);
      ctx.lineTo(cx + sd * (w + 0.005 * K), cy - 0.0045 * K);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,235,240,0.75)";
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.1, cy + d * 0.68, w * 0.32, 0.0026 * K, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 張開的笑（D 形）：深色的口腔、一排小白牙、粉嫩的舌頭
    const grin = spec.mouth === "grin";
    const mw = (grin ? 0.027 : 0.021) * K;
    const mh = (grin ? 0.016 : 0.021) * K;
    const top = cy - 0.002 * K;
    ctx.beginPath();
    ctx.moveTo(cx - mw, top);
    ctx.quadraticCurveTo(cx, top + 0.005 * K, cx + mw, top);
    ctx.bezierCurveTo(cx + mw * 0.92, top + mh * 1.25, cx - mw * 0.92, top + mh * 1.25, cx - mw, top);
    ctx.closePath();
    ctx.fillStyle = "#9d3449";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#ff97ab";
    ctx.beginPath();
    ctx.ellipse(cx, top + mh * 1.02, mw * 0.62, mh * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fffafa";
    ctx.fillRect(cx - mw * 0.78, top, mw * 1.56, 0.0055 * K);
    ctx.restore();
    ctx.strokeStyle = lip;
    ctx.lineWidth = 0.0028 * K;
    ctx.beginPath();
    ctx.moveTo(cx - mw, top);
    ctx.quadraticCurveTo(cx, top + 0.005 * K, cx + mw, top);
    ctx.bezierCurveTo(cx + mw * 0.92, top + mh * 1.25, cx - mw * 0.92, top + mh * 1.25, cx - mw, top);
    ctx.stroke();
  }
}

function drawNose(ctx: Ctx): void {
  const [cx, cy] = toPixel(0, -0.078);
  const g = ctx.createRadialGradient(cx, cy + 0.003 * K, 0, cx, cy + 0.003 * K, 0.0105 * K);
  g.addColorStop(0, "rgba(190,105,100,0.5)");
  g.addColorStop(1, "rgba(190,105,100,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 0.003 * K, 0.012 * K, 0.008 * K, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(cx - 0.001 * K, cy - 0.004 * K, 0.0035 * K, 0.0022 * K, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFreckles(ctx: Ctx): void {
  ctx.fillStyle = "rgba(170,95,70,0.55)";
  for (const side of [-1, 1]) {
    for (const [dx, dy] of [[0.095, -0.05], [0.115, -0.043], [0.105, -0.064], [0.13, -0.058]]) {
      const [x, y] = toPixel(side * dx, dy);
      ctx.beginPath();
      ctx.arc(x, y, 0.0032 * K, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export interface FaceTextures {
  open: Texture;
  half: Texture;
  closed: Texture;
}

// 五官貼圖（三張、各 880×600）很占顯示記憶體。三位原本的公主常駐；玩家搭配出來的臉用完（沒人在用）
// 就放進「閒置」清單，最多留 6 組，再多就把最舊的丟掉，不然小朋友一直換臉會越用越卡。
interface CacheEntry {
  tex: FaceTextures;
  refs: number;
}
const cache = new Map<string, CacheEntry>();
const IDLE_MAX = 6;

function disposeTextures(t: FaceTextures): void {
  t.open.dispose();
  t.half.dispose();
  t.closed.dispose();
}

function trimIdle(): void {
  const idle = [...cache.entries()].filter(([, e]) => e.refs === 0);
  for (let i = 0; i < idle.length - IDLE_MAX; i++) {
    disposeTextures(idle[i][1].tex);
    cache.delete(idle[i][0]);
  }
}

function paint(spec: FaceSpec, open: number): CanvasTexture | null {
  const canvas = makeCanvas(W, H);
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return null;
  ctx.clearRect(0, 0, W, H);
  for (const s of [-1, 1]) drawBlush(ctx, s);
  if (spec.freckles) drawFreckles(ctx);
  drawNose(ctx);
  drawMouth(ctx, spec);
  for (const s of [-1, 1]) {
    drawEye(ctx, spec, s, open);
    drawBrow(ctx, spec, s);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 睜眼、半閉、閉眼三張臉；相同的臉共用。用完要 releaseFaceTextures。Node 裡沒有畫布時回傳 null。
export function faceTextures(spec: FaceSpec): FaceTextures | null {
  const key = JSON.stringify(spec);
  const hit = cache.get(key);
  if (hit) {
    hit.refs++;
    cache.delete(key); // 放到最後面：最近用過的最晚被丟
    cache.set(key, hit);
    return hit.tex;
  }
  const open = paint(spec, 1);
  const half = paint(spec, 0.5);
  const closed = paint(spec, 0);
  if (!open || !half || !closed) return null;
  const tex = { open, half, closed };
  cache.set(key, { tex, refs: 1 });
  return tex;
}

export function releaseFaceTextures(tex: FaceTextures | null): void {
  if (!tex) return;
  for (const entry of cache.values()) {
    if (entry.tex === tex) {
      entry.refs = Math.max(0, entry.refs - 1);
      break;
    }
  }
  trimIdle();
}

// 貼在臉上的材質：用發光貼圖讓眼睛高光與腮紅在陰影裡也看得見。
export function faceMaterial(tex: Texture): MeshStandardMaterial {
  return new MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.32,
    transparent: true,
    roughness: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}
