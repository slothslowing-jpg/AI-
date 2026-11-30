// 廚房：接在客廳右邊（x 5～10），後牆靠著冰箱、水槽、爐子與吊櫃，中間是餐檯與兩張小凳子。
// 不碰 DOM（地板磁磚的貼圖由 scene 在瀏覽器裡貼上去），所以可以在 Node 裡直接建立。
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry, type Material } from "three";
import { cyl, glossy, matte, mesh, put, rbox, shadowAll, sphere } from "./kit.ts";
import { HOUSE, ISLAND, KITCHEN, STOOLS } from "./plan.ts";
import type { SeatId } from "./plan.ts";

export const KITCHEN_WALL_COLOR = 0xe3f6ee;
const WZ = HOUSE.minZ; // 後牆的室內面
const H = HOUSE.wallHeight;

export interface KitchenObjects {
  group: Group;
  floor: Group; // 地板（userData.kind = "floor"）：點了公主會走過去
  floorTop: MeshStandardMaterial; // 地板上面那一面，scene 會貼磁磚
  wall: MeshStandardMaterial; // 廚房那一段後牆
  seats: Partial<Record<SeatId, Group>>; // 兩張凳子（userData.kind = "stool1"/"stool2"）
  update(t: number): void; // 鍋子冒出來的蒸氣
}

// 長方體的 6 個面用不同材質：faceIndex 那一面是 face，其他是 side。
function faceBox(w: number, h: number, d: number, side: Material, face: Material, faceIndex: number): Mesh {
  const mats = [side, side, side, side, side, side];
  mats[faceIndex] = face;
  const m = new Mesh(new BoxGeometry(w, h, d), mats);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function createKitchen(): KitchenObjects {
  const group = new Group();
  group.name = "kitchen";

  const white = matte(0xffffff, 0.55);
  const cream = matte(0xfff6ee, 0.6);
  const mint = matte(0xa8e6cf, 0.6);
  const mintDark = matte(0x7fd1b2, 0.6);
  const pink = matte(0xffc2d6, 0.6);
  const wood = matte(0xd9a066, 0.7);
  const steel = glossy(0xdfe6ee, 0.9, 0.25);
  const dark = matte(0x4a4254, 0.5);
  const gold = glossy(0xffc86b, 0.9, 0.25);

  // ---- 地板：5 × 5.4 的一塊，貼磁磚 ----
  const floor = new Group();
  floor.name = "kitchenFloor";
  floor.userData.kind = "floor";
  const floorSide = new MeshStandardMaterial({ color: 0xcfe9dc, roughness: 0.9 });
  const floorTop = new MeshStandardMaterial({ color: 0xf2fbf6, roughness: 0.55 });
  const w = KITCHEN.maxX - KITCHEN.minX;
  const d = KITCHEN.maxZ - KITCHEN.minZ;
  const slab = faceBox(w, 0.05, d, floorSide, floorTop, 2);
  slab.castShadow = false;
  slab.position.set((KITCHEN.minX + KITCHEN.maxX) / 2, -0.025, (KITCHEN.minZ + KITCHEN.maxZ) / 2);
  floor.add(slab);
  group.add(floor);

  // ---- 後牆（廚房這一段）與線板 ----
  const wallW = KITCHEN.maxX + 0.15 - KITCHEN.minX; // 一路延伸到右邊的盡頭
  const wallMat = new MeshStandardMaterial({ color: KITCHEN_WALL_COLOR, roughness: 0.95 });
  const wallSide = new MeshStandardMaterial({ color: 0xf6e4ea, roughness: 0.95 });
  const wallCx = KITCHEN.minX + wallW / 2;
  group.add(put(faceBox(wallW, H, 0.15, wallSide, wallMat, 4), wallCx, H / 2, WZ - 0.075));
  group.add(put(rbox(wallW, 0.2, 0.09, white, "baseboard", 0.03), wallCx, 0.1, WZ + 0.045));
  group.add(put(rbox(wallW, 0.07, 0.12, white, "crown", 0.025), wallCx, H - 0.035, WZ + 0.06));
  // 客廳與廚房交界的牆柱
  group.add(put(rbox(0.16, H, 0.16, white, "pilaster", 0.03), KITCHEN.minX, H / 2, WZ + 0.08));

  const tops: Mesh[] = [];
  const handle = (x: number, y: number, z: number, vertical = false): void => {
    const h = cyl(0.014, 0.014, 0.12, gold, 10, "handle");
    if (!vertical) h.rotation.z = Math.PI / 2;
    group.add(put(h, x, y, z));
  };
  const knob = (x: number, y: number, z: number): void => {
    group.add(put(sphere(0.022, gold, "knob"), x, y, z));
  };

  // ---- 冰箱：粉紅色、上下兩扇門 ----
  const FX = 5.6;
  group.add(put(rbox(0.9, 1.95, 0.75, glossy(0xffc2d6, 0.6, 0.3), "fridge", 0.06), FX, 0.975, WZ + 0.4));
  group.add(put(rbox(0.88, 0.02, 0.02, dark, "fridgeGap", 0.005), FX, 1.42, WZ + 0.78));
  group.add(put(rbox(0.035, 0.34, 0.05, steel, "fridgeHandle", 0.015), FX + 0.34, 1.7, WZ + 0.8));
  group.add(put(rbox(0.035, 0.5, 0.05, steel, "fridgeHandle", 0.015), FX + 0.34, 0.98, WZ + 0.8));
  const heartMagnet = sphere(0.045, matte(0xff6f9c, 0.6), "magnet", 1, 1, 0.4);
  group.add(put(heartMagnet, FX - 0.2, 1.75, WZ + 0.78));
  group.add(put(rbox(0.14, 0.17, 0.01, matte(0xfff6a8, 0.8), "note", 0.004), FX - 0.05, 1.62, WZ + 0.78));
  group.add(put(sphere(0.04, matte(0x7ad37f, 0.6), "magnet", 1, 1, 0.4), FX + 0.12, 1.8, WZ + 0.78));
  // 冰箱上方的圓形掛鐘（鐘面朝 +z）
  const clock = new Group();
  clock.add(cyl(0.17, 0.17, 0.04, matte(0xffffff, 0.5), 32, "clockFace"));
  const rim = new Mesh(new TorusGeometry(0.17, 0.022, 10, 32), glossy(0xff8fb1, 0.7, 0.3));
  rim.rotation.x = Math.PI / 2;
  clock.add(rim);
  clock.rotation.x = Math.PI / 2;
  group.add(put(clock, FX, 2.17, WZ + 0.05));
  group.add(put(rbox(0.014, 0.1, 0.014, dark, "clockHand", 0.004), FX, 2.2, WZ + 0.085));
  group.add(put(rbox(0.07, 0.014, 0.014, dark, "clockHand", 0.004), FX + 0.025, 2.17, WZ + 0.085));

  // ---- 流理台三段：水槽、爐子、備料檯。櫃身薄荷色、檯面白色 ----
  const CZ = WZ + 0.35; // 櫃子中心的 z
  const counter = (cx: number, width: number, name: string): void => {
    group.add(put(rbox(width, 0.88, 0.7, mint, name, 0.04), cx, 0.44, CZ));
    group.add(put(rbox(width, 0.1, 0.1, mintDark, "kick", 0.02), cx, 0.05, WZ + 0.62));
    const top = rbox(width + 0.04, 0.07, 0.76, white, "countertop", 0.025);
    group.add(put(top, cx, 0.915, WZ + 0.38));
    tops.push(top);
  };
  const doors = (cx: number, width: number, n: number): void => {
    const dw = (width - 0.08) / n - 0.02;
    for (let i = 0; i < n; i++) {
      const x = cx - (width - 0.08) / 2 + ((width - 0.08) / n) * (i + 0.5);
      group.add(put(rbox(dw, 0.7, 0.03, cream, "cabinetDoor", 0.02), x, 0.46, WZ + 0.715));
      knob(x + (i % 2 === 0 ? 1 : -1) * (dw / 2 - 0.07), 0.66, WZ + 0.745);
    }
  };

  // 水槽櫃（x 6.1～7.5）
  const SX = 6.8;
  counter(SX, 1.4, "sinkCabinet");
  doors(SX, 1.4, 2);
  group.add(put(rbox(0.78, 0.025, 0.44, glossy(0x9fd4ff, 0.9, 0.15), "sinkWater", 0.01), SX, 0.956, WZ + 0.4));
  group.add(put(rbox(0.86, 0.02, 0.52, steel, "sinkRim", 0.008), SX, 0.953, WZ + 0.4));
  group.add(put(cyl(0.02, 0.022, 0.32, steel, 14, "faucet"), SX, 1.12, WZ + 0.1));
  const spout = cyl(0.016, 0.016, 0.2, steel, 12, "faucetSpout");
  spout.rotation.x = Math.PI / 2;
  group.add(put(spout, SX, 1.27, WZ + 0.2));
  group.add(put(sphere(0.026, steel, "faucetTip"), SX, 1.27, WZ + 0.3));
  group.add(put(cyl(0.012, 0.012, 0.08, glossy(0xff8fb1, 0.8, 0.3), 10, "faucetLever"), SX + 0.07, 1.26, WZ + 0.1));
  // 窗戶：白色窗框、發亮的天空與兩朵雲、窗台上的小盆栽
  const sky = new MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0x8fcfff, emissiveIntensity: 0.55, roughness: 0.3 });
  group.add(put(rbox(1.3, 0.95, 0.1, white, "windowFrame", 0.04), SX, 1.72, WZ + 0.05));
  group.add(put(mesh(new BoxGeometry(1.08, 0.73, 0.02), sky, "windowSky"), SX, 1.72, WZ + 0.1));
  group.add(put(rbox(0.06, 0.73, 0.07, white, "muntin", 0.02), SX, 1.72, WZ + 0.11));
  group.add(put(rbox(1.08, 0.06, 0.07, white, "muntin", 0.02), SX, 1.72, WZ + 0.11));
  for (const [cx, cy] of [[-0.28, 1.9], [0.3, 1.85]] as const) {
    const cloud = sphere(0.09, matte(0xffffff, 0.9), "cloud", 1.5, 0.8, 0.12);
    group.add(put(cloud, SX + cx, cy, WZ + 0.115));
  }
  group.add(put(rbox(1.42, 0.06, 0.2, white, "sill", 0.025), SX, 1.22, WZ + 0.12));
  const pot = new Group();
  pot.add(put(cyl(0.06, 0.05, 0.09, matte(0xffd36b, 0.6), 16, "pot"), 0, 0.045, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leaf = sphere(0.04, matte(0x7ad37f, 0.6), "leaf", 0.6, 1.7, 0.3);
    leaf.position.set(Math.cos(a) * 0.035, 0.14, Math.sin(a) * 0.035);
    leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    pot.add(leaf);
  }
  group.add(put(pot, SX - 0.45, 1.25, WZ + 0.13));
  // 窗前的短簾（荷葉邊）
  group.add(put(rbox(1.42, 0.2, 0.04, matte(0xffb3c8, 0.7), "valance", 0.02), SX, 2.12, WZ + 0.12));
  for (let i = 0; i < 7; i++) {
    group.add(put(sphere(0.1, matte(0xffb3c8, 0.7), "valanceScallop", 1, 0.8, 0.3), SX - 0.6 + i * 0.2, 2.02, WZ + 0.13));
  }

  // 爐子（x 7.5～8.4）：黑色爐面、四個爐口、旋鈕、烤箱門
  const TX = 7.95;
  group.add(put(rbox(0.9, 0.88, 0.7, white, "stove", 0.04), TX, 0.44, CZ));
  group.add(put(rbox(0.94, 0.05, 0.76, dark, "stoveTop", 0.02), TX, 0.905, WZ + 0.38));
  for (const [bx, bz] of [[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]] as const) {
    const ring = new Mesh(new TorusGeometry(0.1, 0.014, 8, 24), matte(0x8a8294, 0.4));
    ring.rotation.x = Math.PI / 2;
    group.add(put(ring, TX + bx, 0.935, WZ + 0.38 + bz));
  }
  for (let i = 0; i < 4; i++) {
    const kb = cyl(0.025, 0.025, 0.03, glossy(0xff8fb1, 0.8, 0.3), 12, "stoveKnob");
    kb.rotation.x = Math.PI / 2;
    group.add(put(kb, TX - 0.3 + i * 0.2, 0.8, WZ + 0.72));
  }
  group.add(put(rbox(0.74, 0.46, 0.03, glossy(0x5c5468, 0.9, 0.2), "ovenDoor", 0.02), TX, 0.43, WZ + 0.715));
  group.add(put(rbox(0.5, 0.025, 0.03, steel, "ovenHandle", 0.01), TX, 0.64, WZ + 0.75));
  // 抽油煙機：斜斜的罩子加煙囪
  group.add(put(cyl(0.18, 0.46, 0.3, glossy(0xdfe6ee, 0.8, 0.3), 20, "hood"), TX, 1.62, WZ + 0.32));
  group.add(put(rbox(0.3, 0.6, 0.3, glossy(0xdfe6ee, 0.8, 0.3), "chimney", 0.04), TX, 2.1, WZ + 0.2));
  // 鍋子（冒蒸氣）與水壺
  const potBody = new Group();
  potBody.add(put(cyl(0.13, 0.12, 0.15, glossy(0xff8fb1, 0.8, 0.3), 20, "cookPot"), 0, 0.075, 0));
  potBody.add(put(cyl(0.135, 0.135, 0.02, glossy(0xffd36b, 0.8, 0.3), 20, "cookLid"), 0, 0.16, 0));
  potBody.add(put(sphere(0.025, gold, "lidKnob"), 0, 0.2, 0));
  for (const sx of [-1, 1]) potBody.add(put(sphere(0.02, gold, "potHandle", 1.8, 0.8, 0.8), sx * 0.15, 0.1, 0));
  group.add(put(potBody, TX - 0.2, 0.93, WZ + 0.38 - 0.16));
  const kettle = new Group();
  kettle.add(put(sphere(0.11, glossy(0xa8e6cf, 0.8, 0.3), "kettle", 1, 0.9, 1), 0, 0.1, 0));
  const kSpout = cyl(0.012, 0.02, 0.12, glossy(0xa8e6cf, 0.8, 0.3), 10, "kettleSpout");
  kSpout.rotation.z = -0.9;
  kettle.add(put(kSpout, 0.13, 0.16, 0));
  kettle.add(put(sphere(0.022, gold, "kettleKnob"), 0, 0.22, 0));
  group.add(put(kettle, TX + 0.2, 0.93, WZ + 0.38 + 0.16));
  // 蒸氣：三團半透明的白色小球，慢慢往上飄、變淡
  const steam: Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const m = new MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, roughness: 1, depthWrite: false });
    const puff = sphere(0.06, m, "steam");
    group.add(puff);
    steam.push(puff);
  }

  // 備料檯（x 8.4～9.9）：三層抽屜，檯面上有砧板、水果籃與罐子
  const PX = 9.15;
  counter(PX, 1.5, "prepCabinet");
  for (let i = 0; i < 3; i++) {
    group.add(put(rbox(1.4, 0.2, 0.03, cream, "drawer", 0.02), PX, 0.7 - i * 0.22, WZ + 0.715));
    knob(PX, 0.7 - i * 0.22, WZ + 0.745);
  }
  group.add(put(rbox(0.46, 0.03, 0.3, wood, "cuttingBoard", 0.012), PX - 0.35, 0.965, WZ + 0.4));
  group.add(put(sphere(0.07, matte(0xff6f6f, 0.5), "tomato"), PX - 0.42, 1.03, WZ + 0.4));
  group.add(put(sphere(0.06, matte(0xffa94d, 0.5), "orange"), PX - 0.28, 1.02, WZ + 0.42));
  const basket = new Group();
  basket.add(put(cyl(0.17, 0.12, 0.1, matte(0xe0b070, 0.8), 20, "basket"), 0, 0.05, 0));
  for (const [fx, fy, fz, c] of [[-0.06, 0.12, 0, 0xff6f6f], [0.06, 0.12, 0.02, 0xffd36b], [0, 0.13, -0.06, 0x9be36b], [0.0, 0.15, 0.05, 0xff9ebb]] as const) {
    basket.add(put(sphere(0.06, matte(c, 0.5), "fruit"), fx, fy, fz));
  }
  group.add(put(basket, PX + 0.35, 0.95, WZ + 0.4));
  for (let i = 0; i < 3; i++) {
    const jar = new Group();
    jar.add(put(cyl(0.05, 0.05, 0.14 + i * 0.03, glossy([0xffc2d6, 0xa8e6cf, 0xffe28a][i], 0.8, 0.2), 16, "jar"), 0, 0.07 + i * 0.015, 0));
    jar.add(put(cyl(0.055, 0.055, 0.025, gold, 16, "jarLid"), 0, 0.15 + i * 0.03, 0));
    group.add(put(jar, PX + 0.05 + i * 0.13, 0.95, WZ + 0.2));
  }
  // 吊櫃（備料檯上方）
  group.add(put(rbox(1.5, 0.7, 0.36, mint, "wallCabinet", 0.04), PX, 1.8, WZ + 0.18));
  for (const sx of [-1, 1]) {
    group.add(put(rbox(0.7, 0.62, 0.03, cream, "wallCabinetDoor", 0.02), PX + sx * 0.36, 1.8, WZ + 0.375));
    knob(PX + sx * 0.06, 1.62, WZ + 0.405);
  }

  // ---- 餐檯（島台）：粉紅櫃身、白色檯面，往凳子那一側多伸出一點 ----
  const IZ = ISLAND.z;
  group.add(put(rbox(ISLAND.width - 0.1, 0.88, ISLAND.depth - 0.1, pink, "island", 0.05), ISLAND.x, 0.44, IZ + 0.05));
  group.add(put(rbox(ISLAND.width + 0.16, 0.07, ISLAND.depth + 0.2, white, "islandTop", 0.03), ISLAND.x, 0.915, IZ));
  group.add(put(rbox(ISLAND.width - 0.2, 0.08, ISLAND.depth - 0.2, mintDark, "islandKick", 0.02), ISLAND.x, 0.05, IZ + 0.05));
  for (let i = 0; i < 3; i++) {
    const px = ISLAND.x - 0.7 + i * 0.7;
    group.add(put(rbox(0.56, 0.6, 0.02, cream, "islandPanel", 0.015), px, 0.46, IZ + ISLAND.depth / 2 + 0.01));
    knob(px, 0.7, IZ + ISLAND.depth / 2 + 0.035);
  }
  // 餐檯上：花瓶、茶壺、盤子與杯子蛋糕
  const vase = new Group();
  vase.add(put(cyl(0.05, 0.07, 0.18, glossy(0x9fd4ff, 0.9, 0.2), 16, "vase"), 0, 0.09, 0));
  for (const [dx, dy, c] of [[-0.05, 0.25, 0xff8fb1], [0.05, 0.27, 0xffd36b], [0, 0.31, 0xffffff]] as const) {
    vase.add(put(cyl(0.006, 0.006, dy - 0.15, matte(0x7ad37f, 0.6), 6, "stem"), dx, 0.15 + (dy - 0.15) / 2, 0));
    vase.add(put(sphere(0.05, matte(c, 0.6), "flowerHead", 1, 0.7, 1), dx, dy, 0));
  }
  group.add(put(vase, ISLAND.x - 0.7, 0.95, IZ));
  const teapot = new Group();
  teapot.add(put(sphere(0.1, glossy(0xffc2d6, 0.8, 0.3), "teapot", 1, 0.85, 1), 0, 0.09, 0));
  teapot.add(put(sphere(0.025, gold, "teapotKnob"), 0, 0.2, 0));
  const tSpout = cyl(0.01, 0.02, 0.12, glossy(0xffc2d6, 0.8, 0.3), 10, "teapotSpout");
  tSpout.rotation.z = -0.9;
  teapot.add(put(tSpout, 0.13, 0.12, 0));
  group.add(put(teapot, ISLAND.x + 0.05, 0.95, IZ));
  for (let i = 0; i < 2; i++) {
    const cake = new Group();
    cake.add(put(cyl(0.12, 0.12, 0.012, white, 20, "plate"), 0, 0.006, 0));
    cake.add(put(cyl(0.05, 0.04, 0.05, matte(0xe8b27a, 0.7), 14, "cupcake"), 0, 0.04, 0));
    cake.add(put(sphere(0.055, matte(i === 0 ? 0xff9ebb : 0xfff0f5, 0.6), "frosting", 1, 0.8, 1), 0, 0.09, 0));
    cake.add(put(sphere(0.016, matte(0xff6f6f, 0.5), "cherry"), 0, 0.14, 0));
    group.add(put(cake, ISLAND.x + 0.55 + i * 0.3, 0.95, IZ + 0.12 - i * 0.2));
  }

  // ---- 兩張圓凳子（在餐檯後面，坐的人面向 +z）----
  const seats: Partial<Record<SeatId, Group>> = {};
  STOOLS.forEach((s, i) => {
    const stool = new Group();
    stool.name = `stool${i + 1}`;
    stool.userData.kind = `stool${i + 1}`;
    stool.position.set(s.x, 0, s.z);
    stool.add(put(cyl(0.22, 0.22, 0.07, matte(i === 0 ? 0xff9ebb : 0xffd36b, 0.7), 28, "stoolSeat"), 0, s.seatTop - 0.035, 0));
    stool.add(put(cyl(0.2, 0.2, 0.03, mintDark, 28, "stoolBase"), 0, s.seatTop - 0.085, 0));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = cyl(0.018, 0.022, s.seatTop - 0.09, wood, 8, "stoolLeg");
      leg.position.set(Math.cos(a) * 0.15, (s.seatTop - 0.09) / 2, Math.sin(a) * 0.15);
      leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
      stool.add(leg);
    }
    const ring = new Mesh(new TorusGeometry(0.16, 0.011, 6, 24), wood);
    ring.rotation.x = Math.PI / 2;
    stool.add(put(ring, 0, 0.17, 0));
    group.add(stool);
    seats[`stool${i + 1}` as SeatId] = stool;
  });

  // 水槽前的小地墊
  for (const [r, h, c, name] of [[0.5, 0.015, 0xffd9e6, "kitchenMat"], [0.34, 0.018, 0xffffff, "kitchenMatInner"]] as const) {
    const m = cyl(r, r, h, matte(c, 1), 36, name);
    m.scale.set(1, 1, 0.55);
    group.add(put(m, SX, h / 2, WZ + 1.2));
  }

  shadowAll(group, true);
  slab.castShadow = false;
  for (const t of tops) t.castShadow = false;
  for (const p of steam) {
    p.castShadow = false;
    p.receiveShadow = false;
  }

  return {
    group,
    floor,
    floorTop,
    wall: wallMat,
    seats,
    update(t: number): void {
      steam.forEach((p, i) => {
        const k = (t * 0.45 + i / steam.length) % 1;
        p.position.set(TX - 0.2 + Math.sin(t * 1.3 + i * 2) * 0.04, 1.12 + k * 0.5, WZ + 0.38 - 0.16);
        p.scale.setScalar(0.6 + k * 0.9);
        (p.material as MeshStandardMaterial).opacity = 0.5 * (1 - k);
      });
    },
  };
}
