import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type Material,
  type Object3D,
} from "three";
import type { SceneLooks } from "../shop/wardrobe.ts";
import type { PoseParams } from "./controller.ts";
import { clearGroup, glossy, mesh, shadowAll } from "./kit.ts";
import {
  buildEarrings,
  buildGlasses,
  buildHair,
  buildHeadwear,
  buildNecklace,
  buildPants,
  buildRings,
  buildShoes,
  buildSkirt,
  buildTiara,
  buildTop,
  type BottomParts,
} from "./outfit.ts";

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
  // 換裝：沒有指定的部位會穿回公主原本的預設造型（洋裝、小皇冠、娃娃鞋與她自己的髮型）。
  setLooks(looks: SceneLooks): void;
  dispose(): void;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

export function createPrincess(preset: PrincessPreset, initial?: SceneLooks): Princess {
  const skin = glossy(preset.skin, 0.3, 0.5);
  const eyeMat = glossy(preset.eye, 0.9, 0.2);
  const white = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const blush = new MeshStandardMaterial({ color: 0xff9aa8, roughness: 0.9, transparent: true, opacity: 0.7 });
  const mouthMat = new MeshStandardMaterial({ color: 0xc65b6b, roughness: 0.6 });

  // 公主出場時的預設穿著
  const defaults = {
    hair: { shape: preset.hairStyle, color: hex(preset.hair), tie: hex(preset.accent) },
    top: { style: "dress" as const, color: hex(preset.dress), trim: hex(preset.accent), pattern: "none" as const, patternColor: "#ffffff" },
    skirt: { shape: "aline" as const, color: hex(preset.dress), trim: hex(preset.accent), pattern: "none" as const, patternColor: "#ffffff" },
    shoes: { type: "flat" as const, color: hex(preset.accent), sole: hex(preset.accent), trim: hex(preset.accent) },
  };

  const root = new Group();
  root.name = "princess";
  const body = new Group(); // 以骨盆為軸
  root.add(body);

  // 可換裝的位置：換裝時只清空與重建這些群組
  const topSlot = new Group();
  const bottomSlot = new Group();
  const necklaceSlot = new Group();
  body.add(topSlot, bottomSlot, necklaceSlot);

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

  const hairSlot = new Group();
  const glassesSlot = new Group();
  const headwearSlot = new Group();
  const earSlot = new Group();
  head.add(hairSlot, glassesSlot, headwearSlot, earSlot);

  // ---- 手臂 ----
  const arms: Group[] = [];
  const sleeveSlots: Group[] = [];
  const ringSlots: Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new Group();
    arm.name = side < 0 ? "armL" : "armR";
    arm.position.set(side * 0.18, 0.47, 0);
    const upper = mesh(new CapsuleGeometry(0.033, 0.36, 6, 10), skin, "arm");
    upper.position.y = -0.21;
    const hand = mesh(new SphereGeometry(0.04, 12, 10), skin, "hand");
    hand.position.y = -0.43;
    const sleeveSlot = new Group();
    const ringSlot = new Group();
    arm.add(upper, hand, sleeveSlot, ringSlot);
    body.add(arm);
    arms.push(arm);
    sleeveSlots.push(sleeveSlot);
    ringSlots.push(ringSlot);
  }

  // ---- 腿 ----
  const thighs: Group[] = [];
  const knees: Group[] = [];
  const thighPantsSlots: Group[] = [];
  const shinPantsSlots: Group[] = [];
  const shoeSlots: Group[] = [];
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
    const thighPants = new Group();
    const shinPants = new Group();
    const shoeSlot = new Group();
    knee.add(low, shinPants, shoeSlot);
    thigh.add(up, knee, thighPants);
    body.add(thigh);
    thighs.push(thigh);
    knees.push(knee);
    thighPantsSlots.push(thighPants);
    shinPantsSlots.push(shinPants);
    shoeSlots.push(shoeSlot);
  }

  let skirtRef: Group | null = null;
  const shown = new Map<string, string>(); // 每個位置目前穿的款式，沒變就不重建

  function fill(slot: Group, piece: Object3D): void {
    clearGroup(slot);
    shadowAll(piece);
    slot.add(piece);
  }

  function changed(key: string, value: unknown): boolean {
    const sig = JSON.stringify(value ?? null);
    if (shown.get(key) === sig) return false;
    shown.set(key, sig);
    return true;
  }

  function setLooks(l: SceneLooks): void {
    if (changed("hair", l.hair)) fill(hairSlot, buildHair(l.hair ?? defaults.hair));
    if (changed("glasses", l.glasses)) {
      clearGroup(glassesSlot);
      if (l.glasses) fill(glassesSlot, buildGlasses(l.glasses, preset.eyeGap));
    }
    if (changed("headwear", l.headwear)) fill(headwearSlot, l.headwear ? buildHeadwear(l.headwear) : buildTiara(preset.accent));
    if (changed("earring", l.earring)) {
      clearGroup(earSlot);
      if (l.earring) fill(earSlot, buildEarrings(l.earring));
    }
    if (changed("necklace", l.necklace)) {
      clearGroup(necklaceSlot);
      if (l.necklace) fill(necklaceSlot, buildNecklace(l.necklace));
    }
    if (changed("ring", l.ring)) {
      ringSlots.forEach(clearGroup);
      if (l.ring) buildRings(l.ring).forEach((r, i) => fill(ringSlots[i], r));
    }
    if (changed("top", l.top)) {
      const top = buildTop(l.top ?? defaults.top);
      fill(topSlot, top.body);
      top.arms.forEach((a, i) => fill(sleeveSlots[i], a));
    }
    if (changed("bottom", l.bottom)) {
      let parts: BottomParts;
      if (l.bottom?.kind === "pants") parts = buildPants(l.bottom.look);
      else parts = buildSkirt(l.bottom?.look ?? defaults.skirt);
      fill(bottomSlot, parts.body);
      for (let i = 0; i < 2; i++) {
        fill(thighPantsSlots[i], parts.thighs[i]);
        fill(shinPantsSlots[i], parts.shins[i]);
      }
      skirtRef = parts.skirt;
    }
    if (changed("shoes", l.shoes)) {
      buildShoes(l.shoes ?? defaults.shoes, preset.skin).forEach((s, i) => fill(shoeSlots[i], s));
    }
  }

  // 頭部、眼睛、手腳都要投射陰影
  shadowAll(head);
  shadowAll(neck);
  for (const g of [...arms, ...thighs]) shadowAll(g);
  setLooks(initial ?? { furniture: {} });

  return {
    root,
    preset,
    setLooks,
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
      if (skirtRef) {
        skirtRef.rotation.x = p.skirtTilt;
        skirtRef.scale.z = p.skirtFlat;
      }
      for (const e of eyes) e.scale.y = 1.3 * Math.max(0.1, blink);
    },
    dispose(): void {
      const mats = new Set<Material>();
      root.traverse((o: Object3D) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          const m = o.material as Material | Material[];
          (Array.isArray(m) ? m : [m]).forEach((x) => mats.add(x));
        }
      });
      mats.forEach((m) => m.dispose());
    },
  };
}
