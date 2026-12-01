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
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  SplineCurve,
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
  lighten,
  matte,
  mesh,
  put,
  ringOf,
  roundedRect,
  shoeGeometry,
  smoothLathe,
  sphere,
  starShape,
  withFabric,
  type ColorInput,
} from "./kit.ts";
import { EYE_Y } from "./face.ts";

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

export { buildHair } from "./hair.ts";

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

export function buildGlasses(look: GlassesLook, eyeGap: number, headHalfW = 0.2): Group {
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
      m.position.set(side * eyeGap, EYE_Y + 0.006, 0.204);
      m.scale.x = side < 0 ? -0.92 : 0.92; // 左右鏡片鏡射，貓眼的上翹才會朝外；頭收窄了，鏡片也略縮
    }
    g.add(rim, lens);
    // 鏡腳：從鏡框外側往後繞到頭的側面
    const x0 = side * (eyeGap + 0.07);
    const x1 = side * headHalfW;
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
// 軀幹的側面輪廓（半徑隨高度）：腰細、胸稍寬、肩線圓順，往脖子收窄。
const TORSO_PROFILE: [number, number][] = [
  [-0.03, 0.1],
  [0.02, 0.122],
  [0.08, 0.112],
  [0.15, 0.092],
  [0.23, 0.097],
  [0.31, 0.106],
  [0.39, 0.114],
  [0.455, 0.12],
  [0.5, 0.11],
  [0.535, 0.074],
  [0.565, 0.046],
];
function torsoRadius(y: number): number {
  const p = TORSO_PROFILE;
  if (y <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (y <= p[i][0]) {
      const [y0, r0] = p[i - 1];
      const [y1, r1] = p[i];
      return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
  }
  return p[p.length - 1][1];
}
function torsoGeometry(): LatheGeometry {
  const curve = new SplineCurve(TORSO_PROFILE.map(([y, r]) => new Vector2(r, y)));
  const pts = curve.getPoints(64);
  pts.unshift(new Vector2(0.0001, -0.035));
  pts.push(new Vector2(0.0001, 0.572));
  return new LatheGeometry(pts, 44);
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

// 泡泡袖：圓鼓鼓的袖身，袖口收緊並帶有抽褶。k 是整體縮放。
function puffGeometry(k: number): LatheGeometry {
  const ctrl: [number, number][] = [
    [0.028, 0.056],
    [0.07, 0.05],
    [0.093, 0.012],
    [0.09, -0.038],
    [0.066, -0.088],
    [0.048, -0.112],
  ];
  const pts = new SplineCurve(ctrl.map(([r, y]) => new Vector2(r * k, y * k))).getPoints(22);
  const seg = 48;
  const geo = new LatheGeometry(pts, seg);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / k;
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const gather = Math.min(1, Math.max(0, (-y + 0.02) / 0.1)); // 越靠近袖口褶越明顯
    const f = 1 - 0.07 * gather * (1 - Math.cos(Math.atan2(z, x) * 10)) * 0.5;
    pos.setX(i, x * f);
    pos.setZ(i, z * f);
  }
  smoothLathe(geo, pts.length, seg);
  return geo;
}

// 荷葉邊袖：兩層波浪形的喇叭袖口
function flounceGeometry(r0: number, r1: number, drop: number, waves: number): LatheGeometry {
  const pts = new SplineCurve([new Vector2(r0, 0), new Vector2((r0 + r1) / 2 + 0.006, -drop * 0.55), new Vector2(r1, -drop)]).getPoints(10);
  const seg = 56;
  const geo = new LatheGeometry(pts, seg);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const depth = Math.min(1, -pos.getY(i) / drop);
    const w = Math.sin(Math.atan2(z, x) * waves);
    pos.setY(i, pos.getY(i) + 0.011 * w * depth);
    const k = 1 + 0.05 * w * depth;
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  smoothLathe(geo, pts.length, seg);
  return geo;
}

const KNIT_TOPS: string[] = ["cardigan", "hoodie", "long"];

function sleeveFor(look: TopLook): Group[] {
  const knitted = KNIT_TOPS.includes(look.style);
  const main = withFabric(matte(look.color, 0.55), knitted ? "knit" : "weave", 2, 2, knitted ? 0.9 : 0.5);
  main.sheen = 0.9;
  const trim = glossy(look.trim, 0.5, 0.45);
  const lace = matte(lighten(look.color, 0.8), 0.7);
  const out: Group[] = [];
  const scallop = new SphereGeometry(0.014, 7, 4, 0, TAU, 0, Math.PI * 0.55);
  scallop.scale(1.2, 0.85, 0.5);
  scallop.rotateX(Math.PI);
  for (let i = 0; i < 2; i++) {
    const s = new Group();
    s.name = "sleeves";
    const joint = (r: number, sy = 1): void => {
      s.add(sphere(r, main, "sleeve", 1, sy, 1));
    };
    const tube = (rTop: number, rBot: number, len: number, y0: number): void => {
      const geo = new LatheGeometry(
        [new Vector2(rBot, -len), new Vector2((rTop + rBot) / 2 + 0.001, -len / 2), new Vector2(rTop, 0)],
        28,
      );
      smoothLathe(geo, 3, 28);
      const t = mesh(geo, main, "sleeveTube");
      t.position.y = y0;
      s.add(t);
    };
    const cuff = (y: number, r: number): void => {
      const t = mesh(new TorusGeometry(r, 0.0085, 8, 24), trim, "cuff");
      t.rotation.x = Math.PI / 2;
      t.position.y = y;
      s.add(t);
    };
    const puff = (k: number, withLace: boolean): void => {
      s.add(mesh(puffGeometry(k), main, "sleeve"));
      cuff(-0.112 * k, 0.049 * k);
      if (withLace) s.add(ringOf(scallop, 14, 0.052 * k, -0.114 * k, lace, "cuffLace"));
    };
    switch (look.style) {
      case "dress":
        puff(0.78, false);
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
        puff(1, true);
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
        puff(0.92, true);
        break;
      case "ruffle": {
        const mat = new MeshPhysicalMaterial({ color: look.color, roughness: 0.55, side: DoubleSide, sheen: 0.9, sheenColor: lighten(look.color, 0.5) });
        s.add(put(mesh(flounceGeometry(0.056, 0.098, 0.085, 9), mat, "sleeve"), 0, -0.004, 0));
        const inner = new MeshPhysicalMaterial({ color: lighten(look.color, 0.35), roughness: 0.6, side: DoubleSide });
        s.add(put(mesh(flounceGeometry(0.05, 0.082, 0.07, 9), inner, "sleeveInner"), 0, -0.036, 0));
        cuff(-0.002, 0.057);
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
  const knitted = KNIT_TOPS.includes(look.style);
  const main = withFabric(matte(look.color, 0.55), knitted ? "knit" : "weave", 3, 3, knitted ? 0.9 : 0.5);
  const trim = matte(look.trim, 0.55);

  const torso = mesh(torsoGeometry(), main, "torso");
  torso.scale.set(1, 1, 0.8);
  body.add(torso);
  decorateTorso(body, look.pattern, look.patternColor);

  switch (look.style) {
    case "dress": {
      const gold = glossy(look.trim, 0.8, 0.3);
      body.add(ring(torsoRadius(0.15) + 0.012, 0.016, 0.15, gold, "sash", 0.8));
      // 領口的蕾絲滾邊與小珍珠
      body.add(ring(torsoRadius(0.5) + 0.005, 0.0085, 0.5, gold, "lace", 0.8));
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        const bead = sphere(0.0105, glossy(0xffffff, 1, 0.12), "bead");
        bead.position.set(Math.sin(a) * (torsoRadius(0.485) + 0.012), 0.485, Math.cos(a) * (torsoRadius(0.485) + 0.012) * 0.8);
        body.add(bead);
      }
      // 胸前的小愛心寶石
      const gem = flat(heartShape(0.026), 0.012, gold, "bodiceHeart");
      gem.position.set(0, 0.4, torsoRadius(0.4) * 0.8 + 0.006);
      body.add(gem);
      // 公主線：從胸口順著曲線流到腰間的兩道滾邊縫線
      for (const sd of [-1, 1]) {
        const pts: Vector3[] = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          const y = 0.175 + (0.465 - 0.175) * t;
          const a = sd * (0.5 + 0.14 * t);
          const r = torsoRadius(y) + 0.0035;
          pts.push(new Vector3(Math.sin(a) * r, y, Math.cos(a) * r * 0.8));
        }
        body.add(mesh(new TubeGeometry(new CatmullRomCurve3(pts), 24, 0.0024, 5, false), gold, "bodiceSeam"));
      }
      // 背後的大蝴蝶結與緞帶尾巴
      const bowG = new Group();
      bowG.name = "backBow";
      bowG.position.set(0, 0.15, -(torsoRadius(0.15) * 0.8 + 0.02));
      for (const sd of [-1, 1]) {
        const wing = sphere(0.044, gold, "bow", 1.4, 0.85, 0.5);
        wing.position.x = sd * 0.05;
        wing.rotation.z = sd * 0.35;
        bowG.add(wing);
        const tail = box(0.026, 0.13, 0.008, gold, "bowTail");
        tail.position.set(sd * 0.026, -0.085, -0.006);
        tail.rotation.z = sd * 0.22;
        bowG.add(tail);
      }
      bowG.add(sphere(0.024, gold, "bowKnot"));
      body.add(bowG);
      break;
    }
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
  const main = withFabric(matte(look.color, 0.6), "weave", 2, 3, 0.5);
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
// 裙子輪廓控制點 [半徑, 高度]；用平滑曲線加密後才是真正的裙面，裙擺才有自然的喇叭弧度。
const SKIRT_PROFILE: Record<SkirtLook["shape"], [number, number][]> = {
  aline: [[0.112, 0.06], [0.135, 0], [0.16, -0.08], [0.2, -0.22], [0.34, -0.5]],
  mini: [[0.112, 0.06], [0.135, 0], [0.16, -0.07], [0.19, -0.15], [0.25, -0.26]],
  long: [[0.112, 0.06], [0.135, 0], [0.165, -0.12], [0.2, -0.34], [0.25, -0.56], [0.31, -0.78]],
  pleated: [[0.112, 0.06], [0.14, 0], [0.17, -0.1], [0.23, -0.24], [0.31, -0.38]],
  ruffle: [[0.112, 0.06], [0.135, 0], [0.16, -0.09], [0.2, -0.22], [0.27, -0.4]],
  balloon: [[0.112, 0.06], [0.15, 0], [0.21, -0.08], [0.27, -0.2], [0.26, -0.3], [0.19, -0.36]],
  tutu: [[0.12, 0.05], [0.3, -0.3]],
};

function denseProfile(shape: SkirtLook["shape"]): [number, number][] {
  const ctrl = SKIRT_PROFILE[shape];
  if (ctrl.length < 3) return ctrl;
  const curve = new SplineCurve(ctrl.map(([r, y]) => new Vector2(r, y)));
  return curve.getPoints(28).map((v) => [v.x, v.y] as [number, number]);
}

function radiusAt(profile: [number, number][], y: number): number {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1];
    const [r1, y1] = profile[i];
    if (y <= y0 && y >= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return profile[profile.length - 1][0];
}

// 皺褶造成的半徑縮放：angle 是水平面上的角度（atan2(z, x)），depth 0 = 腰、1 = 下襬。
// sharp 是百褶裙的三角波，否則是柔和的餘弦；波峰＝原本的輪廓線。
function foldK(angle: number, depth: number, o: { folds: number; amp: number; sharp: boolean }): number {
  const phase = angle * o.folds;
  const wave = o.sharp ? Math.abs((((phase / TAU) % 1) + 1) % 1 - 0.5) * 2 : (1 - Math.cos(phase)) / 2;
  return 1 - o.amp * wave * Math.pow(depth, 0.8);
}

// 裙面：旋轉體 + 往內凹的垂墜皺褶（外緣就是輪廓線，所以花紋與花邊貼得上），越靠近下襬褶越深。
function skirtSurface(profile: [number, number][], opts: { folds: number; amp: number; sharp: boolean; segments: number; total?: number }): LatheGeometry {
  const pts = profile.map(([r, y]) => new Vector2(r, y));
  const geo = new LatheGeometry(pts, opts.segments);
  const pos = geo.getAttribute("position");
  const total = opts.total ?? (-profile[profile.length - 1][1] || 1);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const depth = Math.min(1, Math.max(0, -pos.getY(i) / total));
    const k = foldK(Math.atan2(z, x), depth, opts);
    // 腰部跟著軀幹前後壓扁，越往下襬越圓
    const ez = ezAt(depth);
    pos.setX(i, x * k);
    pos.setZ(i, z * k * ez);
  }
  smoothLathe(geo, pts.length, opts.segments);
  return geo;
}

// 裙子前後方向的壓扁程度：腰部貼著軀幹（扁），下襬是圓的
const ezAt = (depth: number): number => 0.84 + 0.16 * Math.min(1, Math.max(0, depth) * 1.6);

export function buildSkirt(look: SkirtLook): BottomParts {
  const body = new Group();
  body.name = "bottom";
  const skirt = new Group();
  skirt.name = "skirt";
  skirt.position.y = 0.07;
  const profile = denseProfile(look.shape);
  const bottom = profile[profile.length - 1];
  const pleated = look.shape === "pleated";
  const mat = new MeshPhysicalMaterial({
    color: look.color,
    roughness: 0.62,
    side: DoubleSide,
    sheen: 0.8,
    sheenRoughness: 0.5,
    sheenColor: lighten(look.color, 0.5),
    flatShading: pleated,
  });
  withFabric(mat, "weave", 4, 3, 0.55);
  const trim = glossy(look.trim, 0.8, 0.3);
  const pat = matte(look.patternColor, 0.6);
  const shape = look.shape;
  // 皺褶：數量與深淺依裙型；下襬的滾邊與蕾絲也跟著起伏
  const foldOpts = {
    folds: pleated ? 20 : shape === "balloon" ? 14 : shape === "long" ? 13 : 10,
    amp: pleated ? 0.09 : shape === "long" ? 0.085 : shape === "balloon" ? 0.055 : 0.075,
    sharp: pleated,
  };
  const hemWave = (angle: number): number => foldK(angle, 1, foldOpts);

  if (look.shape === "tutu") {
    // 三層蓬蓬紗：越下面越長越寬，每一層邊緣有小波浪
    const layers: [number, number][] = [
      [0.32, -0.24],
      [0.37, -0.3],
      [0.42, -0.36],
    ];
    layers.forEach(([r, y], i) => {
      const layerMat = new MeshPhysicalMaterial({
        color: lighten(look.color, i * 0.05),
        roughness: 0.8,
        side: DoubleSide,
        transparent: true,
        opacity: 0.95 - i * 0.05,
        sheen: 1,
        sheenColor: lighten(look.color, 0.6),
      });
      const pts: [number, number][] = [
        [0.12, 0.05 - 0.01 * i],
        [(0.12 + r) / 2 + 0.01, (0.05 - 0.01 * i + y) / 2 + 0.015],
        [r, y],
      ];
      skirt.add(mesh(skirtSurface(pts, { folds: 12 + i * 2, amp: 0.05, sharp: false, segments: 72 }), layerMat, "skirtCone"));
    });
  } else {
    const geo = skirtSurface(profile, { ...foldOpts, segments: pleated ? 80 : 72 });
    skirt.add(mesh(geo, mat, "skirtCone"));
  }

  // 外層薄紗：蓬裙加一層半透明的紗，比裙身略寬、略短，下襬露出裙子的顏色
  if (["aline", "long", "balloon"].includes(look.shape) && look.pattern === "none") {
    const tulleY = bottom[1] * 0.86;
    const tp = profile.filter(([, y]) => y <= -0.05 && y >= tulleY).map(([r, y]) => [r * 1.05 + 0.004, y] as [number, number]);
    if (tp.length > 3) {
      const tulle = withFabric(
        new MeshPhysicalMaterial({
          color: lighten(look.color, 0.5),
          roughness: 0.9,
          side: DoubleSide,
          transparent: true,
          opacity: 0.42,
          sheen: 1,
          sheenColor: 0xffffff,
          depthWrite: false,
        }),
        "tulle",
        6,
        4,
        0.7,
      );
      skirt.add(mesh(skirtSurface(tp, { folds: 17, amp: 0.03, sharp: false, segments: 80, total: -bottom[1] }), tulle, "skirtTulle"));
      const edgeMat = new MeshPhysicalMaterial({ color: lighten(look.color, 0.65), roughness: 0.8, transparent: true, opacity: 0.5, sheen: 1, sheenColor: 0xffffff, depthWrite: false });
      const edge = mesh(new TorusGeometry(tp[tp.length - 1][0], 0.0035, 5, 64), edgeMat, "tulleEdge");
      edge.rotation.x = Math.PI / 2;
      edge.position.y = tp[tp.length - 1][1];
      edge.scale.set(1, ezAt(-tp[tp.length - 1][1] / (-bottom[1] || 1)), 1);
      skirt.add(edge);
    }
  }

  // 腰帶與正面的小寶石
  const waist = mesh(new TorusGeometry(0.113, 0.013, 8, 36), trim, "waistband");
  waist.rotation.x = Math.PI / 2;
  waist.scale.set(1, 1, 1);
  const wg = new Group();
  wg.position.y = 0.06;
  wg.scale.set(1, 1, 0.86);
  wg.add(waist);
  skirt.add(wg);
  skirt.add(put(sphere(0.018, trim, "waistGem", 1, 1, 0.6), 0, 0.06, 0.113 * 0.86 + 0.006));

  // 下襬
  const hemR = look.shape === "tutu" ? 0.42 : bottom[0];
  const hemY = look.shape === "tutu" ? -0.36 : bottom[1];
  if (look.shape === "ruffle") {
    for (const [y, extra, waves] of [[-0.25, 0.01, 14], [-0.4, 0.02, 18]] as const) {
      const r = radiusAt(profile, y) + extra;
      const g = new TorusGeometry(r, 0.03, 10, 72);
      const pos = g.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const yy = pos.getY(i);
        const a = Math.atan2(yy, x);
        pos.setZ(i, pos.getZ(i) + 0.012 * Math.sin(a * waves));
        const k = 1 + 0.014 * Math.cos(a * waves);
        pos.setX(i, x * k);
        pos.setY(i, yy * k);
      }
      g.computeVertexNormals();
      const t = mesh(g, mat, "frill");
      t.rotation.x = Math.PI / 2;
      t.position.y = y;
      skirt.add(t);
    }
    const hem = mesh(new TorusGeometry(hemR + 0.02, 0.012, 6, 36), trim, "hem");
    hem.rotation.x = Math.PI / 2;
    hem.position.y = hemY - 0.03;
    skirt.add(hem);
  } else if (look.shape !== "tutu") {
    // 襯裙：比外裙略短一截的白紗，從下襬露出來，再接一圈鋸齒蕾絲
    const petti = ["aline", "mini", "long", "balloon"].includes(look.shape);
    if (petti) {
      const lace = new MeshPhysicalMaterial({ color: lighten(look.color, 0.8), roughness: 0.8, side: DoubleSide, sheen: 1, sheenColor: 0xffffff });
      const slope = (profile[profile.length - 1][0] - profile[profile.length - 2][0]) / (profile[profile.length - 1][1] - profile[profile.length - 2][1]);
      const drop = look.shape === "balloon" ? 0.03 : 0.05;
      const top = radiusAt(profile, hemY + 0.07) * 0.85;
      const inner: [number, number][] = [
        [top, hemY + 0.07],
        [bottom[0] * 0.9, hemY - drop * 0.4],
        [bottom[0] * 0.9 + slope * -drop * 0.8, hemY - drop],
      ];
      const pGeo = new LatheGeometry(inner.map(([r, y]) => new Vector2(r, y)), 64);
      skirt.add(mesh(pGeo, lace, "petticoat"));
      const scallop = new SphereGeometry(0.022, 8, 5, 0, TAU, 0, Math.PI * 0.6);
      scallop.scale(1.25, 0.9, 0.45);
      scallop.rotateX(Math.PI);
      skirt.add(ringOf(scallop, 34, inner[2][0] + 0.002, inner[2][1] + 0.004, lace, "petticoatLace"));
    }
    const hemGeo = new TorusGeometry(hemR, 0.011, 6, 96);
    const hp = hemGeo.getAttribute("position");
    for (let i = 0; i < hp.count; i++) {
      const k = hemWave(Math.atan2(hp.getY(i), hp.getX(i)));
      hp.setX(i, hp.getX(i) * k);
      hp.setY(i, hp.getY(i) * k);
    }
    hemGeo.computeVertexNormals();
    const hem = mesh(hemGeo, trim, "hem");
    hem.rotation.x = Math.PI / 2;
    hem.position.y = hemY;
    skirt.add(hem);
    // 下襬的小圓弧蕾絲
    const scallop = new SphereGeometry(0.02, 8, 5, 0, TAU, 0, Math.PI * 0.55);
    scallop.scale(1.2, 0.85, 0.5);
    scallop.rotateX(Math.PI);
    const n = Math.round(hemR * 100);
    skirt.add(ringOf(scallop, n, hemR + 0.004, hemY + 0.006, trim, "hemLace", { radial: (a) => hemWave(Math.PI / 2 - a) }));
  }

  // 花紋
  const height = look.shape === "tutu" ? 0.3 : -bottom[1];
  if (look.pattern === "stripe") {
    for (const f of [0.2, 0.4, 0.6, 0.8]) {
      const y = -height * f;
      const r = (look.shape === "tutu" ? 0.12 + (0.3 - 0.12) * f : radiusAt(profile, y)) + 0.004;
      const sg = new TorusGeometry(r, 0.008, 6, look.shape === "tutu" ? 48 : 96);
      if (look.shape !== "tutu") {
        // 條紋跟著裙面的皺褶起伏，才不會浮在凹下去的地方
        const sp = sg.getAttribute("position");
        for (let i = 0; i < sp.count; i++) {
          const k = foldK(Math.atan2(sp.getY(i), sp.getX(i)), f, foldOpts);
          sp.setX(i, sp.getX(i) * k);
          sp.setY(i, sp.getY(i) * k);
        }
        sg.computeVertexNormals();
      }
      const t = mesh(sg, pat, "pattern");
      t.rotation.x = Math.PI / 2;
      t.position.y = y;
      t.scale.y = ezAt(-y / (height || 1));
      skirt.add(t);
    }
  } else if (look.pattern !== "none") {
    [0.3, 0.62].forEach((f, row) => {
      const y = -height * f;
      const r0 = (look.shape === "tutu" ? 0.12 + (0.3 - 0.12) * f : radiusAt(profile, y)) + 0.008;
      const n = row === 0 ? 8 : 11;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + row * 0.3;
        const r = look.shape === "tutu" ? r0 : r0 * foldK(a, f, foldOpts);
        const spot = look.pattern === "dots" ? sphere(0.02, pat, "pattern", 1, 1, 0.35) : flat(starShape(0.036), 0.006, pat, "pattern");
        spot.position.set(Math.cos(a) * r, y, Math.sin(a) * r * ezAt(-y / (height || 1)));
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
  const L = 0.205; // 腳長
  const W = 0.06; // 腳半寬
  const ZC = 0.04; // 腳的中心（腳踝前方）
  for (let i = 0; i < 2; i++) {
    const g = new Group();
    g.name = "shoes";
    g.position.y = -0.43;
    const upper = glossy(look.color, 0.7, 0.34);
    const sole = matte(look.sole, 0.7);
    const trim = glossy(look.trim, 0.7, 0.3);
    const skinMat = glossy(skin, 0.3, 0.5);

    // 鞋面：高度隨鞋頭遞減。upperTop 算出某個 z 位置鞋面的頂點高度，鞋帶、蝴蝶結才貼得上。
    const Y0 = -0.004;
    const shoeShape = { h: 0.07, toe: 0.46, narrow: 0.2 };
    const upperTop = (z: number, y0 = Y0, sh = shoeShape): number => {
      const zn = Math.max(-0.98, Math.min(0.98, (z - ZC) / (L / 2)));
      const t = (zn + 1) / 2;
      return y0 + sh.h * (1 - (1 - sh.toe) * t * t) * Math.sqrt(1 - zn * zn);
    };
    const upperOf = (mat: Material, sh = shoeShape, y0 = Y0, name = "shoe"): Mesh => {
      const m = mesh(shoeGeometry(L, W, sh.h, sh.toe, sh.narrow), mat, name);
      m.position.set(0, y0, ZC);
      return m;
    };
    const soleOf = (thick = 0.024, y = -0.027, over = 0.01): Mesh => {
      const m = mesh(shoeGeometry(L + over, W + over * 0.4, thick, 1, 0.34), sole, "sole");
      m.position.set(0, y, ZC);
      return m;
    };
    // 腳踝開口的滾邊
    const collar = (y = 0.055, r = 0.037, tube = 0.007, mat: Material = trim): Mesh => {
      const t = mesh(new TorusGeometry(r, tube, 8, 24), mat, "collar");
      t.rotation.x = Math.PI / 2;
      t.position.set(0, y, -0.003);
      t.scale.set(1, 1.1, 1);
      return t;
    };
    // 橫過腳背的帶子
    const strap = (z = 0.04, tube = 0.0075, mat: Material = trim, y0 = Y0, sh = shoeShape): Mesh => {
      const top = upperTop(z, y0, sh);
      const rx = W * 1.02;
      const t = mesh(new TorusGeometry(rx, tube, 8, 20, Math.PI), mat, "strap");
      t.position.set(0, y0, z);
      t.scale.set(1, (top - y0) / rx, 1);
      return t;
    };
    const bowAt = (z: number, y: number, size = 1, mat: Material = trim): Group => {
      const bw = new Group();
      bw.name = "shoeBow";
      bw.position.set(0, y, z);
      for (const sd of [-1, 1]) {
        const wing = sphere(0.016 * size, mat, "bow", 1.5, 0.8, 0.75);
        wing.position.x = sd * 0.014 * size;
        wing.rotation.z = sd * 0.25;
        bw.add(wing);
      }
      bw.add(sphere(0.008 * size, mat, "bowKnot"));
      return bw;
    };
    const shaft = (height: number, rTop: number, rBot: number, fold = false): void => {
      const geo = new LatheGeometry(
        [new Vector2(rBot, -0.005), new Vector2((rBot + rTop) / 2 + 0.002, height / 2), new Vector2(rTop, height - 0.005)].map((v) => v),
        36,
      );
      smoothLathe(geo, 3, 36);
      const sh = mesh(geo, upper, "shaft");
      sh.scale.z = 1.05;
      g.add(sh);
      const cuff = mesh(new TorusGeometry(rTop, fold ? 0.013 : 0.0085, 8, 28), trim, "cuff");
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = height - 0.005;
      g.add(cuff);
      // 側邊的小扣環
      const buckle = mesh(new TorusGeometry(0.009, 0.0028, 6, 14), trim, "buckle");
      buckle.position.set(rTop * 0.97 * (i === 0 ? -1 : 1), height * 0.55, 0.012);
      buckle.rotation.y = Math.PI / 2;
      g.add(buckle);
    };

    switch (look.type) {
      case "flat":
        g.add(upperOf(upper), soleOf(), strap(0.03), collar(), bowAt(0.085, upperTop(0.085) + 0.004, 0.95));
        break;
      case "sneaker": {
        const sh = { h: 0.078, toe: 0.52, narrow: 0.18 };
        g.add(upperOf(upper, sh), soleOf(0.034, -0.026, 0.014), collar(0.058, 0.037, 0.011, upper));
        g.add(put(sphere(0.036, sole, "toeCap", 1.45, 0.5, 0.95), 0, upperTop(0.112, Y0, sh) - 0.02, 0.112));
        for (const z of [0.01, 0.035, 0.06]) {
          const lace = box(0.075, 0.006, 0.009, trim, "lace");
          lace.position.set(0, upperTop(z, Y0, sh) + 0.002, z);
          lace.rotation.x = -0.28;
          g.add(lace);
        }
        g.add(put(box(0.02, 0.03, 0.006, trim, "heelTab"), 0, 0.04, -0.062));
        break;
      }
      case "ankleBoot":
        g.add(upperOf(upper, { h: 0.075, toe: 0.48, narrow: 0.2 }), soleOf(0.03, -0.026, 0.012));
        shaft(0.155, 0.05, 0.047);
        break;
      case "longBoot":
        g.add(upperOf(upper, { h: 0.075, toe: 0.48, narrow: 0.2 }), soleOf(0.03, -0.026, 0.012));
        shaft(0.3, 0.056, 0.048, true);
        break;
      case "slipper": {
        // 開放式拖鞋：露出腳背與腳趾，只有一條絨毛帶
        const bare = { h: 0.052, toe: 0.4, narrow: 0.3 };
        const foot = upperOf(skinMat, bare, -0.002, "foot");
        g.add(foot, soleOf(0.022, -0.024, 0.012));
        const band = mesh(new TorusGeometry(0.052, 0.016, 10, 22, Math.PI), upper, "slipperBand");
        band.position.set(0, -0.004, 0.07);
        band.scale.set(1, (upperTop(0.07, -0.002, bare) - -0.004) / 0.052 + 0.2, 1);
        g.add(band);
        // 絨毛：沿著帶子排一圈小圓球
        for (let k = 0; k <= 8; k++) {
          const a = (k / 8) * Math.PI;
          const tuft = sphere(0.0105, trim, "fluff");
          tuft.position.set(Math.cos(a) * 0.052, -0.004 + Math.sin(a) * 0.052 * band.scale.y, 0.07);
          g.add(tuft);
        }
        g.add(put(sphere(0.013, trim, "pom"), 0, upperTop(0.07, -0.002, bare) + 0.018, 0.075));
        break;
      }
      case "heel": {
        const body = new Group();
        body.rotation.x = 0.42;
        body.position.y = 0.03;
        const sh = { h: 0.05, toe: 0.4, narrow: 0.52 };
        const toe = upperOf(upper, sh, 0);
        toe.scale.set(0.92, 1, 1);
        const insole = mesh(shoeGeometry(L + 0.006, W * 0.92, 0.016, 1, 0.52), sole, "sole");
        insole.position.set(0, -0.018, ZC);
        body.add(toe, insole, collar(0.04, 0.034, 0.006), bowAt(0.1, 0.038, 0.75), put(sphere(0.011, trim, "gem"), 0, 0.044, 0.1));
        g.add(body);
        g.add(put(cyl(0.009, 0.0145, 0.082, sole, 12, "heelStick"), 0, 0.007, -0.04));
        break;
      }
      case "sandal": {
        const bare = { h: 0.046, toe: 0.35, narrow: 0.28 };
        g.add(upperOf(skinMat, bare, -0.004, "foot"), soleOf(0.018, -0.026, 0.012));
        g.add(strap(0.025, 0.0065, trim, -0.004, bare), strap(0.07, 0.006, trim, -0.004, bare));
        const ankle = mesh(new TorusGeometry(0.0315, 0.005, 6, 18), trim, "strap");
        ankle.rotation.x = Math.PI / 2;
        ankle.position.set(0, 0.034, -0.004);
        g.add(ankle, put(sphere(0.011, trim, "gem"), 0, upperTop(0.025) + 0.006, 0.025));
        break;
      }
      case "platform": {
        const sh = { h: 0.062, toe: 0.46, narrow: 0.2 };
        g.add(upperOf(upper, sh, 0.028), soleOf(0.058, -0.017, 0.016));
        g.add(collar(0.07, 0.037, 0.007), strap(0.035, 0.007, trim, 0.028, sh));
        break;
      }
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
