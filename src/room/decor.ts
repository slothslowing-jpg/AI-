// 房間裡的家具與寵物（程式產生的 3D 模型）。
// 家具的原點在地板中心，正面朝 +z，寬沿 x、深沿 z；尺寸必須放得進 FURNITURE_KINDS 的規定（有測試檢查）。
import {
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  TorusGeometry,
  Vector2,
  type Material,
} from "three";
import { FURNITURE_KINDS, type FurnitureLook, type PetLook } from "../shop/catalog.ts";
import { cyl, flat, glossy, heartShape, lighten, matte, mesh, rbox, seeded, shadowAll, sphere, starShape } from "./kit.ts";

// 小幫手：加上盒子／圓柱／球並放到位置（y 是中心高度）
function B(g: Group, w: number, h: number, d: number, x: number, y: number, z: number, mat: Material, name = "part"): Mesh {
  const m = rbox(w, h, d, mat, name);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
function C(g: Group, rTop: number, rBot: number, h: number, x: number, y: number, z: number, mat: Material, name = "part", seg = 20): Mesh {
  const m = cyl(rTop, rBot, h, mat, seg, name);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
function S(g: Group, r: number, x: number, y: number, z: number, mat: Material, sx = 1, sy = 1, sz = 1, name = "part"): Mesh {
  const m = sphere(r, mat, name, sx, sy, sz);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

const glass = (color = 0xcfeaff, opacity = 0.22): MeshStandardMaterial =>
  new MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.1, side: DoubleSide });

const BOOKS = [0xff8fb1, 0x6bb8ff, 0xffd36b, 0x7ad37f, 0xa88bf0, 0xff9a5a, 0x8fe0c8];

export function buildFurniture(look: FurnitureLook): Group {
  const g = new Group();
  g.name = `furniture-${look.kind}`;
  const main = matte(look.color, 0.65);
  const acc = glossy(look.accent, 0.5, 0.4);
  const wood = matte(0xd9a066, 0.7);
  const white = matte(0xffffff, 0.5);
  const dark = matte(0x6b4a33, 0.7);
  const r = seeded(7);

  switch (look.kind) {
    case "wardrobe": {
      B(g, 1.1, 0.08, 0.62, 0, 0.04, 0, dark);
      B(g, 1.2, 1.74, 0.7, 0, 0.95, 0, main);
      B(g, 1.2, 0.08, 0.7, 0, 1.86, 0, acc);
      for (const s of [-1, 1]) {
        B(g, 0.54, 1.5, 0.02, s * 0.29, 0.95, 0.355, glossy(0xffffff, 0.4, 0.5));
        S(g, 0.028, s * 0.06, 0.95, 0.38, acc);
        const heart = flat(heartShape(0.1), 0.012, acc, "heart");
        heart.position.set(s * 0.29, 1.3, 0.37);
        g.add(heart);
      }
      break;
    }
    case "bookshelf": {
      for (const s of [-1, 1]) B(g, 0.05, 1.8, 0.45, s * 0.575, 0.9, 0, main);
      B(g, 1.2, 1.8, 0.02, 0, 0.9, -0.215, dark);
      const ys = [0.04, 0.4, 0.76, 1.12, 1.48, 1.78];
      for (const y of ys) B(g, 1.1, 0.04, 0.43, 0, y, 0, main);
      for (let row = 0; row < 4; row++) {
        let x = -0.5;
        while (x < 0.46) {
          const w = 0.04 + r() * 0.03;
          const h = 0.22 + r() * 0.09;
          B(g, w, h, 0.22, x + w / 2, ys[row] + 0.02 + h / 2, 0, matte(BOOKS[Math.floor(r() * BOOKS.length)], 0.6));
          x += w + 0.004;
        }
      }
      break;
    }
    case "dresser": {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.035, 0.03, 0.12, sx * 0.54, 0.06, sz * 0.24, dark);
      B(g, 1.2, 0.8, 0.6, 0, 0.52, 0, main);
      B(g, 1.2, 0.06, 0.6, 0, 0.95, 0, acc);
      for (const y of [0.27, 0.53, 0.79]) {
        B(g, 1.08, 0.22, 0.02, 0, y, 0.31, glossy(0xffffff, 0.4, 0.5));
        S(g, 0.024, 0, y, 0.34, acc);
      }
      break;
    }
    case "castleCupboard": {
      B(g, 0.8, 1.5, 0.7, 0, 0.75, 0, main);
      for (let i = 0; i < 5; i++) B(g, 0.12, 0.1, 0.12, -0.32 + i * 0.16, 1.55, 0.3, main);
      for (const s of [-1, 1]) {
        C(g, 0.2, 0.2, 1.5, s * 0.38, 0.75, 0, glossy(0xffffff, 0.3, 0.6), "tower", 24);
        C(g, 0.0, 0.22, 0.4, s * 0.38, 1.7, 0, acc, "roof", 24);
        B(g, 0.1, 0.16, 0.02, s * 0.38, 1.1, 0.2, matte(0xffe28a, 0.4));
      }
      C(g, 0.01, 0.01, 0.1, 0.38, 1.95, 0, dark);
      B(g, 0.1, 0.06, 0.01, 0.43, 1.96, 0, acc);
      B(g, 0.34, 0.5, 0.02, 0, 0.3, 0.355, dark);
      const arch = C(g, 0.17, 0.17, 0.02, 0, 0.55, 0.355, dark, "arch");
      arch.rotation.x = Math.PI / 2;
      S(g, 0.022, 0.1, 0.3, 0.375, acc);
      break;
    }
    case "showcase": {
      B(g, 1.0, 0.2, 0.55, 0, 0.1, 0, main);
      B(g, 1.0, 0.06, 0.55, 0, 1.67, 0, acc);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.05, 1.45, 0.05, sx * 0.475, 0.93, sz * 0.25, acc);
      B(g, 0.9, 1.4, 0.5, 0, 0.93, 0, glass(0xcfeaff, 0.16));
      for (const y of [0.55, 0.95, 1.35]) B(g, 0.9, 0.02, 0.5, 0, y, 0, glass(0xffffff, 0.5));
      S(g, 0.08, -0.25, 0.64, 0, matte(0xff8fb1, 0.5));
      B(g, 0.14, 0.14, 0.14, 0.2, 0.63, 0, matte(0x6bb8ff, 0.5));
      const star = flat(starShape(0.1), 0.03, acc, "star");
      star.position.set(0, 1.07, 0.1);
      g.add(star);
      S(g, 0.07, 0.25, 1.04, 0, matte(0xa88bf0, 0.5));
      S(g, 0.09, -0.2, 1.45, 0, matte(0xffd36b, 0.5), 1, 1.2, 1);
      break;
    }
    case "toyChest": {
      B(g, 1.3, 0.4, 0.6, 0, 0.2, 0, main);
      const geo = new CylinderGeometry(0.3, 0.3, 1.3, 28);
      geo.rotateZ(Math.PI / 2);
      const lid = mesh(geo, glossy(look.accent, 0.4, 0.5), "lid");
      lid.position.set(0, 0.4, 0);
      lid.scale.set(1, 0.65, 1);
      g.add(lid);
      for (const s of [-1, 1]) B(g, 0.06, 0.42, 0.62, s * 0.5, 0.21, 0, acc);
      const star = flat(starShape(0.1), 0.014, acc, "star");
      star.position.set(0, 0.22, 0.305);
      g.add(star);
      break;
    }
    case "bench": {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.08, 0.32, 0.08, sx * 0.66, 0.16, sz * 0.2, dark);
      B(g, 1.5, 0.08, 0.5, 0, 0.36, 0, main);
      B(g, 1.4, 0.1, 0.44, 0, 0.45, 0, acc);
      break;
    }
    case "lowShelf": {
      for (const s of [-1, 1]) B(g, 0.05, 0.75, 0.4, s * 0.775, 0.375, 0, main);
      B(g, 1.6, 0.75, 0.02, 0, 0.375, -0.19, dark);
      for (const y of [0.03, 0.38, 0.73]) B(g, 1.55, 0.04, 0.4, 0, y, 0, main);
      S(g, 0.1, -0.5, 0.15, 0.03, matte(0xff8fb1, 0.6));
      S(g, 0.065, -0.5, 0.29, 0.03, matte(0xff8fb1, 0.6));
      B(g, 0.22, 0.22, 0.22, -0.1, 0.16, 0.03, matte(0x6bb8ff, 0.5));
      B(g, 0.2, 0.2, 0.2, -0.1, 0.36, 0.03, matte(0xffd36b, 0.5));
      C(g, 0.1, 0.1, 0.2, 0.4, 0.16, 0.03, acc);
      for (let i = 0; i < 6; i++) B(g, 0.05, 0.25, 0.2, 0.2 + i * 0.07, 0.55, 0.02, matte(BOOKS[i % BOOKS.length], 0.6));
      S(g, 0.1, -0.55, 0.5, 0.03, matte(0xa88bf0, 0.5));
      break;
    }
    case "fishTank": {
      B(g, 1.4, 0.36, 0.6, 0, 0.18, 0, main);
      B(g, 1.3, 0.34, 0.5, 0, 0.53, 0, glass(0x8fd0ff, 0.28));
      B(g, 1.28, 0.05, 0.48, 0, 0.375, 0, matte(0xf5e2b8, 0.9));
      B(g, 1.34, 0.04, 0.54, 0, 0.72, 0, acc);
      for (const [x, z, c] of [[-0.3, 0.05, 0xff9a5a], [0.2, -0.05, 0xffd36b], [0.45, 0.1, 0xff8fb1]] as const) {
        S(g, 0.05, x, 0.55, z, matte(c, 0.4), 1.5, 1, 0.6);
        const tail = mesh(new CylinderGeometry(0, 0.04, 0.06, 3), matte(c, 0.4), "tail");
        tail.rotation.z = Math.PI / 2;
        tail.position.set(x - 0.09, 0.55, z);
        g.add(tail);
      }
      for (const x of [-0.5, 0.0, 0.55]) C(g, 0.0, 0.04, 0.2, x, 0.5, -0.1, matte(0x4fb872, 0.6), "weed", 6);
      break;
    }
    case "toyPiano": {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.035, 0.03, 0.36, sx * 0.58, 0.18, sz * 0.24, dark);
      B(g, 1.3, 0.2, 0.6, 0, 0.46, 0, main);
      B(g, 1.3, 0.1, 0.22, 0, 0.7, -0.19, acc);
      for (let i = 0; i < 12; i++) B(g, 0.1, 0.03, 0.28, -0.55 + i * 0.1, 0.575, 0.14, white);
      for (const i of [0, 1, 3, 4, 5, 7, 8, 10]) B(g, 0.06, 0.035, 0.16, -0.5 + i * 0.1, 0.595, 0.07, matte(0x2a2433, 0.4));
      const note = flat(heartShape(0.05), 0.01, acc, "heart");
      note.position.set(0, 0.5, 0.31);
      g.add(note);
      break;
    }
    case "desk": {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.05, 0.72, 0.05, sx * 0.7, 0.36, -0.28 + sz * 0.24, main);
      B(g, 1.5, 0.05, 0.6, 0, 0.75, -0.28, wood);
      B(g, 0.4, 0.5, 0.52, 0.5, 0.47, -0.28, main);
      for (const y of [0.35, 0.55]) {
        B(g, 0.36, 0.17, 0.02, 0.5, y, -0.01, acc);
        S(g, 0.016, 0.5, y, 0.01, white);
      }
      B(g, 0.22, 0.05, 0.16, -0.45, 0.8, -0.3, matte(0xff8fb1, 0.6));
      B(g, 0.2, 0.05, 0.14, -0.45, 0.85, -0.3, matte(0x6bb8ff, 0.6));
      C(g, 0.04, 0.04, 0.1, -0.1, 0.83, -0.4, acc);
      C(g, 0.08, 0.08, 0.02, 0.1, 0.785, -0.45, dark);
      C(g, 0.01, 0.01, 0.12, 0.1, 0.85, -0.45, dark);
      S(g, 0.045, 0.1, 0.93, -0.45, matte(0xffe28a, 0.4));
      // 椅子
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.02, 0.02, 0.4, sx * 0.14, 0.2, 0.3 + sz * 0.14, dark, "chairLeg", 8);
      C(g, 0.2, 0.2, 0.06, 0, 0.43, 0.3, acc, "seat", 24);
      B(g, 0.36, 0.34, 0.04, 0, 0.66, 0.47, acc);
      break;
    }
    case "dressingTable": {
      for (const s of [-1, 1]) B(g, 0.32, 0.7, 0.5, s * 0.49, 0.35, -0.1, main);
      B(g, 1.3, 0.06, 0.5, 0, 0.73, -0.1, white);
      B(g, 0.66, 0.04, 0.5, 0, 0.66, -0.1, main);
      for (const s of [-1, 1]) {
        B(g, 0.28, 0.2, 0.02, s * 0.49, 0.5, 0.16, acc);
        S(g, 0.016, s * 0.49, 0.5, 0.18, white);
      }
      const mirror = C(g, 0.34, 0.34, 0.03, 0, 1.12, -0.32, glass(0xe8f6ff, 0.75), "mirror", 32);
      mirror.rotation.x = Math.PI / 2;
      const frame = mesh(new TorusGeometry(0.35, 0.025, 8, 32), acc, "mirrorFrame");
      frame.position.set(0, 1.12, -0.32);
      g.add(frame);
      C(g, 0.18, 0.16, 0.05, 0, 0.4, 0.38, acc, "stool", 24);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.015, 0.015, 0.38, sx * 0.1, 0.19, 0.38 + sz * 0.1, dark, "stoolLeg", 8);
      C(g, 0.025, 0.03, 0.1, -0.35, 0.8, -0.05, glass(0xffb3c9, 0.8));
      C(g, 0.02, 0.02, 0.08, -0.25, 0.79, -0.1, matte(0xff6fa0, 0.4));
      S(g, 0.05, 0.3, 0.78, -0.05, matte(0xffffff, 0.8), 1, 0.5, 1);
      break;
    }
    case "playTent": {
      B(g, 1.5, 0.02, 1.5, 0, 0.01, 0, acc);
      const tent = mesh(new CylinderGeometry(0, 0.86, 1.3, 4, 1, true), new MeshStandardMaterial({ color: look.color, roughness: 0.8, side: DoubleSide }), "tent");
      tent.rotation.y = Math.PI / 4;
      tent.position.y = 0.67;
      g.add(tent);
      const flap = rbox(0.46, 0.95, 0.02, new MeshStandardMaterial({ color: look.accent, roughness: 0.8 }), "flap");
      flap.position.set(0, 0.5, 0.36);
      flap.rotation.x = -0.45;
      g.add(flap);
      for (const a of [0.5, -0.5]) {
        const stick = C(g, 0.012, 0.012, 0.3, 0, 1.3, 0, dark, "stick", 6);
        stick.rotation.z = a;
      }
      for (const s of [-1, 1]) S(g, 0.12, s * 0.45, 0.1, 0.7, glossy(look.accent, 0.4, 0.6), 1, 0.7, 1, "cushion");
      break;
    }
    case "dollhouse": {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.07, 0.34, 0.07, sx * 0.68, 0.17, sz * 0.38, dark);
      B(g, 1.5, 0.05, 0.9, 0, 0.36, 0, wood);
      B(g, 1.3, 0.6, 0.7, 0, 0.69, 0, main);
      for (const s of [-1, 1]) {
        const slab = B(g, 1.4, 0.04, 0.5, 0, 1.14, s * 0.2, acc);
        slab.rotation.x = s * 0.62;
      }
      B(g, 0.12, 0.3, 0.12, 0.45, 1.3, -0.1, matte(0xc98f5a, 0.7));
      B(g, 0.2, 0.36, 0.02, 0, 0.57, 0.36, acc);
      for (const s of [-1, 1]) {
        B(g, 0.22, 0.22, 0.02, s * 0.42, 0.74, 0.36, glass(0xbfe6ff, 0.9));
        B(g, 0.26, 0.03, 0.025, s * 0.42, 0.74, 0.362, white);
        B(g, 0.03, 0.26, 0.025, s * 0.42, 0.74, 0.362, white);
      }
      S(g, 0.015, 0.06, 0.55, 0.38, white);
      break;
    }
    case "easel": {
      const leg = (x: number, z: number, tilt: number): void => {
        const l = B(g, 0.04, 1.45, 0.04, x, 0.72, z, dark);
        l.rotation.x = tilt;
      };
      leg(-0.3, 0.17, 0.25);
      leg(0.3, 0.17, 0.25);
      leg(0, -0.2, -0.28);
      B(g, 0.72, 0.9, 0.03, 0, 1.0, 0.1, white);
      B(g, 0.78, 0.04, 0.12, 0, 0.5, 0.2, wood);
      S(g, 0.1, -0.15, 1.2, 0.12, matte(0xffd36b, 0.5), 1, 1, 0.2);
      S(g, 0.28, 0.08, 0.74, 0.12, matte(0x7ad37f, 0.6), 1.2, 0.5, 0.2);
      S(g, 0.07, 0.22, 1.05, 0.12, matte(0xff8fb1, 0.5), 1, 1, 0.2);
      C(g, 0.03, 0.03, 0.08, 0.28, 0.54, 0.2, acc);
      break;
    }
    case "floorLamp": {
      C(g, 0.13, 0.14, 0.03, 0, 0.015, 0, dark, "base", 24);
      C(g, 0.012, 0.012, 1.25, 0, 0.64, 0, dark, "pole", 8);
      const shade = mesh(new CylinderGeometry(0.1, 0.15, 0.3, 24, 1, true), new MeshStandardMaterial({ color: look.color, roughness: 0.6, side: DoubleSide, emissive: look.color, emissiveIntensity: 0.35 }), "shade");
      shade.position.y = 1.3;
      g.add(shade);
      S(g, 0.05, 0, 1.28, 0, new MeshStandardMaterial({ color: 0xfff6cf, emissive: 0xfff2a8, emissiveIntensity: 1 }));
      S(g, 0.02, 0, 1.48, 0, acc);
      break;
    }
    case "plant": {
      C(g, 0.11, 0.08, 0.2, 0, 0.1, 0, main, "pot", 20);
      C(g, 0.1, 0.1, 0.02, 0, 0.2, 0, matte(0x5a3a28, 0.9), "soil", 20);
      C(g, 0.01, 0.014, 0.8, 0, 0.6, 0, matte(0x4fa66a, 0.6), "stem", 8);
      const greens = [0x4fb872, 0x66c47f, 0x3fa862];
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        const leaf = sphere(0.1, matte(greens[i % 3], 0.6), "leaf", 0.35, 1.2, 0.1);
        leaf.position.set(Math.cos(a) * 0.075, 0.38 + i * 0.1, Math.sin(a) * 0.075);
        leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        g.add(leaf);
      }
      S(g, 0.06, 0, 1.02, 0, acc, 1, 0.8, 1, "flower");
      S(g, 0.025, 0, 1.06, 0, matte(0xffd36b, 0.4));
      break;
    }
    case "globe": {
      C(g, 0.12, 0.13, 0.03, 0, 0.015, 0, dark, "base", 24);
      C(g, 0.016, 0.016, 0.52, 0, 0.29, 0, dark, "pole", 8);
      const arc = mesh(new TorusGeometry(0.155, 0.011, 8, 28, Math.PI), acc, "meridian");
      arc.position.y = 0.75;
      arc.rotation.z = Math.PI;
      g.add(arc);
      S(g, 0.14, 0, 0.75, 0, glossy(look.color, 0.6, 0.35), 1, 1, 1, "globe");
      for (const [x, y, z, sx] of [[0.05, 0.82, 0.12, 1], [-0.08, 0.7, 0.1, 0.8], [0.1, 0.68, -0.08, 0.9]] as const) {
        S(g, 0.05, x, y, z, matte(0x6fd08a, 0.7), sx, 0.8, 0.5, "land");
      }
      break;
    }
    case "hatStand": {
      C(g, 0.13, 0.14, 0.04, 0, 0.02, 0, dark, "base", 24);
      C(g, 0.02, 0.025, 1.5, 0, 0.77, 0, main, "pole", 10);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const hook = C(g, 0.009, 0.009, 0.1, Math.cos(a) * 0.055, 1.38 - i * 0.07, Math.sin(a) * 0.055, acc, "hook", 6);
        hook.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
      }
      C(g, 0.08, 0.08, 0.07, 0, 1.55, 0, acc, "hat", 20);
      C(g, 0.13, 0.13, 0.01, 0, 1.515, 0, acc, "brim", 24);
      S(g, 0.045, 0.1, 1.2, 0.0, matte(0xff8fb1, 0.6), 1, 1.2, 1, "bag");
      B(g, 0.05, 0.22, 0.03, -0.08, 1.15, 0.0, matte(0x6bb8ff, 0.6));
      break;
    }
    case "vaseStand": {
      C(g, 0.07, 0.11, 0.8, 0, 0.4, 0, main, "pedestal", 20);
      C(g, 0.13, 0.13, 0.03, 0, 0.815, 0, acc, "top", 24);
      const profile = [[0.0, 0], [0.07, 0.02], [0.1, 0.1], [0.085, 0.2], [0.04, 0.26], [0.05, 0.3]].map(([x, y]) => new Vector2(x, y));
      const vase = mesh(new LatheGeometry(profile, 24), glossy(look.accent, 0.9, 0.2, true), "vase");
      vase.position.y = 0.83;
      g.add(vase);
      const cols = [0xff8fb1, 0xffd36b, 0xa88bf0];
      cols.forEach((c, i) => {
        const a = (i / 3) * Math.PI * 2;
        const stem = C(g, 0.006, 0.006, 0.3, Math.cos(a) * 0.04, 1.03, Math.sin(a) * 0.04, matte(0x4fa66a, 0.6), "stem", 6);
        stem.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
        S(g, 0.045, Math.cos(a) * 0.085, 1.12, Math.sin(a) * 0.085, matte(c, 0.5), 1, 0.8, 1, "bloom");
      });
      break;
    }
  }
  // 確認有查表（新增家具忘了登記尺寸會在這裡炸出來）
  void FURNITURE_KINDS[look.kind];
  shadowAll(g, true);
  return g;
}

// ====================================================================
// 寵物（原點在腳下，面向 +z，高約 0.6）
// ====================================================================
export function buildPet(look: PetLook): Group {
  const g = new Group();
  g.name = `pet-${look.kind}`;
  // 毛茸茸：沒有塑膠的反光，邊緣有一圈柔和的絨毛光暈
  const fur = (color: string): MeshPhysicalMaterial => {
    const m = matte(color, 0.85);
    m.sheen = 1;
    m.sheenRoughness = 0.35;
    m.sheenColor = lighten(color, 0.55);
    return m;
  };
  const body = fur(look.color);
  const acc = fur(look.accent);
  const dark = glossy(0x2a2433, 0.8, 0.25);
  const pink = glossy(0xff9aa8, 0.3, 0.5);
  const orange = glossy(0xff9a3c, 0.4, 0.5);

  const head = (r: number, y: number, z: number): void => {
    S(g, r, 0, y, z, body, 1, 1, 1, "head");
  };
  const eyes = (y: number, z: number, gap = 0.055, r = 0.02): void => {
    for (const s of [-1, 1]) {
      S(g, r * 1.12, s * gap, y, z, dark, 1, 1.2, 0.6, "eye");
      S(g, r * 0.42, s * gap + 0.006, y + r * 0.5, z + r * 0.5, glossy(0xffffff, 0.9, 0.1), 1, 1, 1, "shine");
      S(g, r * 0.2, s * gap - 0.006, y - r * 0.4, z + r * 0.5, glossy(0xffffff, 0.9, 0.1), 1, 1, 1, "shine");
    }
  };
  const feet = (z = 0.07, gap = 0.1, mat: Material = body): void => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) S(g, 0.045, sx * gap, 0.035, sz * z, mat, 1, 0.7, 1.2, "foot");
  };

  switch (look.kind) {
    case "cat": {
      S(g, 0.17, 0, 0.21, -0.02, body, 1, 0.95, 1.15, "body");
      S(g, 0.1, 0, 0.17, 0.12, acc, 0.9, 1, 0.5, "chest");
      head(0.15, 0.43, 0.09);
      eyes(0.45, 0.22);
      S(g, 0.016, 0, 0.415, 0.235, pink, 1, 0.8, 0.8);
      for (const s of [-1, 1]) {
        const ear = mesh(new CylinderGeometry(0, 0.06, 0.12, 4), body, "ear");
        ear.position.set(s * 0.09, 0.57, 0.07);
        ear.rotation.z = -s * 0.25;
        const inner = mesh(new CylinderGeometry(0, 0.035, 0.08, 4), pink, "earInner");
        inner.position.set(s * 0.09, 0.565, 0.085);
        inner.rotation.z = -s * 0.25;
        g.add(ear, inner);
      }
      const tail = mesh(new TorusGeometry(0.1, 0.025, 8, 16, Math.PI * 1.3), body, "tail");
      tail.position.set(0, 0.2, -0.2);
      tail.rotation.set(0, Math.PI / 2, 0.4);
      g.add(tail);
      feet();
      break;
    }
    case "dog": {
      S(g, 0.17, 0, 0.21, -0.02, body, 1, 0.95, 1.2, "body");
      head(0.15, 0.43, 0.1);
      S(g, 0.065, 0, 0.39, 0.22, acc, 1, 0.8, 1, "snout");
      S(g, 0.02, 0, 0.405, 0.275, dark, 1.2, 0.8, 0.8, "nose");
      eyes(0.46, 0.225, 0.06);
      for (const s of [-1, 1]) {
        const ear = S(g, 0.07, s * 0.14, 0.42, 0.08, glossy(look.accent === "#ffffff" ? look.color : look.accent, 0.3, 0.55), 0.45, 1.2, 0.7, "ear");
        ear.rotation.z = s * 0.35;
      }
      const tail = C(g, 0.015, 0.03, 0.18, 0, 0.3, -0.23, body, "tail", 8);
      tail.rotation.x = -0.9;
      feet();
      break;
    }
    case "rabbit": {
      S(g, 0.16, 0, 0.19, -0.02, body, 1, 1, 1.1, "body");
      S(g, 0.1, 0, 0.15, 0.1, acc, 0.9, 1, 0.5, "chest");
      head(0.14, 0.4, 0.07);
      eyes(0.42, 0.2, 0.052, 0.019);
      S(g, 0.015, 0, 0.385, 0.21, pink, 1, 0.8, 0.8);
      for (const s of [-1, 1]) {
        const ear = mesh(new CylinderGeometry(0.035, 0.04, 0.26, 12), body, "ear");
        ear.position.set(s * 0.06, 0.62, 0.02);
        ear.rotation.z = -s * 0.12;
        const inner = mesh(new CylinderGeometry(0.018, 0.022, 0.2, 10), pink, "earInner");
        inner.position.set(s * 0.06, 0.62, 0.05);
        inner.rotation.z = -s * 0.12;
        g.add(ear, inner);
      }
      S(g, 0.055, 0, 0.2, -0.2, acc, 1, 1, 1, "tail");
      feet();
      break;
    }
    case "hamster": {
      S(g, 0.21, 0, 0.21, 0, body, 1, 0.95, 1, "body");
      S(g, 0.13, 0, 0.15, 0.13, acc, 0.9, 0.9, 0.6, "belly");
      eyes(0.34, 0.16, 0.07, 0.022);
      S(g, 0.018, 0, 0.3, 0.2, pink, 1, 0.8, 0.8);
      for (const s of [-1, 1]) {
        S(g, 0.045, s * 0.13, 0.27, 0.15, acc, 1, 0.9, 0.7, "cheek");
        S(g, 0.055, s * 0.12, 0.42, 0.0, body, 1, 1, 0.5, "ear");
        S(g, 0.03, s * 0.12, 0.42, 0.02, pink, 1, 1, 0.4, "earInner");
      }
      feet(0.06, 0.1);
      break;
    }
    case "bear": {
      S(g, 0.17, 0, 0.21, -0.02, body, 1, 0.95, 1.1, "body");
      S(g, 0.1, 0, 0.18, 0.1, acc, 0.9, 1, 0.5, "belly");
      head(0.15, 0.43, 0.09);
      S(g, 0.06, 0, 0.4, 0.21, acc, 1, 0.8, 0.9, "snout");
      S(g, 0.02, 0, 0.415, 0.255, dark, 1.2, 0.8, 0.8, "nose");
      eyes(0.46, 0.215, 0.06);
      for (const s of [-1, 1]) {
        S(g, 0.055, s * 0.115, 0.56, 0.05, body, 1, 1, 0.6, "ear");
        S(g, 0.03, s * 0.115, 0.56, 0.075, acc, 1, 1, 0.4, "earInner");
      }
      S(g, 0.04, 0, 0.17, -0.2, body, 1, 1, 1, "tail");
      feet();
      break;
    }
    case "duck": {
      S(g, 0.17, 0, 0.19, -0.02, body, 1, 0.85, 1.25, "body");
      head(0.11, 0.38, 0.1);
      const beak = S(g, 0.05, 0, 0.35, 0.2, orange, 1.1, 0.45, 1.1, "beak");
      beak.rotation.x = 0.1;
      eyes(0.41, 0.18, 0.05, 0.016);
      for (const s of [-1, 1]) S(g, 0.09, s * 0.16, 0.2, -0.02, acc, 0.35, 0.8, 1.2, "wing");
      const tail = mesh(new CylinderGeometry(0, 0.05, 0.1, 4), body, "tail");
      tail.position.set(0, 0.25, -0.26);
      tail.rotation.x = -1.2;
      g.add(tail);
      for (const s of [-1, 1]) S(g, 0.04, s * 0.07, 0.025, 0.03, orange, 1.2, 0.5, 1.5, "foot");
      break;
    }
    case "chick": {
      S(g, 0.17, 0, 0.19, -0.01, body, 1, 1, 1, "body");
      head(0.13, 0.37, 0.06);
      const beak = mesh(new CylinderGeometry(0, 0.035, 0.07, 4), orange, "beak");
      beak.position.set(0, 0.35, 0.2);
      beak.rotation.x = Math.PI / 2;
      g.add(beak);
      eyes(0.4, 0.17, 0.05, 0.017);
      for (const s of [-1, 1]) S(g, 0.06, s * 0.17, 0.22, 0.0, acc, 0.35, 1, 0.9, "wing");
      for (let i = -1; i <= 1; i++) S(g, 0.018, i * 0.025, 0.5, 0.06, body, 1, 1.6, 1, "tuft");
      for (const s of [-1, 1]) S(g, 0.035, s * 0.07, 0.02, 0.03, orange, 1.3, 0.4, 1.6, "foot");
      break;
    }
    case "penguin": {
      S(g, 0.15, 0, 0.26, 0, body, 1, 1.5, 1, "body");
      S(g, 0.11, 0, 0.24, 0.07, acc, 0.9, 1.5, 0.6, "belly");
      head(0.11, 0.53, 0.02);
      const beak = mesh(new CylinderGeometry(0, 0.03, 0.06, 4), orange, "beak");
      beak.position.set(0, 0.5, 0.14);
      beak.rotation.x = Math.PI / 2;
      g.add(beak);
      eyes(0.55, 0.115, 0.045, 0.016);
      S(g, 0.06, 0, 0.55, 0.0, acc, 1.2, 0.8, 0.6, "face");
      for (const s of [-1, 1]) {
        const fl = S(g, 0.08, s * 0.16, 0.28, 0.0, body, 0.3, 1.2, 0.8, "flipper");
        fl.rotation.z = s * 0.35;
        S(g, 0.04, s * 0.06, 0.02, 0.06, orange, 1.2, 0.4, 1.6, "foot");
      }
      break;
    }
    case "pig": {
      S(g, 0.18, 0, 0.21, -0.02, body, 1, 0.95, 1.15, "body");
      head(0.15, 0.4, 0.1);
      const snout = C(g, 0.055, 0.055, 0.045, 0, 0.385, 0.235, acc, "snout", 20);
      snout.rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) {
        S(g, 0.011, s * 0.02, 0.385, 0.26, dark, 1, 1.4, 0.6, "nostril");
        const ear = mesh(new CylinderGeometry(0, 0.06, 0.09, 3), glossy(look.accent, 0.3, 0.55), "ear");
        ear.position.set(s * 0.1, 0.54, 0.08);
        ear.rotation.set(0.5, 0, -s * 0.5);
        g.add(ear);
      }
      eyes(0.44, 0.225, 0.06, 0.018);
      const curl = mesh(new TorusGeometry(0.03, 0.01, 6, 14, Math.PI * 1.6), body, "tail");
      curl.position.set(0, 0.26, -0.22);
      g.add(curl);
      feet();
      break;
    }
    case "fox": {
      S(g, 0.15, 0, 0.2, -0.02, body, 0.95, 0.95, 1.25, "body");
      S(g, 0.09, 0, 0.17, 0.12, acc, 0.9, 1, 0.5, "chest");
      head(0.13, 0.4, 0.09);
      const snout = mesh(new CylinderGeometry(0.0, 0.065, 0.13, 6), acc, "snout");
      snout.position.set(0, 0.375, 0.2);
      snout.rotation.x = Math.PI / 2;
      g.add(snout);
      S(g, 0.017, 0, 0.375, 0.27, dark, 1, 0.8, 0.8, "nose");
      eyes(0.43, 0.195, 0.055, 0.017);
      for (const s of [-1, 1]) {
        const ear = mesh(new CylinderGeometry(0, 0.06, 0.15, 4), body, "ear");
        ear.position.set(s * 0.08, 0.56, 0.05);
        ear.rotation.z = -s * 0.2;
        const tip = mesh(new CylinderGeometry(0, 0.03, 0.06, 4), dark, "earTip");
        tip.position.set(s * 0.09, 0.62, 0.05);
        tip.rotation.z = -s * 0.2;
        g.add(ear, tip);
      }
      const tail = S(g, 0.09, 0, 0.26, -0.28, body, 0.8, 0.9, 1.9, "tail");
      tail.rotation.x = -0.5;
      S(g, 0.06, 0, 0.18, -0.4, acc, 0.9, 0.9, 1.2, "tailTip");
      feet(0.08, 0.08);
      break;
    }
  }
  shadowAll(g);
  g.scale.setScalar(1.05);
  return g;
}
