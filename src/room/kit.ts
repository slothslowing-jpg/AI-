// 3D 小工具：材質、基本形狀、星星與愛心輪廓。不碰 DOM，所以可以在 Node 測試裡直接建立物件。
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  Path,
  Quaternion,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type ColorInput = number | string | Color;

// 淺一點的同色系（布料邊緣的絨光、頭髮的亮部都用它）
export function lighten(color: ColorInput, amount: number): Color {
  return new Color(color).lerp(new Color(0xffffff), amount);
}
export function darken(color: ColorInput, amount: number): Color {
  return new Color(color).lerp(new Color(0x000000), amount);
}

export function glossy(color: ColorInput, clearcoat = 0.6, roughness = 0.35, side = false): MeshPhysicalMaterial {
  // 收藏手辦般的光澤表面：亮面清漆＋環境反射
  const m = new MeshPhysicalMaterial({ color: new Color(color), roughness, clearcoat, clearcoatRoughness: 0.12, envMapIntensity: 1.1 });
  if (side) m.side = DoubleSide;
  return m;
}

// 布料：霧面但有一圈柔和的絨光（sheen），看起來有布的質感。
export function matte(color: ColorInput, roughness = 0.62, side = false): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: new Color(color),
    roughness,
    sheen: 0.7,
    sheenRoughness: 0.55,
    sheenColor: lighten(color, 0.55),
  });
  if (side) m.side = DoubleSide;
  return m;
}

// 肌膚：柔和、帶一點暖色的邊緣光，像上了霧面漆的乙烯基手辦。
export function skinMaterial(color: ColorInput): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: new Color(color),
    roughness: 0.52,
    clearcoat: 0.18,
    clearcoatRoughness: 0.4,
    sheen: 1,
    sheenRoughness: 0.4,
    sheenColor: new Color(color).lerp(new Color(0xff8a8a), 0.45),
  });
}

// 建立 2D 畫布（只有瀏覽器有；Node 測試裡回傳 null，呼叫端要略過貼圖）。
export function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// ---- 布料凹凸貼圖：平織紋＋大塊不規則的起伏。只當 bumpMap 用，不改顏色。----
export type FabricKind = "weave" | "knit" | "tulle";
const fabricBase = new Map<FabricKind, CanvasTexture>();

const TAU_K = Math.PI * 2;
function fabricCanvas(kind: FabricKind): HTMLCanvasElement | null {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c?.getContext("2d");
  if (!c || !ctx) return null;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, S, S);
  // 取亂數要可重現，貼圖每次長一樣
  let seed = kind === "weave" ? 11 : kind === "knit" ? 23 : 37;
  const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  // 大塊起伏：像布料被輕輕拉扯的柔和波紋
  for (let i = 0; i < 46; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 18 + rnd() * 40;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const v = rnd() < 0.5 ? 255 : 0;
    g.addColorStop(0, `rgba(${v},${v},${v},0.16)`);
    g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (kind === "weave") {
    // 平織：經緯線一上一下，每格 8px
    const n = 8;
    for (let j = 0; j < S / n; j++) {
      for (let i = 0; i < S / n; i++) {
        const horiz = (i + j) % 2 === 0;
        const gr = horiz ? ctx.createLinearGradient(0, j * n, 0, (j + 1) * n) : ctx.createLinearGradient(i * n, 0, (i + 1) * n, 0);
        gr.addColorStop(0, "rgba(0,0,0,0.5)");
        gr.addColorStop(0.5, "rgba(255,255,255,0.55)");
        gr.addColorStop(1, "rgba(0,0,0,0.5)");
        ctx.fillStyle = gr;
        ctx.fillRect(i * n, j * n, n, n);
      }
    }
  } else if (kind === "knit") {
    // 針織：一排排小 V
    const w = 10;
    const h = 12;
    for (let j = 0; j < S / h; j++) {
      for (let i = 0; i < S / w; i++) {
        const x = i * w + (j % 2 ? w / 2 : 0);
        const y = j * h;
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w / 2, y + h * 0.8);
        ctx.lineTo(x + w, y);
        ctx.stroke();
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + 1.5, y + 2.5);
        ctx.lineTo(x + w / 2, y + h * 0.8 + 2);
        ctx.lineTo(x + w - 1.5, y + 2.5);
        ctx.stroke();
      }
    }
  } else {
    // 薄紗：細密的六角網眼
    const w = 12;
    const h = 10.4;
    for (let j = -1; j < S / h + 1; j++) {
      for (let i = -1; i < S / w + 1; i++) {
        const x = i * w + (j % 2 ? w / 2 : 0);
        const y = j * h;
        ctx.strokeStyle = "rgba(255,255,255,0.75)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU_K + Math.PI / 6;
          const px = x + Math.cos(a) * w * 0.5;
          const py = y + Math.sin(a) * w * 0.5;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }
  return c;
}
// 回傳一張可重複鋪的凹凸貼圖；每次呼叫都是新的 clone（各自的重複次數），底圖共用。Node 測試裡回傳 null。
export function fabricBump(kind: FabricKind, repeatX: number, repeatY = repeatX): CanvasTexture | null {
  let base = fabricBase.get(kind);
  if (!base) {
    const c = fabricCanvas(kind);
    if (!c) return null;
    base = new CanvasTexture(c);
    base.wrapS = base.wrapT = RepeatWrapping;
    base.anisotropy = 4;
    fabricBase.set(kind, base);
  }
  const t = base.clone();
  t.needsUpdate = true;
  t.repeat.set(repeatX, repeatY);
  return t;
}

// 把凹凸貼圖掛到材質上；沒有畫布（Node）就保持原樣。
export function withFabric<T extends MeshPhysicalMaterial>(m: T, kind: FabricKind, repeatX: number, repeatY = repeatX, scale = 0.6): T {
  const t = fabricBump(kind, repeatX, repeatY);
  if (t) {
    m.bumpMap = t;
    m.bumpScale = scale;
  }
  return m;
}

export function mesh(geo: BufferGeometry, mat: Material, name?: string): Mesh {
  const m = new Mesh(geo, mat);
  if (name) m.name = name;
  return m;
}

// 把物件放到指定位置後回傳，方便串著寫。
export function put<T extends Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

export function sphere(r: number, mat: Material, name?: string, sx = 1, sy = 1, sz = 1): Mesh {
  // 小球不需要那麼多面：依大小決定細緻度，三角面數省下來給手機
  const [ws, hs] = r < 0.025 ? [10, 7] : r < 0.06 ? [16, 11] : [24, 16];
  const m = mesh(new SphereGeometry(r, ws, hs), mat, name);
  m.scale.set(sx, sy, sz);
  return m;
}

export function box(w: number, h: number, d: number, mat: Material, name?: string): Mesh {
  return mesh(new BoxGeometry(w, h, d), mat, name);
}

// 圓角方塊：家具與房間的稜角都磨圓，才有「玩具／手辦」的質感。太薄的板子（< 3 公分）維持直角。
export function rbox(w: number, h: number, d: number, mat: Material, name?: string, radius?: number): Mesh {
  const small = Math.min(w, h, d);
  if (small < 0.03) return box(w, h, d, mat, name);
  const r = Math.min(radius ?? 0.03, small * 0.45);
  return mesh(new RoundedBoxGeometry(w, h, d, small > 0.09 ? 3 : 2, r), mat, name);
}

export function cyl(rTop: number, rBottom: number, h: number, mat: Material, segments = 20, name?: string): Mesh {
  return mesh(new CylinderGeometry(rTop, rBottom, h, segments), mat, name);
}

// 輪廓取樣成點。
function sample(shape: Shape, n = 16): Vector2[] {
  return shape.getPoints(n);
}

// 把點圍繞中心縮放，做出鏡框的內孔。
function scalePoints(pts: Vector2[], k: number): Vector2[] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return pts.map((p) => new Vector2(cx + (p.x - cx) * k, cy + (p.y - cy) * k));
}

export function starShape(R: number, r = R * 0.45, points = 5): Shape {
  const pts: Vector2[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const rad = i % 2 === 0 ? R : r;
    pts.push(new Vector2(Math.cos(a) * rad, Math.sin(a) * rad));
  }
  return new Shape(pts);
}

export function heartShape(size: number): Shape {
  const pts: Vector2[] = [];
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push(new Vector2((x / 17) * size, ((y + 2) / 17) * size));
  }
  return new Shape(pts);
}

export function ellipseShape(rx: number, ry: number): Shape {
  const s = new Shape();
  s.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false, 0);
  return s;
}

export function roundedRect(w: number, h: number, r: number): Shape {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// 立體的平板形狀（星星、愛心等），厚度 depth，中心在原點，正面朝 +z。
export function flat(shape: Shape, depth: number, mat: Material, name?: string): Mesh {
  const geo = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 });
  geo.translate(0, 0, -depth / 2);
  return mesh(geo, mat, name);
}

// 有孔的框（鏡框）：外輪廓 shape，內孔是縮小 k 倍的同形狀。
export function frameOf(shape: Shape, k: number, depth: number, mat: Material, name?: string): Mesh {
  const outer = sample(shape);
  const framed = new Shape(outer);
  framed.holes.push(new Path(scalePoints(outer, k)));
  return flat(framed, depth, mat, name);
}

export function lensOf(shape: Shape, k: number, mat: Material, name?: string): Mesh {
  const lens = new Shape(scalePoints(sample(shape), k));
  return flat(lens, 0.004, mat, name);
}

// 圓頭的旋轉體：肢體、脖子、手指。長度 len（含兩端圓頭），中心在原點，往 y 軸延伸；
// 兩端半徑 rBottom／rTop，bulge 是在 at（0 在底、1 在頂）附近鼓起的量（小腿肚、二頭肌）。
export function limbGeometry(len: number, rBottom: number, rTop: number, bulge = 0, at = 0.4, segments = 24): LatheGeometry {
  const pts: Vector2[] = [];
  const bodyLen = Math.max(0.0001, len - rBottom - rTop);
  const base = -len / 2;
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    pts.push(new Vector2(Math.sin(a) * rBottom, base + rBottom - Math.cos(a) * rBottom));
  }
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    const r = rBottom + (rTop - rBottom) * t + bulge * Math.exp(-(((t - at) / 0.28) ** 2));
    pts.push(new Vector2(r, base + rBottom + bodyLen * t));
  }
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    pts.push(new Vector2(Math.cos(a) * rTop, len / 2 - rTop + Math.sin(a) * rTop));
  }
  return new LatheGeometry(pts, segments);
}

// 沿著一條曲線、粗細漸變的管子（頭髮髮束、辮子、緞帶）。radius(t) 的 t 從 0（起點）到 1（尾端）；
// flat < 1 會壓成扁的髮片。
export function taperedTube(
  points: Vector3[],
  radius: (t: number) => number,
  opts: { radial?: number; segments?: number; flat?: number } = {},
): BufferGeometry {
  const radial = opts.radial ?? 8;
  const segs = opts.segments ?? 20;
  const flatK = opts.flat ?? 1;
  const curve = new CatmullRomCurve3(points, false, "catmullrom", 0.5);
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    const r = radius(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a) * flatK;
      pos.push(p.x + r * (c * n.x + s * b.x), p.y + r * (c * n.y + s * b.y), p.z + r * (c * n.z + s * b.z));
      uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function clearGroup(g: Group): void {
  for (const child of [...g.children]) {
    g.remove(child);
    disposeTree(child);
  }
}

export function disposeTree(root: Object3D): void {
  const mats = new Set<Material>();
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      const m = o.material as Material | Material[];
      (Array.isArray(m) ? m : [m]).forEach((x) => mats.add(x));
    }
  });
  mats.forEach(disposeMaterial);
}

// 釋放材質與它帶的貼圖（布料凹凸圖每件衣服各有一份 clone）。
export function disposeMaterial(m: Material): void {
  (m as MeshPhysicalMaterial).bumpMap?.dispose();
  m.dispose();
}

export function shadowAll(root: Object3D, receive = false): void {
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = true;
      if (receive) o.receiveShadow = true;
    }
  });
}

// 簡單的可重現亂數（賣場縮圖與寵物動作要穩定，不能每次不一樣）。
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 旋轉體（LatheGeometry）接縫處的頂點是重複的，變形後重算法線會留下一條縫；把兩側法線平均起來。
export function smoothLathe(geo: LatheGeometry, pointCount: number, segments: number): void {
  geo.computeVertexNormals();
  const n = geo.getAttribute("normal");
  for (let j = 0; j < pointCount; j++) {
    const a = j;
    const b = segments * pointCount + j;
    const x = n.getX(a) + n.getX(b);
    const y = n.getY(a) + n.getY(b);
    const z = n.getZ(a) + n.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l);
    n.setXYZ(b, x / l, y / l, z / l);
  }
  n.needsUpdate = true;
}

// 沿著水平圓周排 n 個相同的小零件（蕾絲花邊、珍珠、鈕釦），合併成單一網格，只花一次繪製。
// 零件的 +Z 朝外；tilt 讓它往外傾斜（例如花邊微微翹起）。
export function ringOf(
  part: BufferGeometry,
  n: number,
  radius: number,
  y: number,
  mat: Material,
  name: string,
  opts: { squashZ?: number; tilt?: number; phase?: number; radial?: (angle: number) => number } = {},
): Mesh {
  const { squashZ = 1, tilt = 0, phase = 0, radial } = opts;
  const parts: BufferGeometry[] = [];
  const m = new Matrix4();
  const q = new Quaternion();
  const qt = new Quaternion();
  const axisY = new Vector3(0, 1, 0);
  const axisX = new Vector3(1, 0, 0);
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2;
    q.setFromAxisAngle(axisY, a);
    qt.setFromAxisAngle(axisX, tilt);
    q.multiply(qt);
    const rk = radial ? radial(a) : 1;
    m.compose(new Vector3(Math.sin(a) * radius * rk, y, Math.cos(a) * radius * rk * squashZ), q, new Vector3(1, 1, 1));
    parts.push(part.clone().applyMatrix4(m));
  }
  const merged = mergeGeometries(parts, false) ?? new BufferGeometry();
  parts.forEach((g) => g.dispose());
  return mesh(merged, mat, name);
}

// 鞋身：把單位球依長、寬、高與鞋頭收窄變形。原點在腳踝正下方，鞋頭朝 +Z，底面是平的。
// len 是腳長、width 是半寬、height 是腳踝處高度，toe 是鞋頭高度比（越小越扁）。
export function shoeGeometry(len: number, width: number, height: number, toe = 0.5, toeNarrow = 0.3): SphereGeometry {
  const g = new SphereGeometry(1, 36, 24);
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (z + 1) / 2; // 0 腳跟 → 1 鞋頭
    // 把球的兩端撐鈍一點（超橢圓），鞋頭才圓、腳跟才不尖
    const rho = Math.sqrt(Math.max(1e-6, 1 - z * z));
    const blunt = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(z), 3))) / rho;
    const w0 = blunt;
    const w = w0 * width * (1 - toeNarrow * t * t) * (0.86 + 0.14 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.1)));
    const h = height * (1 - (1 - toe) * t * t) * w0;
    // 底面削平，上緣保持圓潤
    y = y < 0 ? y * 0.36 : y;
    const nx = nor.getX(i) / w;
    const ny = nor.getY(i) / (y < 0 ? h * 0.36 : h);
    const nz = nor.getZ(i) / (len / 2);
    const l = Math.hypot(nx, ny, nz) || 1;
    pos.setXYZ(i, x * w, y * h, z * (len / 2));
    nor.setXYZ(i, nx / l, ny / l, nz / l);
  }
  pos.needsUpdate = true;
  nor.needsUpdate = true;
  return g;
}
