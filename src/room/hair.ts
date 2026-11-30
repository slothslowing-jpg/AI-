// 髮型：用一個貼合頭型的髮殼，加上一束一束漸細的髮絲（瀏海、側邊髮束、後面的長髮、馬尾、辮子、捲髮…）。
// 髮束有方向性的髮絲紋理與亮面高光，看起來是真的「一把一把」的頭髮，不是一整塊色塊。
// 座標是頭部座標：頭的半徑 0.2，正面朝 +z，頭頂在 +y。
import {
  CanvasTexture,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type Texture,
} from "three";
import type { HairLook } from "../shop/catalog.ts";
import { glossy, lighten, makeCanvas, mesh, seeded, sphere, taperedTube } from "./kit.ts";

const TAU = Math.PI * 2;
const HAIR_R = 0.212;

// ---- 髮絲紋理（灰階，會和髮色相乘）----
let capTex: Texture | null | undefined;
let lockTex: Texture | null | undefined;

function strandTexture(withBand: boolean): Texture | null {
  const S = 1024;
  const c = makeCanvas(S, S);
  const ctx = c?.getContext("2d");
  if (!c || !ctx) return null;
  const rnd = seeded(withBand ? 11 : 23);
  ctx.fillStyle = "#f1eeec";
  ctx.fillRect(0, 0, S, S);
  // 一把一把的髮束：寬而柔的明暗條紋，讓大面積的頭髮有「束」的起伏
  for (let i = 0; i < 34; i++) {
    const x = rnd() * S;
    const w = 14 + rnd() * 34;
    const dark = rnd() < 0.55;
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    const col = dark ? "0,0,0" : "255,255,255";
    const al = dark ? 0.05 + rnd() * 0.07 : 0.06 + rnd() * 0.08;
    g.addColorStop(0, `rgba(${col},0)`);
    g.addColorStop(0.5, `rgba(${col},${al})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - w, 0, w * 2, S);
  }
  // 髮絲：細密、上下走向、深淺與粗細都不一樣的線（比以前密三倍，而且會輕輕彎）
  for (let i = 0; i < 900; i++) {
    const x = rnd() * S;
    const w = 0.7 + rnd() * 2.1;
    const v = 150 + Math.floor(rnd() * 105);
    ctx.strokeStyle = `rgba(${v},${v - 4},${v - 8},${0.16 + rnd() * 0.4})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const drift = (rnd() - 0.5) * 26;
    ctx.bezierCurveTo(x + drift, S * 0.33, x - drift * 0.8, S * 0.66, x + drift * 0.3, S);
    ctx.stroke();
  }
  // 幾根特別亮的髮絲（反光）
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S;
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + rnd() * 0.3})`;
    ctx.lineWidth = 0.8 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, rnd() * S * 0.3);
    ctx.bezierCurveTo(x + 6, S * 0.4, x - 6, S * 0.7, x + 2, S * (0.7 + rnd() * 0.3));
    ctx.stroke();
  }
  if (withBand) {
    // 頭頂一圈柔和的亮帶（天使環），邊緣再加一條很淡的第二圈
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0.0, "rgba(255,255,255,0)");
    g.addColorStop(0.12, "rgba(255,255,255,0)");
    g.addColorStop(0.2, "rgba(255,255,255,0.8)");
    g.addColorStop(0.28, "rgba(255,255,255,0)");
    g.addColorStop(0.6, "rgba(255,255,255,0)");
    g.addColorStop(0.64, "rgba(255,255,255,0.18)");
    g.addColorStop(0.68, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // 下緣略暗，像頭髮的內側陰影
    const d = ctx.createLinearGradient(0, S * 0.74, 0, S);
    d.addColorStop(0, "rgba(0,0,0,0)");
    d.addColorStop(1, "rgba(0,0,0,0.3)");
    ctx.fillStyle = d;
    ctx.fillRect(0, S * 0.74, S, S * 0.26);
  } else {
    // 髮束：根部較深、中段正常、髮尾通透變亮（像髮尾的光穿過去）
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, "rgba(0,0,0,0.3)");
    g.addColorStop(0.3, "rgba(0,0,0,0)");
    g.addColorStop(0.78, "rgba(255,255,255,0.14)");
    g.addColorStop(1, "rgba(255,255,255,0.34)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function hairMaterial(color: string, band: boolean): MeshPhysicalMaterial {
  if (capTex === undefined) capTex = strandTexture(true);
  if (lockTex === undefined) lockTex = strandTexture(false);
  const tex = band ? capTex : lockTex;
  const m = new MeshPhysicalMaterial({
    color,
    roughness: 0.34,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
    sheen: 0.35,
    sheenRoughness: 0.45,
    sheenColor: lighten(color, 0.35),
    anisotropy: 0.65,
    envMapIntensity: 0.85,
  });
  if (tex) {
    m.map = tex;
    m.bumpMap = tex; // 髮絲的細微凹凸：高光會沿著一根一根的髮絲斷開，不是一整片平滑的亮面
    m.bumpScale = 0.9;
  }
  return m;
}

// 頭部表面上的一個點：lon 0 在正前方、正值朝 +x；y 是高度；r 是離中心的距離。
function onHead(lon: number, y: number, r = HAIR_R): Vector3 {
  const rxz = Math.sqrt(Math.max(1e-4, r * r - y * y));
  return new Vector3(rxz * Math.sin(lon), y, rxz * Math.cos(lon));
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---- 髮殼：貼著頭、前面停在髮際線、兩側與後面可以拉到不同的高度 ----
interface CapOptions {
  side: number; // 耳朵一帶垂到哪個高度
  back: number; // 後腦
  front?: number; // 髮際線高度
  flare?: number; // 下擺往外張開的量（鮑伯頭）
  r?: number;
}

function capGeometry(o: CapOptions): SphereGeometry {
  const r = o.r ?? HAIR_R;
  const front = o.front ?? 0.128;
  const geo = new SphereGeometry(r, 72, 54, 0, TAU, 0, Math.PI * 0.82);
  const pos = geo.getAttribute("position");
  const nor = geo.getAttribute("normal");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.abs(Math.atan2(x, z)); // 0 前、π 後
    // 髮際線：前面略呈 M 形，過了太陽穴往下垂到耳邊，再延伸到後腦
    let bottom = front + 0.012 * Math.cos(a * 4.5) * (1 - smooth(0.4, 0.9, a));
    bottom += (o.side - front) * smooth(0.8, 1.45, a);
    bottom += (o.back - o.side) * smooth(1.6, 2.7, a);
    if (y < bottom) y = bottom;
    const rr = r + (o.flare ?? 0) * Math.max(0, -y) * 2.2;
    const rxz = Math.sqrt(Math.max(1e-5, rr * rr - y * y));
    const len = Math.hypot(x, z) || 1;
    pos.setXYZ(i, (x / len) * rxz, y, (z / len) * rxz);
    const n = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}

type Mats = { cap: MeshPhysicalMaterial; lock: MeshPhysicalMaterial };

function lock(
  g: Group,
  mat: MeshPhysicalMaterial,
  points: Vector3[],
  r0: number,
  rEnd: number,
  name: string,
  opts: { flat?: number; bulge?: number; radial?: number; segments?: number; root?: number } = {},
): Mesh {
  const bulge = opts.bulge ?? 0;
  const root = opts.root ?? 0; // >0：起端從髮殼裡慢慢長出來（起端變細），不會在髮殼表面露出切口
  const geo = taperedTube(
    points,
    (t) => {
      const base = r0 + (rEnd - r0) * Math.pow(t, 0.9) + bulge * Math.sin(Math.PI * t);
      // 末端像圓潤的筆尖，不是尖針
      const k = t > 0.84 ? (t - 0.84) / 0.16 : 0;
      const tip = Math.sqrt(Math.max(0.06, 1 - k * k));
      const grow = root > 0 ? 0.22 + 0.78 * smooth(0, root, t) : 1;
      return Math.max(0.002, base * tip * grow);
    },
    { radial: opts.radial ?? 8, segments: opts.segments ?? 22, flat: opts.flat ?? 0.8 },
  );
  const m = mesh(geo, mat, name);
  g.add(m);
  return m;
}

// ---- 瀏海：一排漸細的髮束，從頭頂蓋過額頭，髮尾往一邊飄 ----
function bangs(g: Group, mats: Mats, o: { sweep?: number; tipY?: number; count?: number; width?: number } = {}): void {
  // 兩層：外層是原本的一排髮束；內層略細、錯開半格、貼近頭皮，瀏海才有厚度與縫隙，不是單層的片
  bangLayer(g, mats, { ...o, inset: 0.007, phase: 0.5, widthK: 0.78, tipK: 0.012 });
  bangLayer(g, mats, o);
}

function bangLayer(
  g: Group,
  mats: Mats,
  o: { sweep?: number; tipY?: number; count?: number; width?: number; inset?: number; phase?: number; widthK?: number; tipK?: number },
): void {
  const sweep = o.sweep ?? 1;
  const inset = o.inset ?? 0;
  const phase = o.phase ?? 0;
  const tipY = o.tipY ?? 0.082;
  const n = o.count ?? 7;
  const w = (o.width ?? 0.052) * (o.widthK ?? 1);
  for (let i = 0; i < n; i++) {
    const u = Math.min(1, Math.max(0, (i + phase) / (n - 1))); // 0..1，從左到右
    const spread = -1.12 + u * 2.24;
    const edge = Math.abs(spread) / 1.12; // 越靠邊越長
    const tip = tipY + (o.tipK ?? 0) - 0.03 * edge * edge + 0.012 * Math.sin(i * 2.1 + phase * 3);
    const swing = sweep * (0.1 + 0.18 * (1 - edge * 0.4));
    const pts = [
      onHead(spread * 0.55, 0.205, 0.214 - inset),
      onHead(spread * 0.92, 0.152, 0.218 - inset),
      onHead(spread * 0.98 + swing * 0.7, 0.118, 0.222 - inset),
      onHead(spread * 0.98 + swing * 1.45, tip, 0.224 - inset),
    ];
    lock(g, mats.lock, pts, w, w * 0.5, "hairLock", { flat: 0.5, radial: 12, segments: 26, root: 0.16 });
  }
}

// ---- 側邊的髮束：框住臉頰往下垂 ----
function sideLocks(g: Group, mats: Mats, o: { len?: number; width?: number; inward?: number } = {}): void {
  const len = o.len ?? -0.2;
  const w = o.width ?? 0.04;
  const inward = o.inward ?? 0.0;
  for (const s of [-1, 1]) {
    for (const [dl, dw] of [[0, 1], [0.12, 0.7]]) {
      const pts = [
        onHead(s * (1.36 + dl * 0.5), 0.1, 0.216),
        onHead(s * (1.5 + dl * 0.4), -0.03, 0.226),
        onHead(s * (1.52 + dl * 0.4) - s * inward * 0.4, len * 0.55 - 0.02, 0.232),
        onHead(s * (1.45 + dl * 0.5) - s * inward, len, 0.228),
      ];
      lock(g, mats.lock, pts, w * dw, w * 0.45, "hairSide", { flat: 0.6, radial: 10 });
    }
  }
}

// ---- 髮圈（蓬蓬的圈圈）----
function scrunchie(g: Group, tieMat: MeshPhysicalMaterial, at: Vector3, r: number, rot = new Vector3()): void {
  const t = mesh(new TorusGeometry(r, r * 0.42, 10, 24), tieMat, "hairTie");
  t.position.copy(at);
  t.rotation.set(rot.x, rot.y, rot.z);
  g.add(t);
}

function bow(g: Group, tieMat: MeshPhysicalMaterial, at: Vector3, size: number, rotZ = 0): void {
  const b = new Group();
  b.name = "hairBow";
  b.position.copy(at);
  b.rotation.z = rotZ;
  for (const s of [-1, 1]) {
    const wing = sphere(size, tieMat, "hairBow", 1.35, 0.85, 0.5);
    wing.position.x = s * size * 1.15;
    wing.rotation.z = s * 0.35;
    b.add(wing);
  }
  b.add(sphere(size * 0.5, tieMat, "hairBow"));
  g.add(b);
}

// ---- 後面的長髮：一排一排的髮束，順著頭、頸、肩膀垂下 ----
function backLocks(g: Group, mats: Mats, o: { n: number; bottom: number; spread?: number; wave?: number; width?: number }): void {
  const spread = o.spread ?? 1;
  const wave = o.wave ?? 0.02;
  const w = o.width ?? 0.075;
  // 兩層：外層長、內層短而偏後，從側面看才有厚度，不會像一片板子
  for (const layer of [0, 1]) {
    const n = layer === 0 ? o.n : o.n - 1;
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1; // -1..1
      const au = Math.abs(u);
      const x = u * spread * (layer === 0 ? 0.19 : 0.17);
      const ph = i * 1.7 + layer * 0.9;
      const back = layer === 0 ? 0 : -0.045;
      const out = layer === 0 ? 0 : 0.012; // 末端往外翹一點
      const bottom = o.bottom + (layer === 0 ? 0 : 0.07) + 0.05 * Math.sin(ph * 1.3 + 0.4);
      const pts = [
        new Vector3(x * 0.9, 0.12, -0.11 * Math.sqrt(1 - 0.5 * au * au)),
        new Vector3(x * 0.95, 0.04, -0.16 * Math.sqrt(1 - 0.5 * au * au) - 0.03 + back * 0.5),
        new Vector3(x * 1.02, -0.1, -0.205 + 0.035 * au * au + back),
        new Vector3(x * 0.88 + wave * Math.sin(ph), -0.27, -0.158 + 0.02 * au + back),
        new Vector3(x * 0.76 + wave * 1.3 * Math.sin(ph + 1), -0.43, -0.122 + back * 0.8 - out),
        new Vector3(x * 0.72 + wave * 1.6 * Math.sin(ph + 2), bottom, -0.11 + 0.01 * Math.cos(ph) + back * 0.6 - out * 2),
      ];
      lock(g, mats.lock, pts, w * (layer === 0 ? 1 : 1.05), w * 0.6, "hairLong", { flat: 0.75, radial: 14, segments: 36, root: 0.3 });
    }
  }
}

// ---- 捲髮：螺旋的髮束 ----
function curl(g: Group, mat: MeshPhysicalMaterial, root: Vector3, dir: Vector3, len: number, r: number, turns: number): void {
  const pts: Vector3[] = [];
  const down = dir.clone().normalize();
  const side = new Vector3(0, 0, 1).cross(down).normalize();
  const fwd = down.clone().cross(side).normalize();
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = t * turns * TAU;
    const rad = r * (1 - 0.25 * t);
    pts.push(
      root
        .clone()
        .addScaledVector(down, t * len)
        .addScaledVector(side, Math.cos(a) * rad)
        .addScaledVector(fwd, Math.sin(a) * rad),
    );
  }
  lock(g, mat, pts, 0.026, 0.012, "hairCurl", { flat: 1, radial: 7, segments: 44 });
}

// 飄起來的幾根細細髮絲（頭頂與瀏海邊），讓輪廓不是一刀切的硬邊。很少、很細，不吃效能。
function flyaways(g: Group, mats: Mats, seed: number): void {
  const rnd = seeded(seed);
  for (let i = 0; i < 7; i++) {
    const lon = (rnd() - 0.5) * 2.6;
    const y = 0.13 + rnd() * 0.07;
    const root = onHead(lon, y, 0.21);
    const out = onHead(lon, y, 1).normalize();
    const len = 0.03 + rnd() * 0.035;
    const bend = (rnd() - 0.5) * 0.03;
    const side = new Vector3(Math.cos(lon), 0, -Math.sin(lon));
    const pts = [
      root,
      root.clone().addScaledVector(out, len * 0.45).addScaledVector(side, bend * 0.5),
      root.clone().addScaledVector(out, len * 0.85).addScaledVector(side, bend).add(new Vector3(0, -len * 0.25, 0)),
      root.clone().addScaledVector(out, len).addScaledVector(side, bend * 1.6).add(new Vector3(0, -len * 0.55, 0)),
    ];
    lock(g, mats.lock, pts, 0.0026, 0.0007, "hairFly", { flat: 1, radial: 4, segments: 10 });
  }
}

export function buildHair(look: HairLook): Group {
  const g = new Group();
  g.name = "hair";
  const mats: Mats = { cap: hairMaterial(look.color, true), lock: hairMaterial(look.color, false) };
  const tie = glossy(look.tie, 0.8, 0.3) as MeshPhysicalMaterial;

  const capOf = (o: CapOptions, name = "hairCap"): void => {
    g.add(mesh(capGeometry(o), mats.cap, name));
  };

  switch (look.shape) {
    case "long": {
      capOf({ side: -0.12, back: -0.1 });
      backLocks(g, mats, { n: 9, bottom: -0.64, wave: 0.022 });
      sideLocks(g, mats, { len: -0.34, width: 0.036, inward: 0.03 });
      bangs(g, mats, { sweep: 1 });
      break;
    }
    case "twin": {
      capOf({ side: -0.04, back: -0.05 });
      for (const s of [-1, 1]) {
        const root = new Vector3(s * 0.22, 0.02, -0.07);
        scrunchie(g, tie, root, 0.044, new Vector3(0, 0, s * 0.5 + Math.PI / 2));
        for (const [dx, dz, k] of [[0, 0, 1], [-0.028, -0.014, 0.85], [0.028, 0.0, 0.85]]) {
          const pts = [
            root.clone().add(new Vector3(0, 0.0, 0)),
            new Vector3(s * (0.27 + dx), -0.1, -0.08 + dz),
            new Vector3(s * (0.31 + dx), -0.28, -0.07 + dz),
            new Vector3(s * (0.29 + dx * 0.5), -0.44 * k - 0.05, -0.03 + dz),
          ];
          lock(g, mats.lock, pts, 0.052, 0.02, "hairTail", { flat: 1, bulge: 0.012 });
        }
        bow(g, tie, new Vector3(s * 0.235, 0.06, -0.03), 0.032, s * 0.5);
      }
      sideLocks(g, mats, { len: -0.22, width: 0.03 });
      bangs(g, mats, { sweep: -1, count: 9 });
      break;
    }
    case "bun": {
      capOf({ side: -0.05, back: -0.02 });
      const top = new Vector3(0, 0.3, -0.04);
      const bunMesh = mesh(new SphereGeometry(0.11, 28, 20), mats.cap, "hairBun");
      bunMesh.position.copy(top);
      g.add(bunMesh);
      // 髮包上的螺旋髮絲
      for (let k = 0; k < 3; k++) {
        const a0 = (k / 3) * TAU;
        const pts: Vector3[] = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          const a = a0 + t * 3.2;
          const rr = 0.113 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.15)));
          pts.push(top.clone().add(new Vector3(Math.cos(a) * rr, 0.1 - t * 0.2, Math.sin(a) * rr)));
        }
        lock(g, mats.lock, pts, 0.014, 0.006, "hairBunLock", { flat: 1, radial: 6, segments: 24 });
      }
      scrunchie(g, tie, new Vector3(0, 0.215, -0.04), 0.062);
      sideLocks(g, mats, { len: -0.18, width: 0.03 });
      bangs(g, mats, { sweep: 1, count: 9 });
      break;
    }
    case "bob": {
      capOf({ side: -0.12, back: -0.11, flare: 0.1 });
      // 下襬往內彎的髮束
      for (let i = 0; i < 12; i++) {
        const lon = Math.PI * 0.55 + (i / 11) * (TAU - Math.PI * 1.1);
        const pts = [onHead(lon, -0.02, 0.23), onHead(lon, -0.1, 0.255), onHead(lon, -0.17, 0.245), onHead(lon, -0.2, 0.225)];
        lock(g, mats.lock, pts, 0.04, 0.016, "hairBob", { flat: 0.75 });
      }
      sideLocks(g, mats, { len: -0.17, width: 0.036, inward: 0.03 });
      bangs(g, mats, { sweep: 0, tipY: 0.07, count: 9 });
      break;
    }
    case "ponytail": {
      capOf({ side: -0.04, back: 0.0 });
      const root = new Vector3(0, 0.1, -0.205);
      scrunchie(g, tie, root, 0.045, new Vector3(0.7, 0, 0));
      for (const [dx, k] of [[0, 1], [-0.03, 0.88], [0.03, 0.88]]) {
        const pts = [
          root.clone(),
          new Vector3(dx, 0.17, -0.31),
          new Vector3(dx * 1.4, 0.08, -0.43 - 0.02),
          new Vector3(dx * 1.7, -0.12 * k, -0.47),
          new Vector3(dx * 1.4, -0.34 * k, -0.4),
        ];
        lock(g, mats.lock, pts, 0.05, 0.016, "hairPony", { flat: 1, bulge: 0.014 });
      }
      sideLocks(g, mats, { len: -0.2, width: 0.03 });
      bangs(g, mats, { sweep: 1, count: 8 });
      break;
    }
    case "braid": {
      capOf({ side: -0.05, back: -0.04 });
      const n = 9;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const y = -0.04 - t * 0.55;
        const z = -0.2 + 0.05 * t;
        const r = 0.062 * (1 - 0.55 * t);
        const seg = sphere(r, mats.lock, "hairBraid", 1.05, 0.78, 0.95);
        seg.position.set(i % 2 ? 0.026 * (1 - t) : -0.026 * (1 - t), y, z);
        seg.rotation.z = i % 2 ? 0.55 : -0.55;
        g.add(seg);
      }
      scrunchie(g, tie, new Vector3(0, -0.6, -0.15), 0.03);
      sideLocks(g, mats, { len: -0.22, width: 0.03 });
      bangs(g, mats, { sweep: -1, count: 9 });
      break;
    }
    case "curly": {
      capOf({ side: -0.03, back: -0.02 });
      const rows: [number, number, number][] = [
        [0.0, 11, 0.3],
        [-0.05, 11, 0.36],
      ];
      for (const [y, n, len] of rows) {
        for (let i = 0; i < n; i++) {
          const lon = 0.95 + (i / (n - 1)) * (TAU - 1.9);
          const root = onHead(lon, y, 0.215);
          const out = new Vector3(Math.sin(lon), 0, Math.cos(lon)).multiplyScalar(0.3).add(new Vector3(0, -1, 0)).normalize();
          curl(g, mats.lock, root, out, len + 0.04 * Math.sin(i * 2.3), 0.032, 2.6);
        }
      }
      for (const s of [-1, 1]) {
        curl(g, mats.lock, onHead(s * 1.35, 0.05, 0.218), new Vector3(s * 0.3, -1, 0.2), 0.3, 0.03, 2.4);
      }
      bangs(g, mats, { sweep: 1, count: 9, tipY: 0.09 });
      break;
    }
    case "sidePony": {
      capOf({ side: -0.04, back: -0.04 });
      const root = new Vector3(0.235, 0.07, -0.02);
      scrunchie(g, tie, root, 0.04, new Vector3(0, 0, 1.2));
      for (const [dz, k] of [[0, 1], [-0.03, 0.9], [0.03, 0.9]]) {
        const pts = [
          root.clone(),
          new Vector3(0.33, -0.03, -0.04 + dz),
          new Vector3(0.37, -0.2 * k, -0.03 + dz),
          new Vector3(0.33, -0.38 * k, 0.0 + dz),
        ];
        lock(g, mats.lock, pts, 0.05, 0.018, "hairPony", { flat: 1, bulge: 0.012 });
      }
      bow(g, tie, new Vector3(0.2, 0.15, 0.06), 0.03, -0.5);
      sideLocks(g, mats, { len: -0.2, width: 0.03 });
      bangs(g, mats, { sweep: -1, count: 9 });
      break;
    }
    case "pixie": {
      capOf({ side: 0.02, back: -0.02 });
      // 後腦與耳邊俏皮翹起的短髮束
      for (let i = 0; i < 9; i++) {
        const lon = 1.2 + (i / 8) * (TAU - 2.4);
        const y = i % 2 ? -0.03 : 0.0;
        const pts = [onHead(lon, y + 0.04, 0.216), onHead(lon, y - 0.04, 0.236), onHead(lon + (i % 2 ? 0.2 : -0.2), y - 0.1, 0.25)];
        lock(g, mats.lock, pts, 0.034, 0.008, "hairTuft", { flat: 0.7 });
      }
      for (const s of [-1, 1]) {
        lock(g, mats.lock, [onHead(s * 1.4, 0.05, 0.216), onHead(s * 1.55, -0.04, 0.23), onHead(s * 1.5, -0.1, 0.236)], 0.03, 0.01, "hairTuft", { flat: 0.7 });
      }
      bangs(g, mats, { sweep: 1, count: 8, tipY: 0.1 });
      break;
    }
    case "twinBuns": {
      capOf({ side: -0.05, back: -0.02 });
      for (const s of [-1, 1]) {
        const at = new Vector3(s * 0.15, 0.255, -0.03);
        const bunMesh = mesh(new SphereGeometry(0.088, 24, 18), mats.cap, "hairBun");
        bunMesh.position.copy(at);
        g.add(bunMesh);
        for (let k = 0; k < 2; k++) {
          const a0 = k * Math.PI;
          const pts: Vector3[] = [];
          for (let i = 0; i <= 8; i++) {
            const t = i / 8;
            const a = a0 + t * 3;
            const rr = 0.09 * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.1)));
            pts.push(at.clone().add(new Vector3(Math.cos(a) * rr, 0.08 - t * 0.16, Math.sin(a) * rr)));
          }
          lock(g, mats.lock, pts, 0.012, 0.005, "hairBunLock", { flat: 1, radial: 6, segments: 20 });
        }
        scrunchie(g, tie, new Vector3(s * 0.15, 0.19, -0.03), 0.052, new Vector3(0, 0, s * 0.3));
      }
      sideLocks(g, mats, { len: -0.2, width: 0.03 });
      bangs(g, mats, { sweep: -1, count: 9 });
      break;
    }
  }
  flyaways(g, mats, 7);
  return g;
}
