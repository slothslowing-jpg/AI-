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

export type MouthStyle = "smile" | "open" | "grin";

export interface FaceSpec {
  skin: number;
  hair: number;
  eye: number;
  eyeSize: number;
  eyeGap: number;
  mouth: MouthStyle;
  freckles: boolean;
}

export const HEAD_R = 0.2;
// 臉部貼片涵蓋的範圍（弧度）：經度 ±LON/2、緯度從 THETA0 開始往下 THETA_LEN
const LON = 2.2;
const THETA0 = 0.85;
const THETA_LEN = 1.5;
const W = 880;
const H = 600;
const EYE_Y = -0.016;

// 頭的形狀：球形，下巴收窄一點，臉頰稍微飽滿。臉貼片也要套同樣的變形才會貼合。
export function deformHead(geo: SphereGeometry, grow = 0): void {
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = Math.max(0, -y / HEAD_R); // 0 在眼睛以上，1 在下巴
    const k = 1 - 0.17 * Math.pow(t, 1.5);
    x *= k;
    z *= 1 - 0.1 * Math.pow(t, 1.5);
    y *= 1 + 0.02 * t;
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

export function faceGeometry(): SphereGeometry {
  const g = new SphereGeometry(HEAD_R, 56, 40, Math.PI / 2 - LON / 2, LON, THETA0, THETA_LEN);
  deformHead(g, 0.0012);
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
  const [cx, cy] = toPixel(side * spec.eyeGap, EYE_Y);
  const rx = spec.eyeSize * 1.22 * K;
  const ry = spec.eyeSize * 1.62 * K * Math.max(0.0001, open);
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
  limbal.addColorStop(1, "rgba(15,5,12,0.42)");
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
  ctx.ellipse(cx, cy - ry * 0.04, rx * 0.4, ry * 0.5, 0, 0, Math.PI * 2);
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
  ctx.arc(cx + rx * 0.02, cy + ry * 0.66, rx * 0.065, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();

  // 上眼線：粗而深，往外側拉出一個翹起的眼尾
  ctx.strokeStyle = lashColor;
  ctx.fillStyle = lashColor;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = rx * 0.3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.02, ry * 1.02, 0, Math.PI * 1.04, Math.PI * 1.96);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + outer * rx * 0.86, cy - ry * 0.5);
  ctx.quadraticCurveTo(cx + outer * rx * 1.25, cy - ry * 0.52, cx + outer * rx * 1.5, cy - ry * 0.86);
  ctx.quadraticCurveTo(cx + outer * rx * 1.18, cy - ry * 0.62, cx + outer * rx * 0.74, cy - ry * 0.28);
  ctx.closePath();
  ctx.fill();
  // 上睫毛
  ctx.lineWidth = rx * 0.11;
  for (const f of [0.3, 0.5, 0.67, 0.81, 0.93]) {
    const ex = cx + outer * rx * f;
    const ey = cy - ry * Math.sqrt(Math.max(0, 1 - f * f)) * 1.02;
    const len = 0.2 + 0.2 * f; // 越靠眼尾越長
    ctx.lineWidth = rx * (0.065 + 0.04 * f);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.quadraticCurveTo(ex + outer * rx * len * 0.35, ey - ry * len * 0.9, ex + outer * rx * len * 1.1, ey - ry * len * 1.25);
    ctx.stroke();
  }
  // 雙眼皮的摺線：在上眼線上方一點，淡淡的細線
  ctx.strokeStyle = "rgba(125,72,72,0.5)";
  ctx.lineWidth = rx * 0.055;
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
}

function drawBrow(ctx: Ctx, spec: FaceSpec, side: number): void {
  const browY = EYE_Y + spec.eyeSize * 1.62 + 0.03;
  const half = spec.eyeSize * 1.15;
  const [x0, y0] = toPixel(side * (spec.eyeGap - half), browY - 0.004);
  const [x1, y1] = toPixel(side * spec.eyeGap, browY + 0.012);
  const [x2, y2] = toPixel(side * (spec.eyeGap + half * 1.05), browY - 0.002);
  ctx.strokeStyle = hexCss(darken(spec.hair, 0.3));
  ctx.globalAlpha = 0.85;
  ctx.lineCap = "round";
  // 眉毛用三段漸細的線畫：眉頭粗、眉尾細
  const segs: [number, number][] = [[0.0085, 0], [0.0065, 0.5], [0.004, 1]];
  for (let i = 0; i < segs.length; i++) {
    const t0 = i / segs.length;
    const t1 = (i + 1) / segs.length;
    const pt = (t: number): [number, number] => [
      (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * x1 + t * t * x2,
      (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * y1 + t * t * y2,
    ];
    const a = pt(t0);
    const b = pt(t1);
    ctx.lineWidth = segs[i][0] * K;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawBlush(ctx: Ctx, side: number): void {
  const [cx, cy] = toPixel(side * 0.122, -0.066);
  const r = 0.052 * K;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, "rgba(255,110,135,0.62)");
  g.addColorStop(0.6, "rgba(255,130,150,0.3)");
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
  const my = -0.095;
  const [cx, cy] = toPixel(0, my);
  const w = 0.026 * K;
  const lip = "#c1566a";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (spec.mouth === "smile") {
    // 上下唇：淡淡的粉色塊（下唇比較飽滿），加一點潤澤的反光
    const lipFill = ctx.createLinearGradient(0, cy - 0.004 * K, 0, cy + 0.02 * K);
    lipFill.addColorStop(0, "rgba(225,110,130,0.5)");
    lipFill.addColorStop(1, "rgba(245,150,165,0.35)");
    ctx.fillStyle = lipFill;
    ctx.beginPath();
    ctx.moveTo(cx - w, cy - 0.003 * K);
    ctx.quadraticCurveTo(cx, cy + 0.016 * K, cx + w, cy - 0.003 * K);
    ctx.quadraticCurveTo(cx + w * 0.7, cy + 0.024 * K, cx, cy + 0.025 * K);
    ctx.quadraticCurveTo(cx - w * 0.7, cy + 0.024 * K, cx - w, cy - 0.003 * K);
    ctx.fill();
    ctx.strokeStyle = lip;
    ctx.lineWidth = 0.0055 * K;
    ctx.beginPath();
    ctx.moveTo(cx - w, cy - 0.003 * K);
    ctx.quadraticCurveTo(cx, cy + 0.016 * K, cx + w, cy - 0.003 * K);
    ctx.stroke();
    // 嘴角小梨渦
    ctx.lineWidth = 0.003 * K;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * (w + 0.002 * K), cy - 0.0055 * K);
      ctx.lineTo(cx + s * (w + 0.007 * K), cy - 0.0095 * K);
      ctx.stroke();
    }
    // 下唇的反光
    ctx.fillStyle = "rgba(255,225,232,0.7)";
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.12, cy + 0.0125 * K, w * 0.38, 0.0032 * K, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 張開的笑：深紅的嘴、白牙、粉色舌頭
    const mw = spec.mouth === "grin" ? w * 1.2 : w * 0.95;
    const mh = spec.mouth === "grin" ? 0.02 * K : 0.026 * K;
    ctx.fillStyle = "#8f2e41";
    ctx.beginPath();
    ctx.moveTo(cx - mw, cy - 0.004 * K);
    ctx.quadraticCurveTo(cx, cy + 0.004 * K, cx + mw, cy - 0.004 * K);
    ctx.quadraticCurveTo(cx + mw * 0.8, cy + mh, cx, cy + mh * 1.05);
    ctx.quadraticCurveTo(cx - mw * 0.8, cy + mh, cx - mw, cy - 0.004 * K);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#ff8fa3";
    ctx.beginPath();
    ctx.ellipse(cx, cy + mh * 0.95, mw * 0.55, mh * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fffafa";
    ctx.fillRect(cx - mw, cy - 0.005 * K, mw * 2, 0.0065 * K);
    ctx.restore();
    ctx.strokeStyle = lip;
    ctx.lineWidth = 0.0038 * K;
    ctx.beginPath();
    ctx.moveTo(cx - mw, cy - 0.004 * K);
    ctx.quadraticCurveTo(cx, cy + 0.004 * K, cx + mw, cy - 0.004 * K);
    ctx.stroke();
  }
}

function drawNose(ctx: Ctx): void {
  const [cx, cy] = toPixel(0, -0.052);
  const g = ctx.createRadialGradient(cx, cy + 0.003 * K, 0, cx, cy + 0.003 * K, 0.012 * K);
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

const cache = new Map<string, FaceTextures>();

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

// 睜眼、半閉、閉眼三張臉；同一位公主共用（快取）。Node 裡沒有畫布時回傳 null。
export function faceTextures(spec: FaceSpec): FaceTextures | null {
  const key = JSON.stringify(spec);
  const hit = cache.get(key);
  if (hit) return hit;
  const open = paint(spec, 1);
  const half = paint(spec, 0.5);
  const closed = paint(spec, 0);
  if (!open || !half || !closed) return null;
  const t = { open, half, closed };
  cache.set(key, t);
  return t;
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
