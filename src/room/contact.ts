// 接觸陰影：東西與地板接觸的地方一圈柔柔的暗色（環境遮蔽的簡單做法）。
// 即時陰影只有一盞燈、看起來「浮在地上」；加了這一圈，家具、樹、公主才像是站在地上。
// 只需要幾片半透明的貼地面片，手機與平板也不吃力。只在瀏覽器執行（要畫 canvas）。
import { CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type Object3D } from "three";

export interface ContactOptions {
  blur?: number; // 往外柔化多少（世界單位）
  strength?: number; // 0～1，最暗的地方有多暗
  round?: boolean; // 圓角（樹、桌腳這類）
  y?: number; // 貼地高度
}

const PX_PER_UNIT = 40; // 貼圖解析度（每個世界單位幾個像素），陰影本來就軟，不用太高
const MAX_PX = 256;

const textures = new Map<string, CanvasTexture>();

// 灰階圖：白色＝有陰影。用 alphaMap 讀綠色色版，所以顏色可以另外上（偏玫瑰的深色，不是死黑）。
function shapeTexture(w: number, d: number, blur: number, round: boolean): CanvasTexture {
  const key = [w, d, blur, round].map((n) => (typeof n === "number" ? n.toFixed(2) : String(n))).join("|");
  const hit = textures.get(key);
  if (hit) return hit;

  const W = w + blur * 2;
  const D = d + blur * 2;
  const k = Math.min(PX_PER_UNIT, MAX_PX / Math.max(W, D));
  const c = document.createElement("canvas");
  c.width = Math.max(8, Math.ceil(W * k));
  c.height = Math.max(8, Math.ceil(D * k));
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, c.width, c.height);

  // 用 shadowBlur 把方塊的「影子」畫出來（Safari 也支援；ctx.filter 不行）：
  // 方塊本身畫在畫面外，只留下偏移過來的柔邊。
  const OFF = c.width + 64;
  ctx.shadowColor = "#fff";
  ctx.shadowBlur = blur * k * 1.1;
  ctx.shadowOffsetX = OFF;
  ctx.fillStyle = "#fff";
  const x = blur * k;
  const y = blur * k;
  const rw = w * k;
  const rh = d * k;
  const r = round ? Math.min(rw, rh) / 2 : Math.min(rw, rh) * 0.12;
  ctx.beginPath();
  ctx.moveTo(x - OFF + r, y);
  ctx.arcTo(x - OFF + rw, y, x - OFF + rw, y + rh, r);
  ctx.arcTo(x - OFF + rw, y + rh, x - OFF, y + rh, r);
  ctx.arcTo(x - OFF, y + rh, x - OFF, y, r);
  ctx.arcTo(x - OFF, y, x - OFF + rw, y, r);
  ctx.closePath();
  // 疊兩次讓中間更實、邊緣仍然柔
  ctx.fill();
  ctx.fill();

  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  textures.set(key, t);
  return t;
}

// 在 (cx, cz) 為中心、w × d 的腳印下面放一片接觸陰影。回傳的面片可直接 add 進場景或物件。
export function contactShadow(cx: number, cz: number, w: number, d: number, opts: ContactOptions = {}): Mesh {
  const blur = opts.blur ?? 0.2;
  const tex = shapeTexture(w, d, blur, opts.round ?? false);
  const mat = new MeshBasicMaterial({
    color: 0x7a3a58,
    alphaMap: tex,
    transparent: true,
    opacity: opts.strength ?? 0.3,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
  });
  const geo = new PlaneGeometry(w + blur * 2, d + blur * 2);
  geo.rotateX(-Math.PI / 2);
  const m = new Mesh(geo, mat);
  m.position.set(cx, opts.y ?? 0.012, cz);
  m.renderOrder = 2;
  m.name = "contact";
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

// 物件（已在原點、沒有旋轉）的腳印：用它的包圍盒底面做接觸陰影，貼在物件裡面，跟著它一起搬、一起丟。
export function contactUnder(obj: Object3D, box: { minX: number; maxX: number; minZ: number; maxZ: number }, opts: ContactOptions = {}): void {
  const w = box.maxX - box.minX;
  const d = box.maxZ - box.minZ;
  obj.add(contactShadow((box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2, w, d, opts));
}

export function disposeContactTextures(): void {
  for (const t of textures.values()) t.dispose();
  textures.clear();
}
