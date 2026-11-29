import {
  CapsuleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";
import type { PoseParams } from "./controller.ts";

export type HairStyle = "long" | "twin" | "bun";

// 三位原創公主。每位的髮型、臉型、五官與配色都不同（見 docs/GDD.md 3.4）。
export interface PrincessPreset {
  id: string;
  name: string;
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  eye: number;
  dress: number; // 上衣與裙子主色（身體一律有衣服遮蔽，不露出軀幹）
  accent: number; // 鞋子、腰帶、髮飾
  faceW: number; // 臉型寬
  faceH: number; // 臉型高
  eyeSize: number;
  eyeGap: number;
}

export const PRESETS: PrincessPreset[] = [
  {
    id: "flower",
    name: "花花公主",
    skin: 0xf6cdb2,
    hair: 0x7a4a2f,
    hairStyle: "long",
    eye: 0x5a3a28,
    dress: 0xff8fb1,
    accent: 0xffd36b,
    faceW: 1.0,
    faceH: 1.0,
    eyeSize: 0.034,
    eyeGap: 0.075,
  },
  {
    id: "star",
    name: "星星公主",
    skin: 0xe2ac84,
    hair: 0x24202e,
    hairStyle: "twin",
    eye: 0x2f6f55,
    dress: 0x5fcfc0,
    accent: 0xfff1a8,
    faceW: 1.06,
    faceH: 0.96,
    eyeSize: 0.038,
    eyeGap: 0.082,
  },
  {
    id: "moon",
    name: "月亮公主",
    skin: 0xfae3d4,
    hair: 0xc9b8ec,
    hairStyle: "bun",
    eye: 0x7a58c4,
    dress: 0xa88bf0,
    accent: 0xf4f0ff,
    faceW: 0.96,
    faceH: 1.06,
    eyeSize: 0.03,
    eyeGap: 0.07,
  },
];

export interface Princess {
  root: Group;
  preset: PrincessPreset;
  apply(p: PoseParams, blink: number): void;
  dispose(): void;
}

function glossy(color: number, clearcoat = 0.45, roughness = 0.45): MeshPhysicalMaterial {
  // 收藏手辦般的光澤表面
  return new MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: 0.25 });
}

function mesh(geo: BufferGeometry, mat: Material, name?: string): Mesh {
  const m = new Mesh(geo, mat);
  if (name) m.name = name;
  return m;
}

export function createPrincess(preset: PrincessPreset): Princess {
  const skin = glossy(preset.skin, 0.3, 0.5);
  const hair = glossy(preset.hair, 0.7, 0.35);
  const dress = new MeshStandardMaterial({ color: preset.dress, roughness: 0.55 });
  const skirtMat = new MeshStandardMaterial({ color: preset.dress, roughness: 0.6, side: DoubleSide });
  const accent = glossy(preset.accent, 0.8, 0.3);
  const eyeMat = glossy(preset.eye, 0.9, 0.2);
  const white = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const blush = new MeshStandardMaterial({ color: 0xff9aa8, roughness: 0.9, transparent: true, opacity: 0.7 });
  const mouthMat = new MeshStandardMaterial({ color: 0xc65b6b, roughness: 0.6 });

  const root = new Group();
  root.name = "princess";
  const body = new Group(); // 以骨盆為軸
  root.add(body);

  // ---- 軀幹：一律用衣服的顏色，胸口不會露出皮膚 ----
  const torso = mesh(new CapsuleGeometry(0.13, 0.3, 8, 18), dress, "torso");
  torso.position.y = 0.27;
  torso.scale.set(1, 1, 0.8);
  body.add(torso);

  const sash = mesh(new TorusGeometry(0.125, 0.02, 8, 24), accent, "sash");
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.08;
  body.add(sash);

  // ---- 裙子：掛在骨盆，會跟著大腿動作傾斜 ----
  const skirt = new Group();
  skirt.name = "skirt";
  skirt.position.y = 0.07;
  const skirtCone = mesh(new CylinderGeometry(0.14, 0.34, 0.5, 28, 1, true), skirtMat, "skirtCone");
  skirtCone.position.y = -0.25;
  const hem = mesh(new TorusGeometry(0.34, 0.012, 6, 32), accent, "hem");
  hem.rotation.x = Math.PI / 2;
  hem.position.y = -0.5;
  skirt.add(skirtCone, hem);
  body.add(skirt);

  // ---- 脖子與頭 ----
  const neck = mesh(new CapsuleGeometry(0.04, 0.1, 4, 10), skin, "neck");
  neck.position.y = 0.62;
  body.add(neck);

  const head = new Group();
  head.name = "head";
  head.position.y = 0.87;
  head.scale.set(preset.faceW, preset.faceH, 1);
  body.add(head);
  head.add(mesh(new SphereGeometry(0.2, 32, 24), skin, "face"));

  const eyes: Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = mesh(new SphereGeometry(preset.eyeSize, 16, 12), eyeMat, "eye");
    eye.position.set(side * preset.eyeGap, 0.0, 0.176);
    eye.scale.set(1, 1.3, 0.5);
    const shine = mesh(new SphereGeometry(0.01, 8, 6), white, "shine");
    shine.position.set(0.012, 0.016, 0.014);
    eye.add(shine);
    head.add(eye);
    eyes.push(eye);

    const cheek = mesh(new SphereGeometry(0.028, 12, 8), blush, "cheek");
    cheek.position.set(side * 0.115, -0.055, 0.15);
    cheek.scale.set(1, 0.7, 0.3);
    head.add(cheek);
  }
  const mouth = mesh(new TorusGeometry(0.026, 0.0045, 6, 14, Math.PI), mouthMat, "mouth");
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, -0.075, 0.185);
  head.add(mouth);

  // ---- 頭髮（三種髮型）----
  const cap = mesh(new SphereGeometry(0.215, 28, 16, 0, Math.PI * 2, 0, 1.2), hair, "hairCap");
  cap.position.y = 0.01;
  head.add(cap);
  const back = mesh(new SphereGeometry(0.222, 28, 18, 2.4, Math.PI * 2 - 1.6, 0, 1.95), hair, "hairBack");
  back.position.set(0, 0, -0.005);
  head.add(back);

  if (preset.hairStyle === "long") {
    const panel = mesh(new CapsuleGeometry(0.15, 0.42, 8, 16), hair, "hairLong");
    panel.scale.set(1, 1, 0.55);
    panel.position.set(0, -0.31, -0.13);
    head.add(panel);
  } else if (preset.hairStyle === "twin") {
    for (const side of [-1, 1]) {
      const tail = mesh(new CapsuleGeometry(0.06, 0.3, 8, 12), hair, "hairTail");
      tail.position.set(side * 0.25, -0.2, -0.04);
      tail.rotation.z = side * 0.18;
      const tie = mesh(new SphereGeometry(0.05, 12, 10), accent, "hairTie");
      tie.position.set(side * 0.22, 0.0, -0.03);
      head.add(tail, tie);
    }
  } else {
    const bun = mesh(new SphereGeometry(0.095, 18, 14), hair, "hairBun");
    bun.position.set(0, 0.25, -0.03);
    const band = mesh(new TorusGeometry(0.06, 0.012, 6, 16), accent, "bunBand");
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.2, -0.03);
    head.add(bun, band);
  }

  // ---- 小皇冠 ----
  const tiara = new Group();
  tiara.name = "tiara";
  tiara.rotation.x = 0.45;
  tiara.add(mesh(new TorusGeometry(0.218, 0.011, 6, 28, Math.PI * 0.75), accent, "tiaraBand"));
  tiara.children[0].rotation.z = Math.PI * 0.125;
  for (const a of [Math.PI * 0.35, Math.PI * 0.5, Math.PI * 0.65]) {
    const gem = mesh(new SphereGeometry(0.02, 10, 8), accent, "gem");
    gem.position.set(Math.cos(a) * 0.222, Math.sin(a) * 0.222, 0);
    tiara.add(gem);
  }
  head.add(tiara);

  // ---- 手臂（泡泡袖與衣服同色）----
  const arms: Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new Group();
    arm.name = side < 0 ? "armL" : "armR";
    arm.position.set(side * 0.18, 0.47, 0);
    const sleeve = mesh(new SphereGeometry(0.065, 14, 10), dress, "sleeve");
    const upper = mesh(new CapsuleGeometry(0.033, 0.36, 6, 10), skin, "arm");
    upper.position.y = -0.21;
    const hand = mesh(new SphereGeometry(0.04, 12, 10), skin, "hand");
    hand.position.y = -0.43;
    arm.add(sleeve, upper, hand);
    body.add(arm);
    arms.push(arm);
  }

  // ---- 腿與鞋 ----
  const thighs: Group[] = [];
  const knees: Group[] = [];
  for (const side of [-1, 1]) {
    const thigh = new Group();
    thigh.name = side < 0 ? "thighL" : "thighR";
    thigh.position.set(side * 0.075, 0, 0);
    const up = mesh(new CapsuleGeometry(0.052, 0.31, 6, 12), skin, "thigh");
    up.position.y = -0.215;
    const knee = new Group();
    knee.position.y = -0.43;
    const low = mesh(new CapsuleGeometry(0.042, 0.33, 6, 12), skin, "shin");
    low.position.y = -0.21;
    const shoe = mesh(new SphereGeometry(0.06, 14, 10), accent, "shoe");
    shoe.scale.set(1, 0.55, 1.55);
    shoe.position.set(0, -0.43, 0.04);
    knee.add(low, shoe);
    thigh.add(up, knee);
    body.add(thigh);
    thighs.push(thigh);
    knees.push(knee);
  }

  root.traverse((o: Object3D) => {
    if (o instanceof Mesh) o.castShadow = true;
  });

  return {
    root,
    preset,
    apply(p: PoseParams, blink: number): void {
      root.position.set(p.x, p.y, p.z);
      root.rotation.y = p.yaw;
      body.position.y = p.pelvisY;
      body.rotation.x = p.pitch;
      thighs[0].rotation.x = p.thighL;
      thighs[1].rotation.x = p.thighR;
      knees[0].rotation.x = p.kneeL;
      knees[1].rotation.x = p.kneeR;
      arms[0].rotation.x = p.armL;
      arms[1].rotation.x = p.armR;
      arms[0].rotation.z = 0.08;
      arms[1].rotation.z = -0.08;
      skirt.rotation.x = p.skirtTilt;
      skirt.scale.z = p.skirtFlat;
      for (const e of eyes) e.scale.y = 1.3 * Math.max(0.1, blink);
    },
    dispose(): void {
      const mats = new Set<Material>();
      root.traverse((o: Object3D) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          mats.add(o.material as Material);
        }
      });
      mats.forEach((m) => m.dispose());
    },
  };
}
