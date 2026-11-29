// 公主的穿搭零件：髮型、眼鏡、上衣、褲子／裙子、鞋子、首飾。每個函式依 look 參數建立一組 3D 物件。
// 座標都是「所屬部位」的區域座標：頭髮／眼鏡／頭飾／耳環在頭部座標，上衣／下身／項鍊在身體（骨盆）座標，
// 袖子與戒指在手臂座標，褲管在大腿與膝蓋座標，鞋子在膝蓋座標。
import {
  CapsuleGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from "three";
import type {
  GlassesLook,
  HairLook,
  JewelryLook,
  ShoesLook,
  SkirtLook,
  TopLook,
  PantsLook,
  Pattern,
} from "../shop/catalog.ts";
import { PANTS_COVER } from "../shop/catalog.ts";
import {
  box,
  cyl,
  ellipseShape,
  flat,
  frameOf,
  glossy,
  heartShape,
  lensOf,
  matte,
  mesh,
  put,
  roundedRect,
  sphere,
  starShape,
  type ColorInput,
} from "./kit.ts";

const TAU = Math.PI * 2;

// 水平圓環（軸朝上）。torso 是前後壓扁的，所以圓環也要壓扁才貼得上。
function ring(radius: number, tube: number, y: number, mat: Material, name: string, squash = 0.8): Group {
  const g = new Group();
  g.scale.set(1, 1, squash);
  const t = mesh(new TorusGeometry(radius, tube, 8, 32), mat, name);
  t.rotation.x = Math.PI / 2;
  g.add(t);
  g.position.y = y;
  return g;
}

// ====================================================================
// 髮型（頭部座標，頭的半徑 0.2）
// ====================================================================
export function buildHair(look: HairLook): Group {
  const g = new Group();
  g.name = "hair";
  const hair = glossy(look.color, 0.7, 0.35, true);
  const tie = glossy(look.tie, 0.8, 0.3);

  const cap = mesh(new SphereGeometry(0.215, 28, 16, 0, TAU, 0, 1.2), hair, "hairCap");
  cap.position.y = 0.01;
  g.add(cap);

  // 後腦的髮殼：thetaLength 越大，頭髮蓋得越低
  const shell = (thetaLength: number, radius = 0.222, name = "hairBack"): Mesh => {
    const m = mesh(new SphereGeometry(radius, 28, 18, 2.4, TAU - 1.6, 0, thetaLength), hair, name);
    m.position.set(0, 0, -0.005);
    return m;
  };

  switch (look.shape) {
    case "long": {
      g.add(shell(1.95));
      const panel = mesh(new CapsuleGeometry(0.15, 0.42, 8, 16), hair, "hairLong");
      panel.scale.set(1, 1, 0.55);
      panel.position.set(0, -0.31, -0.13);
      g.add(panel);
      break;
    }
    case "twin": {
      g.add(shell(1.95));
      for (const side of [-1, 1]) {
        const tail = mesh(new CapsuleGeometry(0.06, 0.3, 8, 12), hair, "hairTail");
        tail.position.set(side * 0.25, -0.2, -0.04);
        tail.rotation.z = side * 0.18;
        const knot = mesh(new SphereGeometry(0.05, 12, 10), tie, "hairTie");
        knot.position.set(side * 0.22, 0.0, -0.03);
        g.add(tail, knot);
      }
      break;
    }
    case "bun": {
      g.add(shell(1.95));
      const bun = mesh(new SphereGeometry(0.095, 18, 14), hair, "hairBun");
      bun.position.set(0, 0.25, -0.03);
      const band = mesh(new TorusGeometry(0.06, 0.012, 6, 16), tie, "bunBand");
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.2, -0.03);
      g.add(bun, band);
      break;
    }
    case "bob": {
      const s = mesh(new SphereGeometry(0.238, 28, 18, 2.4, TAU - 1.6, 0.2, 1.95), hair, "hairBob");
      s.position.set(0, -0.02, -0.005);
      const fringe = mesh(new SphereGeometry(0.221, 20, 10, 0.95, 1.25, 0.8, 0.55), hair, "hairFringe");
      fringe.position.y = 0.01;
      g.add(s, fringe);
      break;
    }
    case "ponytail": {
      g.add(shell(1.95));
      const tail = mesh(new CapsuleGeometry(0.058, 0.3, 8, 12), hair, "hairPony");
      tail.position.set(0, -0.0, -0.3);
      tail.rotation.x = 0.55;
      const knot = mesh(new SphereGeometry(0.05, 12, 10), tie, "hairTie");
      knot.position.set(0, 0.15, -0.2);
      g.add(tail, knot);
      break;
    }
    case "braid": {
      g.add(shell(1.95));
      for (let i = 0; i < 6; i++) {
        const seg = sphere(0.062 - i * 0.004, hair, "hairBraid", 1, 0.95, 1);
        seg.position.set(i % 2 ? 0.022 : -0.022, -0.12 - i * 0.075, -0.19 - i * 0.008);
        g.add(seg);
      }
      const end = mesh(new SphereGeometry(0.032, 12, 10), tie, "hairTie");
      end.position.set(0, -0.58, -0.24);
      g.add(end);
      break;
    }
    case "curly": {
      g.add(shell(1.5));
      const rings = [
        { y: 0.06, r: 0.205, n: 9, s: 0.066 },
        { y: -0.07, r: 0.22, n: 9, s: 0.07 },
        { y: -0.2, r: 0.2, n: 8, s: 0.068 },
      ];
      for (const row of rings) {
        for (let i = 0; i < row.n; i++) {
          const a = 2.7 + (i / (row.n - 1)) * (TAU - 2.2); // 避開正面
          const c = sphere(row.s, hair, "hairCurl");
          c.position.set(Math.cos(a) * row.r, row.y, Math.sin(a) * row.r);
          g.add(c);
        }
      }
      break;
    }
    case "sidePony": {
      g.add(shell(1.95));
      const tail = mesh(new CapsuleGeometry(0.058, 0.3, 8, 12), hair, "hairPony");
      tail.position.set(0.26, -0.08, -0.02);
      tail.rotation.z = -0.28;
      const knot = mesh(new SphereGeometry(0.05, 12, 10), tie, "hairTie");
      knot.position.set(0.2, 0.09, -0.01);
      const bowL = sphere(0.04, tie, "hairBow", 1.4, 0.8, 0.6);
      bowL.position.set(0.17, 0.15, 0.04);
      g.add(tail, knot, bowL);
      break;
    }
    case "pixie": {
      g.add(shell(1.6, 0.225));
      for (const side of [-1, 1]) {
        const tuft = sphere(0.05, hair, "hairTuft", 0.9, 1.3, 0.9);
        tuft.position.set(side * 0.2, -0.04, 0.0);
        g.add(tuft);
      }
      const fringe = mesh(new SphereGeometry(0.222, 20, 10, 0.7, 1.7, 0.7, 0.7), hair, "hairFringe");
      fringe.position.y = 0.01;
      g.add(fringe);
      break;
    }
    case "twinBuns": {
      g.add(shell(1.95));
      for (const side of [-1, 1]) {
        const bun = mesh(new SphereGeometry(0.082, 16, 12), hair, "hairBun");
        bun.position.set(side * 0.15, 0.2, -0.03);
        const band = mesh(new TorusGeometry(0.052, 0.011, 6, 14), tie, "bunBand");
        band.rotation.x = Math.PI / 2;
        band.rotation.z = side * 0.3;
        band.position.set(side * 0.14, 0.16, -0.03);
        g.add(bun, band);
      }
      break;
    }
  }
  return g;
}

// ====================================================================
// 眼鏡
// ====================================================================
function lensOutline(shape: GlassesLook["shape"]): Shape {
  switch (shape) {
    case "round":
      return ellipseShape(0.058, 0.058);
    case "oval":
      return ellipseShape(0.066, 0.05);
    case "square":
      return roundedRect(0.118, 0.095, 0.018);
    case "sun":
      return roundedRect(0.134, 0.1, 0.034);
    case "heart":
      return heartShape(0.062);
    case "star":
      return starShape(0.075, 0.036);
    case "cat": {
      const s = new Shape();
      s.moveTo(-0.06, -0.04);
      s.lineTo(0.05, -0.046);
      s.quadraticCurveTo(0.088, -0.04, 0.082, 0.055);
      s.quadraticCurveTo(0.02, 0.03, -0.056, 0.034);
      s.quadraticCurveTo(-0.078, 0.0, -0.06, -0.04);
      return s;
    }
  }
}

export function buildGlasses(look: GlassesLook, eyeGap: number): Group {
  const g = new Group();
  g.name = "glasses";
  const frameMat = glossy(look.frame, 0.8, 0.3, true);
  const lensMat = new MeshStandardMaterial({
    color: look.lens,
    transparent: true,
    opacity: look.lensOpacity,
    roughness: 0.1,
    side: DoubleSide,
  });
  const outline = lensOutline(look.shape);
  for (const side of [-1, 1]) {
    const rim = frameOf(outline, 0.8, 0.014, frameMat, "glassesFrame");
    const lens = lensOf(outline, 0.8, lensMat, "glassesLens");
    for (const m of [rim, lens]) {
      m.position.set(side * eyeGap, 0, 0.204);
      if (side < 0) m.scale.x = -1; // 左右鏡片鏡射，貓眼的上翹才會朝外
    }
    g.add(rim, lens);
    // 鏡腳：從鏡框外側往後繞到頭的側面
    const x0 = side * (eyeGap + 0.07);
    const x1 = side * 0.2;
    const dx = x1 - x0;
    const dz = -0.2;
    const arm = box(0.008, 0.008, Math.hypot(dx, dz), frameMat, "glassesArm");
    arm.position.set((x0 + x1) / 2, 0.005, 0.204 + dz / 2);
    arm.rotation.y = Math.atan2(dx, dz);
    g.add(arm);
  }
  g.add(put(box(Math.max(0.01, eyeGap * 2 - 0.12), 0.009, 0.009, frameMat, "glassesBridge"), 0, 0.012, 0.206));
  return g;
}

// ====================================================================
// 上衣（身體座標）。軀幹一律用衣服的顏色，胸口不會露出皮膚。
// ====================================================================
const TORSO_R = 0.13;
const TORSO_Y = 0.27;
const TORSO_HALF = 0.15;
function torsoRadius(y: number): number {
  const d = Math.abs(y - TORSO_Y);
  if (d <= TORSO_HALF) return TORSO_R;
  return Math.sqrt(Math.max(0, TORSO_R * TORSO_R - (d - TORSO_HALF) ** 2));
}

// 在軀幹表面撒花紋：條紋是一圈圈的環，圓點與星星貼在前後兩面。
function decorateTorso(g: Group, pattern: Pattern, color: ColorInput): void {
  if (pattern === "none") return;
  const mat = matte(color, 0.6);
  if (pattern === "stripe") {
    for (const y of [0.14, 0.22, 0.3, 0.38, 0.46]) {
      g.add(ring(torsoRadius(y) + 0.003, 0.0105, y, mat, "pattern"));
    }
    return;
  }
  const rows = [0.17, 0.29, 0.41];
  rows.forEach((y, ri) => {
    const r = torsoRadius(y) + 0.004;
    const angles = ri % 2 ? [-0.9, 0, 0.9] : [-1.35, -0.45, 0.45, 1.35];
    for (const base of [0, Math.PI]) {
      for (const a0 of angles) {
        const a = a0 + base;
        const spot = pattern === "dots" ? sphere(0.017, mat, "pattern", 1, 1, 0.35) : flat(starShape(0.03), 0.006, mat, "pattern");
        spot.position.set(Math.sin(a) * r, y, Math.cos(a) * r * 0.8);
        spot.rotation.y = a;
        g.add(spot);
      }
    }
  });
}

function sleeveFor(look: TopLook): Group[] {
  const main = matte(look.color, 0.55);
  const trim = matte(look.trim, 0.55);
  const out: Group[] = [];
  for (let i = 0; i < 2; i++) {
    const s = new Group();
    s.name = "sleeves";
    const joint = (r: number, sy = 1): void => {
      s.add(sphere(r, main, "sleeve", 1, sy, 1));
    };
    const tube = (rTop: number, rBot: number, len: number, y0: number): void => {
      s.add(put(cyl(rTop, rBot, len, main, 16, "sleeveTube"), 0, y0 - len / 2, 0));
    };
    const cuff = (y: number, r: number): void => {
      const t = mesh(new TorusGeometry(r, 0.0085, 6, 18), trim, "cuff");
      t.rotation.x = Math.PI / 2;
      t.position.y = y;
      s.add(t);
    };
    switch (look.style) {
      case "dress":
        joint(0.065);
        break;
      case "tee":
        joint(0.062);
        tube(0.05, 0.052, 0.1, -0.01);
        cuff(-0.105, 0.052);
        break;
      case "tank":
        break;
      case "long":
        joint(0.06);
        tube(0.046, 0.044, 0.36, -0.01);
        cuff(-0.365, 0.046);
        break;
      case "puff":
        s.add(put(sphere(0.088, main, "sleeve", 1, 1.05, 1), 0, -0.04, 0));
        cuff(-0.115, 0.047);
        break;
      case "hoodie":
        joint(0.062);
        tube(0.05, 0.046, 0.36, -0.01);
        cuff(-0.365, 0.047);
        break;
      case "cardigan":
        joint(0.062);
        tube(0.048, 0.046, 0.3, -0.01);
        cuff(-0.305, 0.048);
        break;
      case "blouse":
        joint(0.07);
        tube(0.055, 0.05, 0.1, -0.02);
        cuff(-0.115, 0.052);
        break;
      case "ruffle": {
        const fl = mesh(new CylinderGeometry(0.055, 0.092, 0.09, 18, 1, true), new MeshStandardMaterial({ color: look.color, roughness: 0.55, side: DoubleSide }), "sleeve");
        fl.position.y = -0.045;
        s.add(fl);
        cuff(-0.09, 0.092);
        break;
      }
    }
    out.push(s);
  }
  return out;
}

export function buildTop(look: TopLook): { body: Group; arms: [Group, Group] } {
  const body = new Group();
  body.name = "top";
  const main = matte(look.color, 0.55);
  const trim = matte(look.trim, 0.55);

  const torso = mesh(new CapsuleGeometry(TORSO_R, 0.3, 8, 18), main, "torso");
  torso.position.y = TORSO_Y;
  torso.scale.set(1, 1, 0.8);
  body.add(torso);
  decorateTorso(body, look.pattern, look.patternColor);

  switch (look.style) {
    case "dress":
      body.add(ring(0.128, 0.02, 0.08, glossy(look.trim, 0.8, 0.3), "sash", 1));
      break;
    case "tee":
      body.add(ring(0.07, 0.012, 0.535, trim, "collar"));
      break;
    case "tank":
      for (const side of [-1, 1]) {
        const strap = box(0.04, 0.05, 0.012, trim, "strap");
        strap.position.set(side * 0.095, 0.545, 0.0);
        strap.rotation.z = side * -0.35;
        body.add(strap);
      }
      break;
    case "long":
      body.add(ring(0.07, 0.012, 0.535, trim, "collar"));
      break;
    case "puff":
      body.add(ring(0.075, 0.014, 0.535, trim, "collar"));
      break;
    case "hoodie": {
      const hood = sphere(0.105, main, "hood", 1.15, 0.8, 0.75);
      hood.position.set(0, 0.575, -0.075);
      body.add(hood);
      const pocket = put(box(0.17, 0.07, 0.02, trim, "pocket"), 0, 0.12, 0.103);
      body.add(pocket);
      for (const side of [-1, 1]) {
        const cord = put(cyl(0.004, 0.004, 0.11, trim, 6, "cord"), side * 0.03, 0.46, 0.098);
        body.add(cord);
      }
      break;
    }
    case "cardigan": {
      body.add(put(box(0.06, 0.4, 0.01, matte(0xffffff, 0.6), "placket"), 0, 0.28, 0.106));
      for (const y of [0.15, 0.27, 0.39]) body.add(put(sphere(0.012, trim, "button"), 0, y, 0.114));
      break;
    }
    case "blouse": {
      for (const side of [-1, 1]) {
        const collar = box(0.065, 0.018, 0.05, main, "collar");
        collar.position.set(side * 0.04, 0.54, 0.07);
        collar.rotation.z = side * 0.45;
        collar.rotation.x = 0.25;
        body.add(collar);
        const wing = sphere(0.026, trim, "bow", 1.5, 0.9, 0.6);
        wing.position.set(side * 0.026, 0.5, 0.1);
        wing.rotation.z = side * 0.2;
        body.add(wing);
      }
      body.add(put(sphere(0.015, trim, "bow"), 0, 0.5, 0.104));
      break;
    }
    case "ruffle":
      body.add(ring(0.145, 0.022, 0.4, trim, "frill"));
      body.add(ring(0.145, 0.022, 0.3, trim, "frill"));
      break;
  }

  const [l, r] = sleeveFor(look);
  return { body, arms: [l, r] };
}

// ====================================================================
// 褲子（含短褲）
// ====================================================================
export interface BottomParts {
  body: Group; // 髖部、裙子（身體座標）
  skirt: Group | null; // 裙子本身，會跟著大腿動作傾斜
  thighs: [Group, Group]; // 大腿座標
  shins: [Group, Group]; // 膝蓋座標
}

export function buildPants(look: PantsLook): BottomParts {
  const body = new Group();
  body.name = "bottom";
  const main = matte(look.color, 0.6);
  const trim = matte(look.trim, 0.6);
  const pat = matte(look.patternColor, 0.6);
  const cover = PANTS_COVER[look.length];

  // 髖部：把軀幹下緣與兩條腿接起來，不露出皮膚
  body.add(put(sphere(0.125, main, "hips", 1.1, 0.72, 0.85), 0, 0.0, 0));
  body.add(ring(0.127, 0.014, 0.07, trim, "waistband"));

  const thighs: Group[] = [];
  const shins: Group[] = [];
  for (const side of [-1, 1]) {
    const thigh = new Group();
    thigh.name = "pantsThigh";
    const shin = new Group();
    shin.name = "pantsShin";
    const thighLen = Math.min(cover, 0.43);

    if (look.length === "bloomers") {
      thigh.add(put(sphere(0.082, main, "pantsLeg", 1, 1.15, 1), 0, -0.06, 0));
      const cuff = mesh(new TorusGeometry(0.056, 0.011, 6, 18), trim, "cuff");
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -thighLen + 0.004;
      thigh.add(cuff);
    } else {
      const h = thighLen + 0.03;
      thigh.add(put(cyl(0.064, 0.06, h, main, 18, "pantsLeg"), 0, 0.03 - h / 2, 0));
      const cuff = mesh(new TorusGeometry(0.06, 0.009, 6, 18), trim, cover > 0.43 ? "seam" : "cuff");
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -thighLen;
      if (cover <= 0.43) thigh.add(cuff);
    }

    if (cover > 0.43) {
      const len = cover - 0.43;
      shin.add(put(sphere(0.058, main, "pantsKnee"), 0, 0, 0));
      shin.add(put(cyl(0.052, 0.05, len + 0.03, main, 18, "pantsLeg"), 0, 0.03 - (len + 0.03) / 2, 0));
      const cuff = mesh(new TorusGeometry(0.05, 0.009, 6, 18), trim, "cuff");
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -len;
      shin.add(cuff);
    }

    // 花紋：條紋是腿外側的一條線，圓點與星星貼在大腿前面
    const span = cover > 0.43 ? 0.43 : thighLen;
    if (look.pattern === "stripe") {
      const strip = box(0.01, span, 0.045, pat, "pattern");
      strip.position.set(side * 0.062, -span / 2 + 0.01, 0);
      thigh.add(strip);
      if (cover > 0.43) {
        const strip2 = box(0.01, cover - 0.43, 0.04, pat, "pattern");
        strip2.position.set(side * 0.05, -(cover - 0.43) / 2, 0);
        shin.add(strip2);
      }
    } else if (look.pattern !== "none") {
      const ys = [-0.07, -0.17, -0.27, -0.37].filter((y) => y > -span + 0.04);
      for (const y of ys) {
        const spot = look.pattern === "dots" ? sphere(0.015, pat, "pattern", 1, 1, 0.35) : flat(starShape(0.026), 0.006, pat, "pattern");
        spot.position.set(0, y, 0.066);
        thigh.add(spot);
      }
    }
    thighs.push(thigh);
    shins.push(shin);
  }
  return { body, skirt: null, thighs: thighs as [Group, Group], shins: shins as [Group, Group] };
}

// ====================================================================
// 裙子
// ====================================================================
const SKIRT_PROFILE: Record<SkirtLook["shape"], [number, number][]> = {
  aline: [[0.14, 0], [0.34, -0.5]],
  mini: [[0.14, 0], [0.25, -0.26]],
  long: [[0.14, 0], [0.31, -0.78]],
  pleated: [[0.14, 0], [0.31, -0.38]],
  ruffle: [[0.14, 0], [0.27, -0.4]],
  balloon: [[0.14, 0], [0.21, -0.08], [0.27, -0.2], [0.26, -0.3], [0.19, -0.36]],
  tutu: [[0.14, 0], [0.3, -0.3]],
};

function radiusAt(profile: [number, number][], y: number): number {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1];
    const [r1, y1] = profile[i];
    if (y <= y0 && y >= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return profile[profile.length - 1][0];
}

export function buildSkirt(look: SkirtLook): BottomParts {
  const body = new Group();
  body.name = "bottom";
  const skirt = new Group();
  skirt.name = "skirt";
  skirt.position.y = 0.07;
  const profile = SKIRT_PROFILE[look.shape];
  const bottom = profile[profile.length - 1];
  const pts = profile.map(([r, y]) => new Vector2(r, y));
  const pleated = look.shape === "pleated";
  const mat = new MeshStandardMaterial({ color: look.color, roughness: 0.6, side: DoubleSide, flatShading: pleated });
  const trim = glossy(look.trim, 0.8, 0.3);
  const pat = matte(look.patternColor, 0.6);

  const addCone = (points: Vector2[], segments: number, m: Material, name: string): Mesh => {
    const geo = new LatheGeometry(points, segments);
    if (pleated) {
      const pos = geo.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const depth = Math.min(1, -pos.getY(i) / 0.38);
        const k = 1 + 0.07 * Math.cos(Math.atan2(z, x) * 12) * depth;
        pos.setX(i, x * k);
        pos.setZ(i, z * k);
      }
      geo.computeVertexNormals();
    }
    const m2 = mesh(geo, m, name);
    skirt.add(m2);
    return m2;
  };

  if (look.shape === "tutu") {
    // 三層蓬蓬紗：越下面越長越寬
    const layers: [number, number][] = [
      [0.32, -0.24],
      [0.37, -0.3],
      [0.42, -0.36],
    ];
    layers.forEach(([r, y], i) => {
      const layerMat = new MeshStandardMaterial({ color: look.color, roughness: 0.75, side: DoubleSide, transparent: true, opacity: 0.95 - i * 0.05 });
      addCone([new Vector2(0.14, -0.01 * i), new Vector2(r, y)], 28, layerMat, "skirtCone");
    });
  } else {
    addCone(pts, pleated ? 36 : 28, mat, "skirtCone");
  }

  // 腰帶
  const waist = mesh(new TorusGeometry(0.14, 0.014, 6, 28), trim, "waistband");
  waist.rotation.x = Math.PI / 2;
  skirt.add(waist);

  // 下襬
  const hemR = look.shape === "tutu" ? 0.42 : bottom[0];
  const hemY = look.shape === "tutu" ? -0.36 : bottom[1];
  if (look.shape === "ruffle") {
    for (const [y, extra] of [[-0.25, 0.01], [-0.4, 0.02]] as const) {
      const r = radiusAt(profile, y) + extra;
      const t = mesh(new TorusGeometry(r, 0.03, 8, 30), mat, "frill");
      t.rotation.x = Math.PI / 2;
      t.position.y = y;
      skirt.add(t);
    }
    const hem = mesh(new TorusGeometry(hemR + 0.02, 0.012, 6, 30), trim, "hem");
    hem.rotation.x = Math.PI / 2;
    hem.position.y = hemY - 0.03;
    skirt.add(hem);
  } else if (look.shape !== "tutu") {
    const hem = mesh(new TorusGeometry(hemR, 0.012, 6, 32), trim, "hem");
    hem.rotation.x = Math.PI / 2;
    hem.position.y = hemY;
    skirt.add(hem);
  }

  // 花紋
  const height = look.shape === "tutu" ? 0.3 : -bottom[1];
  if (look.pattern === "stripe") {
    for (const f of [0.2, 0.4, 0.6, 0.8]) {
      const y = -height * f;
      const r = (look.shape === "tutu" ? 0.14 + (0.3 - 0.14) * f : radiusAt(profile, y)) + 0.004;
      const t = mesh(new TorusGeometry(r, 0.008, 6, 36), pat, "pattern");
      t.rotation.x = Math.PI / 2;
      t.position.y = y;
      skirt.add(t);
    }
  } else if (look.pattern !== "none") {
    [0.3, 0.62].forEach((f, row) => {
      const y = -height * f;
      const r = (look.shape === "tutu" ? 0.14 + (0.3 - 0.14) * f : radiusAt(profile, y)) + 0.008;
      const n = row === 0 ? 8 : 11;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + row * 0.3;
        const spot = look.pattern === "dots" ? sphere(0.02, pat, "pattern", 1, 1, 0.35) : flat(starShape(0.036), 0.006, pat, "pattern");
        spot.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        spot.rotation.y = Math.PI / 2 - a;
        spot.rotation.x = -0.25;
        skirt.add(spot);
      }
    });
  }

  body.add(skirt);
  const empty = (): [Group, Group] => [new Group(), new Group()];
  return { body, skirt, thighs: empty(), shins: empty() };
}

// ====================================================================
// 鞋子（膝蓋座標，原點在腳踝）。鞋頭、鞋口、鞋底、鞋跟都因類型不同。
// ====================================================================
export function buildShoes(look: ShoesLook, skin: ColorInput): [Group, Group] {
  const out: Group[] = [];
  for (let i = 0; i < 2; i++) {
    const g = new Group();
    g.name = "shoes";
    g.position.y = -0.43;
    const upper = glossy(look.color, 0.6, 0.4);
    const sole = matte(look.sole, 0.7);
    const trim = glossy(look.trim, 0.7, 0.35);
    const skinMat = glossy(skin, 0.3, 0.5);

    const foot = (sy: number, sz: number, y = 0, z = 0.04, r = 0.06, mat: Material = upper, name = "shoe"): Mesh => {
      const m = sphere(r, mat, name, 1, sy, sz);
      m.position.set(0, y, z);
      return m;
    };
    const soleOf = (y = -0.02, sy = 0.2, sz = 1.6, sx = 1.06): Mesh => {
      const m = sphere(0.06, sole, "sole", sx, sy, sz);
      m.position.set(0, y, 0.04);
      return m;
    };
    const strap = (z = 0.04, r = 0.052): Mesh => {
      const t = mesh(new TorusGeometry(r, 0.0075, 6, 16, Math.PI), trim, "strap");
      t.position.set(0, -0.012, z);
      t.scale.set(1, 0.6, 1);
      return t;
    };
    const shaft = (height: number, rTop: number, rBot: number): void => {
      g.add(put(cyl(rTop, rBot, height, upper, 18, "shaft"), 0, height / 2 - 0.005, 0));
      const cuff = mesh(new TorusGeometry(rTop, 0.0085, 6, 18), trim, "cuff");
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = height - 0.005;
      g.add(cuff);
    };

    switch (look.type) {
      case "flat":
        g.add(foot(0.55, 1.55), soleOf(), strap());
        break;
      case "sneaker":
        g.add(foot(0.75, 1.55), soleOf(-0.026, 0.3, 1.62, 1.1));
        g.add(put(sphere(0.052, sole, "toeCap", 1.0, 0.7, 0.8), 0, -0.004, 0.092));
        g.add(put(sphere(0.045, upper, "collar", 1, 0.55, 1), 0, 0.022, -0.005));
        for (const z of [0.02, 0.05, 0.08]) g.add(put(box(0.07, 0.006, 0.008, trim, "lace"), 0, 0.03 - (z - 0.02) * 0.1, z));
        break;
      case "ankleBoot":
        g.add(foot(0.7, 1.5), soleOf(-0.026, 0.3, 1.6, 1.08));
        shaft(0.12, 0.052, 0.05);
        break;
      case "longBoot":
        g.add(foot(0.7, 1.5), soleOf(-0.026, 0.3, 1.6, 1.08));
        shaft(0.3, 0.054, 0.05);
        break;
      case "slipper": {
        // 開放式拖鞋：露出腳背與腳趾，只有一條絨毛帶
        g.add(foot(0.5, 1.5, 0, 0.04, 0.056, skinMat, "foot"));
        const base = foot(0.18, 1.62, -0.022, 0.04, 0.06, upper, "shoe");
        base.scale.x = 1.06;
        g.add(base);
        const band = sphere(0.06, upper, "slipperBand", 1.0, 0.6, 0.55);
        band.position.set(0, 0.002, 0.065);
        g.add(band);
        g.add(put(sphere(0.012, trim, "pom"), 0, 0.03, 0.07));
        break;
      }
      case "heel": {
        const body = new Group();
        body.rotation.x = 0.4;
        body.position.y = 0.04;
        const toe = foot(0.45, 1.8, 0, 0.055, 0.052);
        toe.scale.x = 0.9;
        body.add(toe, put(sphere(0.012, trim, "gem"), 0, 0.018, 0.1));
        g.add(body);
        g.add(put(cyl(0.011, 0.016, 0.075, sole, 10, "heelStick"), 0, -0.012, -0.012));
        break;
      }
      case "sandal": {
        g.add(foot(0.45, 1.5, 0, 0.04, 0.056, skinMat, "foot"));
        const base = foot(0.14, 1.6, -0.022, 0.04, 0.06, upper, "shoe");
        base.scale.x = 1.06;
        g.add(base, strap(0.025, 0.05), strap(0.065, 0.046));
        const ankle = mesh(new TorusGeometry(0.046, 0.0065, 6, 16), trim, "strap");
        ankle.rotation.x = Math.PI / 2;
        ankle.position.y = 0.035;
        g.add(ankle);
        break;
      }
      case "platform":
        g.add(foot(0.6, 1.45, 0.045, 0.04, 0.058));
        g.add(put(sphere(0.062, sole, "sole", 1.1, 0.5, 1.6), 0, -0.012, 0.04));
        g.add(strap(0.04, 0.054));
        break;
    }
    out.push(g);
  }
  return out as [Group, Group];
}

// ====================================================================
// 首飾
// ====================================================================
function flowerAt(color: ColorInput, gem: ColorInput, r: number, name = "flower"): Group {
  const f = new Group();
  const petal = glossy(color, 0.6, 0.4);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const p = sphere(r * 0.55, petal, name);
    p.position.set(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, 0);
    p.scale.z = 0.5;
    f.add(p);
  }
  f.add(sphere(r * 0.38, glossy(gem, 0.9, 0.2), "flowerCore", 1, 1, 0.7));
  return f;
}

// 頭飾（頭部座標）
export function buildHeadwear(look: JewelryLook): Group {
  const g = new Group();
  g.name = "headwear";
  const gold = glossy(look.color, 0.9, 0.25);
  const gem = glossy(look.gem, 0.95, 0.15);
  switch (look.kind) {
    case "crown": {
      g.add(put(new Mesh(new TorusGeometry(0.128, 0.013, 8, 32), gold), 0, 0.185, 0).rotateX(Math.PI / 2));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const tip = mesh(new CylinderGeometry(0.0, 0.026, 0.07, 6), gold, "crownTip");
        tip.position.set(Math.cos(a) * 0.128, 0.225, Math.sin(a) * 0.128);
        const jewel = sphere(0.014, gem, "gem");
        jewel.position.set(Math.cos(a) * 0.128, 0.265, Math.sin(a) * 0.128);
        g.add(tip, jewel);
      }
      break;
    }
    case "flowerCrown": {
      const wreath = new Group();
      wreath.rotation.x = -0.3;
      wreath.position.y = 0.125;
      const colors = [look.gem, "#ffffff", look.gem];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        const fl = i % 2 ? flowerAt(colors[i % 3], look.color, 0.034) : sphere(0.026, glossy(look.color, 0.3, 0.6), "leaf", 1.4, 0.7, 1);
        fl.position.set(Math.cos(a) * 0.192, 0, Math.sin(a) * 0.192);
        fl.rotation.y = Math.PI / 2 - a;
        fl.rotation.x = -0.2;
        wreath.add(fl);
      }
      g.add(wreath);
      break;
    }
    case "bowBand":
    case "catEars": {
      const band = mesh(new TorusGeometry(0.219, 0.012, 8, 32, Math.PI), gold, "band");
      band.position.set(0, 0.0, 0.0);
      band.rotation.y = 0;
      g.add(band);
      if (look.kind === "bowBand") {
        const bow = new Group();
        bow.position.set(0.1, 0.19, 0.06);
        bow.rotation.set(-0.5, 0.35, 0);
        for (const s of [-1, 1]) {
          const wing = sphere(0.05, gold, "bow", 1.3, 0.85, 0.5);
          wing.position.x = s * 0.05;
          wing.rotation.z = s * 0.3;
          bow.add(wing);
        }
        bow.add(sphere(0.022, gem, "bowKnot"));
        g.add(bow);
      } else {
        for (const s of [-1, 1]) {
          const ear = mesh(new CylinderGeometry(0.0, 0.055, 0.1, 3), gold, "catEar");
          ear.position.set(s * 0.115, 0.195, -0.005);
          ear.rotation.z = -s * 0.35;
          const inner = mesh(new CylinderGeometry(0.0, 0.032, 0.07, 3), gem, "catEarInner");
          inner.position.set(s * 0.115, 0.19, 0.012);
          inner.rotation.z = -s * 0.35;
          g.add(ear, inner);
        }
      }
      break;
    }
    case "starClip": {
      const pos = new Vector3(0.11, 0.15, 0.12);
      for (const [R, mat, depth] of [[0.05, gold, 0.014], [0.03, gem, 0.02]] as const) {
        const star = flat(starShape(R), depth, mat, "star");
        star.position.copy(pos);
        star.lookAt(pos.clone().multiplyScalar(3));
        g.add(star);
      }
      break;
    }
  }
  return g;
}

// 耳環（頭部座標，左右一對）
export function buildEarrings(look: JewelryLook): Group {
  const g = new Group();
  g.name = "earring";
  const gold = glossy(look.color, 0.9, 0.25);
  const gem = glossy(look.gem, 0.95, 0.15);
  for (const side of [-1, 1]) {
    const e = new Group();
    e.position.set(side * 0.206, -0.1, 0.0);
    switch (look.kind) {
      case "pearl":
        e.add(sphere(0.026, glossy(look.color, 1, 0.12), "pearl"));
        break;
      case "hoop": {
        const t = mesh(new TorusGeometry(0.04, 0.0065, 8, 24), gold, "hoop");
        t.position.y = -0.035;
        e.add(t, sphere(0.01, gold, "stud"));
        break;
      }
      case "starDrop":
        e.add(sphere(0.01, gold, "stud"), put(flat(starShape(0.036), 0.012, gold, "star"), 0, -0.045, 0));
        break;
      case "heartDrop":
        e.add(sphere(0.01, gold, "stud"), put(flat(heartShape(0.026), 0.012, gold, "heart"), 0, -0.04, 0));
        break;
      case "flower":
        e.add(put(flowerAt(look.color, look.gem, 0.036), 0, -0.01, 0));
        break;
    }
    g.add(e);
  }
  return g;
}

// 戒指（手臂座標，左右手各一個，原點在手的位置）
export function buildRings(look: JewelryLook): [Group, Group] {
  const out: Group[] = [];
  for (let i = 0; i < 2; i++) {
    const g = new Group();
    g.name = "ring";
    g.position.y = -0.43;
    const gold = glossy(look.color, 0.95, 0.2);
    const gem = glossy(look.gem, 0.95, 0.15);
    const band = mesh(new TorusGeometry(0.045, look.kind === "band" ? 0.014 : 0.009, 8, 24), gold, "band");
    band.rotation.x = Math.PI / 2;
    g.add(band);
    switch (look.kind) {
      case "gem":
        g.add(put(sphere(0.02, gem, "gem"), 0, 0, 0.055));
        break;
      case "heart": {
        const h = flat(heartShape(0.026), 0.012, gem, "heart");
        h.position.set(0, 0, 0.06);
        g.add(h);
        break;
      }
      case "flower": {
        const f = flowerAt(look.color, look.gem, 0.036);
        f.position.set(0, 0, 0.058);
        g.add(f);
        break;
      }
      case "star": {
        const s = flat(starShape(0.032), 0.012, gem, "star");
        s.position.set(0, 0, 0.06);
        g.add(s);
        break;
      }
      case "band":
        g.add(put(box(0.03, 0.03, 0.006, gold, "plate"), 0, 0, 0.056));
        break;
    }
    out.push(g);
  }
  return out as [Group, Group];
}

// 項鍊（身體座標）：沿著脖子與胸口的曲線，前面垂得比較低
function necklacePath(n: number): Vector3[] {
  const pts: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU; // 0 = 正前方
    const y = 0.54 - 0.085 * (0.5 + 0.5 * Math.cos(a));
    const r = Math.max(0.056, torsoRadius(y) + 0.011);
    pts.push(new Vector3(Math.sin(a) * r, y, Math.max(0.05, 0.8 * r) * Math.cos(a)));
  }
  return pts;
}

export function buildNecklace(look: JewelryLook): Group {
  const g = new Group();
  g.name = "necklace";
  const gold = glossy(look.color, 0.9, 0.25);
  const gem = glossy(look.gem, 0.95, 0.15);
  const front = necklacePath(32)[0];

  switch (look.kind) {
    case "pearl":
    case "beads": {
      const n = look.kind === "pearl" ? 20 : 16;
      necklacePath(n).forEach((p, i) => {
        const bead = sphere(look.kind === "pearl" ? 0.016 : 0.017, look.kind === "beads" && i % 2 ? gem : glossy(look.color, 1, 0.15), look.kind);
        bead.position.copy(p);
        g.add(bead);
      });
      if (look.kind === "pearl") g.add(put(sphere(0.026, gem, "gem"), front.x, front.y - 0.025, front.z + 0.004));
      break;
    }
    default: {
      const curve = new CatmullRomCurve3(necklacePath(24), true);
      g.add(mesh(new TubeGeometry(curve, 48, 0.006, 6, true), gold, "chain"));
      if (look.kind === "heartPendant") {
        const h = flat(heartShape(0.032), 0.014, gem, "heart");
        h.position.set(front.x, front.y - 0.035, front.z + 0.008);
        g.add(h);
      } else if (look.kind === "starPendant") {
        const s = flat(starShape(0.04), 0.014, gem, "star");
        s.position.set(front.x, front.y - 0.036, front.z + 0.008);
        g.add(s);
      } else {
        g.add(put(sphere(0.02, gem, "gem"), front.x, front.y - 0.022, front.z + 0.006));
      }
    }
  }
  return g;
}

// 預設的小皇冠（公主出場時就戴著）
export function buildTiara(accent: ColorInput): Group {
  const tiara = new Group();
  tiara.name = "tiara";
  tiara.rotation.x = 0.45;
  const mat = glossy(accent, 0.8, 0.3);
  const band = mesh(new TorusGeometry(0.218, 0.011, 6, 28, Math.PI * 0.75), mat, "tiaraBand");
  band.rotation.z = Math.PI * 0.125;
  tiara.add(band);
  for (const a of [Math.PI * 0.35, Math.PI * 0.5, Math.PI * 0.65]) {
    const gem = mesh(new SphereGeometry(0.02, 10, 8), mat, "gem");
    gem.position.set(Math.cos(a) * 0.222, Math.sin(a) * 0.222, 0);
    tiara.add(gem);
  }
  return tiara;
}
