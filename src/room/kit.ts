// 3D 小工具：材質、基本形狀、星星與愛心輪廓。不碰 DOM，所以可以在 Node 測試裡直接建立物件。
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Path,
  Shape,
  SphereGeometry,
  Vector2,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";

export type ColorInput = number | string;

export function glossy(color: ColorInput, clearcoat = 0.45, roughness = 0.45, side = false): MeshPhysicalMaterial {
  // 收藏手辦般的光澤表面
  const m = new MeshPhysicalMaterial({ color: new Color(color), roughness, clearcoat, clearcoatRoughness: 0.25 });
  if (side) m.side = DoubleSide;
  return m;
}

export function matte(color: ColorInput, roughness = 0.6, side = false): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(color), roughness });
  if (side) m.side = DoubleSide;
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
  const m = mesh(new SphereGeometry(r, 18, 14), mat, name);
  m.scale.set(sx, sy, sz);
  return m;
}

export function box(w: number, h: number, d: number, mat: Material, name?: string): Mesh {
  return mesh(new BoxGeometry(w, h, d), mat, name);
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
  mats.forEach((m) => m.dispose());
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
