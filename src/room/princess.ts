import { Color, Group, Mesh, SphereGeometry, TorusGeometry, Vector3, type Material, type MeshStandardMaterial, type Object3D } from "three";
import type { SceneLooks } from "../shop/wardrobe.ts";
import type { PoseParams } from "./controller.ts";
import { clearGroup, disposeMaterial, limbGeometry, mesh, shadowAll, skinMaterial } from "./kit.ts";
import { deformHead, EYE_GAP_SCALE, faceGeometry, faceMaterial, faceTextures, HEAD_R, releaseFaceTextures, type FaceSpec, type MouthStyle } from "./face.ts";
import { BASE_SKULL_W, faceShapeOf, type FaceShapeId } from "./faceshape.ts";
import type { HairShape, SkirtShape } from "../shop/catalog.ts";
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

export type HairStyle = HairShape; // 預設髮型可以是商店裡的任何一種髮型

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
  mouth: MouthStyle;
  freckles: boolean;
  faceShape?: FaceShapeId; // 臉型；沒給就是鵝蛋臉（原本三位公主的臉型）
  skirt?: SkirtShape; // 預設裙子的款式；沒給就是 A 字裙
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
    faceW: 0.97,
    faceH: 1.03,
    eyeSize: 0.036,
    eyeGap: 0.079,
    mouth: "smile",
    freckles: false,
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
    faceW: 1.02,
    faceH: 1.0,
    eyeSize: 0.039,
    eyeGap: 0.085,
    mouth: "open",
    freckles: true,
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
    faceW: 0.94,
    faceH: 1.05,
    eyeSize: 0.033,
    eyeGap: 0.075,
    mouth: "smile",
    freckles: false,
  },
];

// 第四位是小朋友自己搭配的「我的公主」（見 src/design/design.ts），位置接在三位原創公主後面。
export const CUSTOM_INDEX = PRESETS.length;

// 相機要對準的身體部位（試穿時拉近用）
export type FocusPart = "all" | "head" | "upper" | "lower" | "feet";

export interface Princess {
  root: Group;
  // 某個部位目前在世界座標的位置（躺下、坐下時也會跟著動）
  anchor(part: FocusPart): Vector3;
  preset: PrincessPreset;
  apply(p: PoseParams, blink: number): void;
  // 換裝：沒有指定的部位會穿回公主原本的預設造型（洋裝、小皇冠、娃娃鞋與她自己的髮型）。
  setLooks(looks: SceneLooks): void;
  dispose(): void;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

// 這些髮絲垂在身體後方，躺下時要往頭部中心壓扁
const HAIR_BACK = new Set(["hairLong", "hairBob", "hairBraid", "hairPony", "hairTail", "hairCurl"]);
// 頭放大一點（Q 版比例），脖子拉長、四肢細長，才有「手辦」的俏皮與優雅。
const HEAD_SCALE = 1.25;
const HEAD_Y = 0.915;

// 一隻手：手掌、四根手指（微彎）與拇指。原點在手腕，往下延伸。
function buildHand(side: number, skin: Material): Group {
  const hand = new Group();
  hand.name = "handGroup";
  const palm = mesh(new SphereGeometry(0.03, 16, 12), skin, "hand");
  palm.scale.set(1.0, 1.15, 0.62);
  palm.position.y = -0.026;
  hand.add(palm);
  const lens = [0.044, 0.052, 0.048, 0.04];
  lens.forEach((len, i) => {
    const f = mesh(limbGeometry(len, 0.0072, 0.0092, 0, 0.5, 10), skin, "finger");
    f.position.set((i - 1.5) * 0.0148, -0.05 - len / 2 + 0.006, 0.002);
    f.rotation.x = -0.12 - i * 0.02; // 手指自然微彎
    hand.add(f);
  });
  const thumb = mesh(limbGeometry(0.036, 0.0085, 0.0105, 0, 0.5, 10), skin, "thumb");
  thumb.position.set(-side * 0.03, -0.03, 0.012);
  thumb.rotation.set(-0.35, 0, side * 0.55);
  hand.add(thumb);
  return hand;
}

export function createPrincess(preset: PrincessPreset, initial?: SceneLooks): Princess {
  const skin = skinMaterial(preset.skin);
  const earMat = skinMaterial(new Color(preset.skin).lerp(new Color(0xff9aa6), 0.18).getHex());

  // 公主出場時的預設穿著
  const defaults = {
    hair: { shape: preset.hairStyle, color: hex(preset.hair), tie: hex(preset.accent) },
    top: { style: "dress" as const, color: hex(preset.dress), trim: hex(preset.accent), pattern: "none" as const, patternColor: "#ffffff" },
    skirt: { shape: (preset.skirt ?? "aline") as SkirtShape, color: hex(preset.dress), trim: hex(preset.accent), pattern: "none" as const, patternColor: "#ffffff" },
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
  // 脖子短一點、粗一點（以前像一根細竹竿），下端微微外擴接到肩膀
  const neck = mesh(limbGeometry(0.25, 0.038, 0.049, 0.003, 0.15, 24), skin, "neck");
  neck.position.y = 0.655;
  body.add(neck);

  const shape = faceShapeOf(preset.faceShape);
  const widthK = shape.skullW / BASE_SKULL_W; // 髮型、頭飾、耳飾照鵝蛋臉做的，臉型不同要跟著橫向縮放
  const head = new Group();
  head.name = "head";
  head.position.y = HEAD_Y;
  head.scale.set(preset.faceW * HEAD_SCALE, preset.faceH * HEAD_SCALE, HEAD_SCALE);
  body.add(head);
  const skull = new SphereGeometry(HEAD_R, 56, 40);
  deformHead(skull, 0, shape);
  head.add(mesh(skull, skin, "face"));

  // 耳朵：小小的，耳垂粉粉的
  for (const side of [-1, 1]) {
    const ear = mesh(new SphereGeometry(0.03, 14, 10), earMat, "ear");
    ear.scale.set(0.42, 1, 0.78);
    ear.position.set(side * 0.168 * widthK, -0.03, -0.01);
    head.add(ear);
  }

  // 五官：畫在貼片上。睜眼／半閉／閉眼三張圖，眨眼時切換。
  const texSpec: FaceSpec = {
    skin: preset.skin,
    hair: preset.hair,
    eye: preset.eye,
    eyeSize: preset.eyeSize,
    eyeGap: preset.eyeGap,
    mouth: preset.mouth,
    freckles: preset.freckles,
    skullW: shape.skullW,
  };
  const faceTex = faceTextures(texSpec);
  let faceMat: MeshStandardMaterial | null = null;
  if (faceTex) {
    faceMat = faceMaterial(faceTex.open);
    const decal = mesh(faceGeometry(shape), faceMat, "faceDecal");
    decal.renderOrder = 2;
    head.add(decal);
  }
  let faceState = 0;

  const hairSlot = new Group();
  const hairBack: { m: Mesh; z: number; sz: number }[] = [];
  const glassesSlot = new Group();
  const headwearSlot = new Group();
  const earSlot = new Group();
  head.add(hairSlot, glassesSlot, headwearSlot, earSlot);
  // 頭收窄了，髮型、頭飾、耳飾（都是照圓頭做的）也跟著橫向收一點；頭髮保留一點蓬度，所以收得比頭少。
  hairSlot.scale.x = 0.93 * widthK;
  headwearSlot.scale.x = 0.93 * widthK;
  earSlot.scale.x = shape.skullW;

  // ---- 手臂 ----
  // 人偶的關節接縫：比膚色略深的一圈細線（手肘、手腕、膝蓋），像可動人偶關節的分模線
  const seamMat = skinMaterial(new Color(preset.skin).multiplyScalar(0.84).getHex());
  const seam = (r: number, y: number): Mesh => {
    const t = mesh(new TorusGeometry(r, 0.0016, 6, 28), seamMat, "jointSeam");
    t.rotation.x = Math.PI / 2;
    t.position.y = y;
    return t;
  };
  const arms: Group[] = [];
  const sleeveSlots: Group[] = [];
  const ringSlots: Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new Group();
    arm.name = side < 0 ? "armL" : "armR";
    arm.position.set(side * 0.165, 0.47, 0);
    // 上臂＋手肘＋前臂：手肘有一顆小關節，前臂自然地微微往前彎（以前整條手臂是一根直棒）
    const upper = mesh(limbGeometry(0.23, 0.0245, 0.034, 0.004, 0.7, 24), skin, "arm");
    upper.position.y = -0.11;
    const elbow = new Group();
    elbow.name = "elbow";
    elbow.position.y = -0.22;
    elbow.rotation.x = -0.08;
    elbow.add(mesh(new SphereGeometry(0.0262, 18, 12), skin, "elbowJoint"));
    const fore = mesh(limbGeometry(0.23, 0.0185, 0.0262, 0.004, 0.35, 24), skin, "forearm");
    fore.position.y = -0.108;
    elbow.add(fore, seam(0.0268, -0.004));
    const hand = buildHand(side, skin);
    hand.position.y = -0.213;
    elbow.add(hand, seam(0.0188, -0.206));
    const sleeveSlot = new Group();
    const ringSlot = new Group();
    ringSlot.position.y = 0.22; // 手環自己會往下 0.43；掛在手肘底下，才會跟著前臂的彎度走
    elbow.add(ringSlot);
    arm.add(upper, elbow, sleeveSlot);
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
    thigh.position.set(side * 0.072, 0, 0);
    const up = mesh(limbGeometry(0.46, 0.037, 0.056, 0.0, 0.3, 24), skin, "thigh");
    up.position.y = -0.215;
    const knee = new Group();
    knee.position.y = -0.43;
    knee.add(mesh(new SphereGeometry(0.0405, 18, 12), skin, "kneeJoint"), seam(0.0408, 0));
    const low = mesh(limbGeometry(0.46, 0.024, 0.04, 0.007, 0.62, 24), skin, "shin");
    low.position.y = -0.2;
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
    if (changed("hair", l.hair)) {
      fill(hairSlot, buildHair(l.hair ?? defaults.hair));
      // 躺下時垂在背後的髮絲要壓扁，不然會穿進床墊
      hairBack.length = 0;
      hairSlot.traverse((o: Object3D) => {
        if (o instanceof Mesh && HAIR_BACK.has(o.name)) hairBack.push({ m: o, z: o.position.z, sz: o.scale.z });
      });
    }
    if (changed("glasses", l.glasses)) {
      clearGroup(glassesSlot);
      if (l.glasses) fill(glassesSlot, buildGlasses(l.glasses, preset.eyeGap * EYE_GAP_SCALE, HEAD_R * shape.skullW));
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
    anchor(part: FocusPart): Vector3 {
      root.updateMatrixWorld(true);
      switch (part) {
        case "head":
          return head.localToWorld(new Vector3(0, 0.05, 0));
        case "upper":
          return body.localToWorld(new Vector3(0, 0.3, 0));
        case "lower":
          return body.localToWorld(new Vector3(0, -0.2, 0));
        case "feet":
          return shoeSlots[0].localToWorld(new Vector3(0, -0.43, 0.04));
        default:
          return body.localToWorld(new Vector3(0, 0.1, 0));
      }
    },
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
      // 躺下時頭微微抬起（像枕在枕頭上），頭變大後才不會陷進床墊
      head.position.z = 0.065 * Math.min(1, Math.max(0, (1 - p.skirtFlat) / 0.7));
      const hairK = Math.max(0.42, p.skirtFlat);
      for (const h of hairBack) {
        h.m.position.z = h.z * hairK;
        h.m.scale.z = h.sz * hairK;
      }
      if (skirtRef) {
        skirtRef.rotation.x = p.skirtTilt;
        skirtRef.scale.z = p.skirtFlat;
        // 躺下時裙子壓得很扁，大腿會從腰臀附近穿出來（看起來像兩個破洞）：整件裙子往上抬一點，剛好蓋住大腿
        skirtRef.position.z = 0.055 * Math.min(1, Math.max(0, (1 - p.skirtFlat) / 0.7));
      }
      if (faceMat && faceTex) {
        const next = blink > 0.66 ? 0 : blink > 0.3 ? 1 : 2;
        if (next !== faceState) {
          faceState = next;
          const t = next === 0 ? faceTex.open : next === 1 ? faceTex.half : faceTex.closed;
          faceMat.map = t;
          faceMat.emissiveMap = t;
        }
      }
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
      mats.forEach(disposeMaterial);
      releaseFaceTextures(faceTex);
    },
  };
}
