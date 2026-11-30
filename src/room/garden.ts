// 庭院：在屋子前面（z 2.4～6.8）。陽台石板、草地、石板小路、白色圍籬、花圃、櫻花樹與鞦韆、小池塘、花園長椅、蝴蝶。
// 不碰 DOM（草地與石板的貼圖由 scene 在瀏覽器裡貼上去），所以可以在 Node 裡直接建立。
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
} from "three";
import { cyl, glossy, matte, put, rbox, seeded, shadowAll, sphere } from "./kit.ts";
import { BENCH, OBSTACLES, POND, SWING, TREE, YARD } from "./plan.ts";
import type { SeatId } from "./plan.ts";

const PATIO_DEPTH = 0.8; // 緊貼著屋子的石板陽台
const LAWN_Z0 = YARD.minZ + PATIO_DEPTH;
const FENCE_Z = YARD.maxZ - 0.1;
const GATE = { minX: -0.15, maxX: 1.05 }; // 圍籬前面留一個門口，對著石板小路
const PATH_X = 0.45;

export interface GardenObjects {
  group: Group;
  patio: Group; // userData.kind = "floor"
  patioTop: MeshStandardMaterial;
  lawn: Group; // userData.kind = "floor"
  lawnTop: MeshStandardMaterial;
  seats: Partial<Record<SeatId, Group>>; // bench、swing
  update(t: number): void; // 蝴蝶、錦鯉、花瓣
}

function inObstacle(x: number, z: number, pad = 0.25): boolean {
  return OBSTACLES.some((o) => x > o.rect.minX - pad && x < o.rect.maxX + pad && z > o.rect.minZ - pad && z < o.rect.maxZ + pad);
}

export function createGarden(): GardenObjects {
  const group = new Group();
  group.name = "garden";
  const rnd = seeded(2024);

  const white = matte(0xffffff, 0.55);
  const wood = matte(0xd9a066, 0.7);
  const woodDark = matte(0xb97a48, 0.7);
  const dirt = matte(0xb98b5e, 0.95);

  // ---- 地面：陽台（石板）與草地，側面露出泥土，像一塊放在桌上的小庭院 ----
  const lawnTop = new MeshStandardMaterial({ color: 0x9fe08c, roughness: 0.95 });
  const patioTop = new MeshStandardMaterial({ color: 0xf1e3d3, roughness: 0.8 });
  const makeSlab = (name: string, z0: number, z1: number, top: MeshStandardMaterial): Group => {
    const g = new Group();
    g.name = name;
    g.userData.kind = "floor";
    const w = YARD.maxX - YARD.minX;
    const mats = [dirt, dirt, top, dirt, dirt, dirt];
    const m = new Mesh(new BoxGeometry(w, 0.3, z1 - z0), mats);
    m.position.set((YARD.minX + YARD.maxX) / 2, -0.15, (z0 + z1) / 2);
    m.receiveShadow = true;
    g.add(m);
    return g;
  };
  const patio = makeSlab("patio", YARD.minZ, LAWN_Z0, patioTop);
  const lawn = makeSlab("lawn", LAWN_Z0, YARD.maxZ, lawnTop);
  group.add(patio, lawn);

  // 石板小路：從陽台穿過草地到門口
  const stoneMat = matte(0xe7d8c6, 0.8);
  for (let i = 0; i < 7; i++) {
    const z = LAWN_Z0 + 0.35 + i * 0.52;
    const stone = cyl(0.27, 0.29, 0.03, stoneMat, 20, "stepStone");
    stone.scale.set(1.1 + (i % 2) * 0.1, 1, 0.8);
    group.add(put(stone, PATH_X + Math.sin(i * 1.7) * 0.12, 0.015, z));
  }

  // ---- 白色圍籬：前面與左右兩側（前面留出門口），用同一個網格重複排出來 ----
  const picketGeo = new BoxGeometry(0.1, 0.5, 0.035);
  const picketTip = new ConeGeometry(0.07, 0.1, 4);
  const pickets: { x: number; z: number }[] = [];
  for (let x = YARD.minX + 0.1; x <= YARD.maxX - 0.1; x += 0.22) if (x < GATE.minX || x > GATE.maxX) pickets.push({ x, z: FENCE_Z });
  const sides: { x: number; z: number }[] = [];
  for (let z = LAWN_Z0 + 0.1; z <= FENCE_Z - 0.2; z += 0.22) {
    sides.push({ x: YARD.minX + 0.08, z });
    sides.push({ x: YARD.maxX - 0.08, z });
  }
  const picketMesh = new InstancedMesh(picketGeo, white, pickets.length + sides.length);
  const tipMesh = new InstancedMesh(picketTip, white, pickets.length + sides.length);
  const dummy = new Object3D();
  [...pickets, ...sides].forEach((p, i) => {
    const alongZ = i >= pickets.length;
    dummy.position.set(p.x, 0.25, p.z);
    dummy.rotation.set(0, alongZ ? Math.PI / 2 : 0, 0);
    dummy.updateMatrix();
    picketMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 0.55;
    dummy.rotation.y = Math.PI / 4 + (alongZ ? Math.PI / 2 : 0);
    dummy.updateMatrix();
    tipMesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(picketMesh, tipMesh);
  const rail = (x0: number, x1: number, z0: number, z1: number, y: number): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const r = rbox(len, 0.05, 0.05, white, "rail", 0.012);
    r.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    r.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    group.add(r);
  };
  for (const y of [0.17, 0.38]) {
    rail(YARD.minX, GATE.minX, FENCE_Z, FENCE_Z, y);
    rail(GATE.maxX, YARD.maxX, FENCE_Z, FENCE_Z, y);
    rail(YARD.minX + 0.08, YARD.minX + 0.08, LAWN_Z0, FENCE_Z, y);
    rail(YARD.maxX - 0.08, YARD.maxX - 0.08, LAWN_Z0, FENCE_Z, y);
  }
  // 圍籬的柱子（頂端有小圓球）
  const postXs = [YARD.minX + 0.08, 2.5, 5.0, 7.5, YARD.maxX - 0.08];
  const gatePosts = [GATE.minX, GATE.maxX];
  for (const x of [...postXs, ...gatePosts]) {
    group.add(put(rbox(0.12, 0.66, 0.12, white, "fencePost", 0.025), x, 0.33, FENCE_Z));
    group.add(put(sphere(0.06, glossy(0xffc86b, 0.9, 0.25), "postBall"), x, 0.72, FENCE_Z));
  }
  for (const x of [YARD.minX + 0.08, YARD.maxX - 0.08]) {
    for (const z of [LAWN_Z0, (LAWN_Z0 + FENCE_Z) / 2]) {
      group.add(put(rbox(0.12, 0.66, 0.12, white, "fencePost", 0.025), x, 0.33, z));
      group.add(put(sphere(0.06, glossy(0xffc86b, 0.9, 0.25), "postBall"), x, 0.72, z));
    }
  }
  // 門口的兩盞小燈籠
  for (const x of gatePosts) {
    const lamp = new Group();
    lamp.add(put(cyl(0.03, 0.03, 0.2, woodDark, 8, "lampPole"), 0, 0.1, 0));
    lamp.add(put(sphere(0.085, new MeshStandardMaterial({ color: 0xfff1b8, emissive: 0xffd36b, emissiveIntensity: 0.9, roughness: 0.4 }), "lampBulb"), 0, 0.28, 0));
    group.add(put(lamp, x, 0.72, FENCE_Z));
  }

  // ---- 花圃：三個木框花圃，種滿五顏六色的花（每種零件各用一個網格重複排）----
  const flowerSpots: { x: number; y: number; z: number; c: Color }[] = [];
  const palette = [0xff8fb1, 0xffd36b, 0xffffff, 0xa88bf0, 0xff9a6b, 0x9fd4ff].map((c) => new Color(c));
  for (const o of OBSTACLES.filter((o) => o.id.startsWith("flowerbed"))) {
    const r = o.rect;
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const frame = (fw: number, fd: number, fx: number, fz: number): void => {
      group.add(put(rbox(fw, 0.22, fd, wood, "bedFrame", 0.03), fx, 0.11, fz));
    };
    frame(w, 0.06, (r.minX + r.maxX) / 2, r.minZ + 0.03);
    frame(w, 0.06, (r.minX + r.maxX) / 2, r.maxZ - 0.03);
    frame(0.06, d - 0.12, r.minX + 0.03, (r.minZ + r.maxZ) / 2);
    frame(0.06, d - 0.12, r.maxX - 0.03, (r.minZ + r.maxZ) / 2);
    group.add(put(rbox(w - 0.1, 0.16, d - 0.1, matte(0x8a5a3c, 1), "soil", 0.02), (r.minX + r.maxX) / 2, 0.1, (r.minZ + r.maxZ) / 2));
    const cols = Math.max(2, Math.floor(w / 0.2));
    const rows = Math.max(1, Math.floor((d - 0.15) / 0.2));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        flowerSpots.push({
          x: r.minX + 0.12 + ((w - 0.24) * (i + 0.5)) / cols + (rnd() - 0.5) * 0.06,
          y: 0.34 + rnd() * 0.16,
          z: r.minZ + 0.12 + ((d - 0.24) * (j + 0.5)) / rows + (rnd() - 0.5) * 0.06,
          c: palette[Math.floor(rnd() * palette.length)],
        });
      }
    }
  }
  const headMat = new MeshStandardMaterial({ roughness: 0.6 });
  const heads = new InstancedMesh(new SphereGeometry(0.075, 10, 7), headMat, flowerSpots.length);
  const centers = new InstancedMesh(new SphereGeometry(0.03, 8, 6), matte(0xffc531, 0.5), flowerSpots.length);
  const stems = new InstancedMesh(new CylinderGeometry(0.01, 0.012, 1, 5), matte(0x5fbf6a, 0.7), flowerSpots.length);
  flowerSpots.forEach((f, i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(f.x, f.y, f.z);
    dummy.scale.set(1, 0.6, 1);
    dummy.updateMatrix();
    heads.setMatrixAt(i, dummy.matrix);
    heads.setColorAt(i, f.c);
    dummy.position.set(f.x, f.y + 0.03, f.z + 0.03);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    centers.setMatrixAt(i, dummy.matrix);
    dummy.position.set(f.x, (f.y + 0.12) / 2, f.z);
    dummy.scale.set(1, f.y - 0.12, 1);
    dummy.updateMatrix();
    stems.setMatrixAt(i, dummy.matrix);
  });
  dummy.scale.set(1, 1, 1);
  group.add(heads, centers, stems);

  // ---- 小池塘：石頭圍邊、藍色水面、荷葉與荷花、兩條錦鯉 ----
  const pond = new Group();
  pond.name = "pond";
  pond.position.set(POND.x, 0, POND.z);
  pond.add(put(cyl(POND.r, POND.r, 0.1, matte(0x8f8a98, 0.9), 40, "pondBasin"), 0, 0.03, 0));
  const water = cyl(POND.r - 0.15, POND.r - 0.15, 0.02, new MeshStandardMaterial({ color: 0x8fd4ff, emissive: 0x5aa9e0, emissiveIntensity: 0.25, roughness: 0.12, metalness: 0.1 }), 40, "water");
  pond.add(put(water, 0, 0.085, 0));
  const stoneColors = [0xb9b3c4, 0xd0cad8, 0xa8a2b4];
  const stoneGeo = new SphereGeometry(0.16, 10, 7);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const s = new Mesh(stoneGeo, matte(stoneColors[i % 3], 0.9));
    s.scale.set(1.1 + (i % 3) * 0.2, 0.7, 0.9);
    s.position.set(Math.cos(a) * (POND.r - 0.05), 0.1, Math.sin(a) * (POND.r - 0.05));
    s.rotation.y = -a;
    s.name = "pondStone";
    pond.add(s);
  }
  for (const [lx, lz, lr] of [[-0.3, -0.15, 0.17], [0.28, 0.2, 0.2], [0.05, 0.42, 0.13]] as const) {
    pond.add(put(cyl(lr, lr, 0.012, matte(0x6fcf7a, 0.6), 20, "lilyPad"), lx, 0.1, lz));
  }
  const lotus = new Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petal = sphere(0.06, matte(i % 2 ? 0xff9ebb : 0xffc2d6, 0.6), "lotusPetal", 0.6, 1.4, 0.35);
    petal.position.set(Math.cos(a) * 0.05, 0.07, Math.sin(a) * 0.05);
    petal.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
    lotus.add(petal);
  }
  lotus.add(put(sphere(0.03, matte(0xffc531, 0.5), "lotusCore"), 0, 0.07, 0));
  pond.add(put(lotus, -0.3, 0.11, -0.15));
  const koi: Group[] = [];
  for (const c of [0xff8a4d, 0xffffff]) {
    const fish = new Group();
    fish.add(put(sphere(0.07, glossy(c, 0.6, 0.35), "koiBody", 1.8, 0.7, 0.9), 0, 0, 0));
    fish.add(put(sphere(0.04, glossy(c, 0.6, 0.35), "koiTail", 1, 0.2, 1.2), -0.15, 0, 0));
    fish.add(put(sphere(0.012, matte(0x2a2330, 0.5), "koiEye"), 0.1, 0.03, 0.035));
    fish.add(put(sphere(0.012, matte(0x2a2330, 0.5), "koiEye"), 0.1, 0.03, -0.035));
    pond.add(fish);
    koi.push(fish);
  }
  group.add(pond);

  // ---- 花園長椅（椅背在北側，坐的人面向鏡頭）----
  const bench = new Group();
  bench.name = "bench";
  bench.userData.kind = "bench";
  bench.position.set(BENCH.x, 0, BENCH.z);
  for (let i = 0; i < 3; i++) bench.add(put(rbox(BENCH.width, 0.04, 0.13, wood, "benchSlat", 0.015), 0, BENCH.seatTop - 0.02, -0.16 + i * 0.16));
  for (let i = 0; i < 3; i++) bench.add(put(rbox(BENCH.width, 0.1, 0.03, wood, "benchBack", 0.012), 0, 0.64 + i * 0.13, -BENCH.depth / 2 + 0.03));
  for (const sx of [-1, 1]) {
    bench.add(put(rbox(0.06, BENCH.seatTop, 0.46, woodDark, "benchLeg", 0.02), sx * (BENCH.width / 2 - 0.1), BENCH.seatTop / 2 - 0.02, 0));
    bench.add(put(rbox(0.06, 0.5, 0.05, woodDark, "benchPost", 0.015), sx * (BENCH.width / 2 - 0.1), 0.62, -BENCH.depth / 2 + 0.03));
    bench.add(put(rbox(0.07, 0.05, 0.4, woodDark, "benchArm", 0.02), sx * (BENCH.width / 2 - 0.1), 0.66, -0.05));
  }
  bench.add(put(rbox(0.5, 0.06, 0.36, matte(0xff9ebb, 0.8), "benchCushion", 0.03), -0.4, BENCH.seatTop + 0.02, -0.02));
  group.add(bench);

  // ---- 櫻花樹，樹枝上吊著鞦韆 ----
  const tree = new Group();
  tree.name = "tree";
  tree.position.set(TREE.x, 0, TREE.z);
  const bark = matte(0x9a6b4a, 0.9);
  tree.add(put(cyl(0.2, 0.3, 2.3, bark, 14, "trunk"), 0, 1.15, 0));
  tree.add(put(cyl(0.34, 0.36, 0.18, bark, 14, "trunkRoot"), 0, 0.06, 0));
  const branchLen = SWING.x - TREE.x + 0.45;
  const branch = cyl(0.06, 0.12, branchLen, bark, 10, "branch");
  branch.rotation.z = -Math.PI / 2;
  tree.add(put(branch, branchLen / 2, 2.3, 0));
  const blossom = [0xffb7d1, 0xffa3c4, 0xffc9dc, 0xff9ebb];
  const clumps: [number, number, number, number][] = [
    [0, 3.15, 0, 0.78], [-0.55, 2.85, 0.2, 0.6], [0.5, 2.9, -0.25, 0.62], [0.1, 3.5, 0.15, 0.55],
    [-0.35, 3.3, -0.4, 0.5], [0.6, 3.25, 0.35, 0.5], [1.05, 2.75, 0.0, 0.42], [-0.9, 3.0, -0.1, 0.4],
  ];
  clumps.forEach(([cx, cy, cz, r], i) => {
    tree.add(put(sphere(r, matte(blossom[i % blossom.length], 0.85), "blossomCrown", 1, 0.9, 1), cx, cy, cz));
  });
  group.add(tree);

  const swing = new Group();
  swing.name = "swing";
  swing.userData.kind = "swing";
  swing.position.set(SWING.x, 0, SWING.z);
  swing.add(put(rbox(SWING.width, 0.05, SWING.depth, matte(0xff9ebb, 0.7), "swingSeat", 0.02), 0, SWING.seatTop - 0.025, 0));
  swing.add(put(rbox(SWING.width + 0.02, 0.03, SWING.depth + 0.02, white, "swingEdge", 0.012), 0, SWING.seatTop - 0.06, 0));
  for (const sx of [-1, 1]) {
    swing.add(put(cyl(0.012, 0.012, 2.3 - SWING.seatTop, matte(0xe0b070, 0.8), 6, "swingRope"), sx * (SWING.width / 2 - 0.04), SWING.seatTop + (2.3 - SWING.seatTop) / 2, 0));
  }
  group.add(swing);

  // ---- 灌木、草叢與小白花（散落在草地上，避開小路、池塘與家具）----
  const bushMat = matte(0x6fcf7a, 0.85);
  for (const [bx, bz, br] of [[10.0, 5.6, 0.42], [10.05, 4.7, 0.34], [-5.0, 3.5, 0.36], [-4.95, 6.2, 0.4]] as const) {
    group.add(put(sphere(br, bushMat, "bush", 1, 0.85, 1), bx, br * 0.8, bz));
  }
  const tuftCount = 150;
  const tufts = new InstancedMesh(new ConeGeometry(0.035, 0.16, 5), matte(0x6fcf7a, 0.8), tuftCount);
  const daisies = new InstancedMesh(new SphereGeometry(0.035, 6, 5), matte(0xffffff, 0.6), 36);
  let nt = 0;
  let nd = 0;
  for (let tries = 0; tries < 2000 && (nt < tuftCount || nd < 36); tries++) {
    const x = YARD.minX + 0.3 + rnd() * (YARD.maxX - YARD.minX - 0.6);
    const z = LAWN_Z0 + 0.2 + rnd() * (FENCE_Z - LAWN_Z0 - 0.5);
    if (inObstacle(x, z, 0.15)) continue;
    if (Math.abs(x - (PATH_X + Math.sin(((z - LAWN_Z0) / 0.52) * 1.7) * 0.12)) < 0.45) continue;
    if (nd < 36 && rnd() < 0.2) {
      dummy.position.set(x, 0.04, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 0.5, 1);
      dummy.updateMatrix();
      daisies.setMatrixAt(nd++, dummy.matrix);
    } else if (nt < tuftCount) {
      dummy.position.set(x, 0.08, z);
      dummy.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6, (rnd() - 0.5) * 0.4);
      dummy.scale.set(1, 0.7 + rnd() * 0.8, 1);
      dummy.updateMatrix();
      tufts.setMatrixAt(nt++, dummy.matrix);
    }
  }
  tufts.count = nt;
  daisies.count = nd;
  dummy.scale.set(1, 1, 1);
  group.add(tufts, daisies);

  // ---- 會動的小東西：蝴蝶、飄落的花瓣 ----
  const butterflies: { g: Group; l: Mesh; r: Mesh; cx: number; cz: number; ax: number; az: number; sp: number; ph: number }[] = [];
  const wingColors = [0xffd36b, 0xa88bf0, 0xff9ebb];
  wingColors.forEach((c, i) => {
    const g = new Group();
    g.add(put(sphere(0.012, matte(0x4a4254, 0.5), "butterflyBody", 1, 1, 4), 0, 0, 0));
    const wingMat = new MeshStandardMaterial({ color: c, roughness: 0.6, side: DoubleSide });
    const mkWing = (sx: number): Mesh => {
      const pivot = new Mesh(new SphereGeometry(0.001, 3, 2), wingMat);
      const wing = sphere(0.075, wingMat, "butterflyWing", 1, 0.04, 0.8);
      wing.position.x = sx * 0.07;
      pivot.add(wing);
      g.add(pivot);
      return pivot;
    };
    const l = mkWing(1);
    const r = mkWing(-1);
    group.add(g);
    butterflies.push({ g, l, r, cx: [1.5, 5.2, -1.2][i], cz: [5.3, 5.8, 4.6][i], ax: 1.6 + i * 0.5, az: 0.7, sp: 0.5 + i * 0.13, ph: i * 2.1 });
  });
  const petals: Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const p = sphere(0.035, matte(0xffc2d6, 0.7), "petal", 1, 0.25, 0.7);
    petals.push(p);
    group.add(p);
  }

  shadowAll(group, true);
  for (const f of [patio, lawn]) f.traverse((o) => ((o as Mesh).castShadow = false));
  for (const x of [tufts, daisies, heads, centers, stems, tipMesh]) x.castShadow = false;
  for (const p of petals) {
    p.castShadow = false;
    p.receiveShadow = false;
  }
  for (const b of butterflies) b.g.traverse((o) => ((o as Mesh).castShadow = false));

  return {
    group,
    patio,
    patioTop,
    lawn,
    lawnTop,
    seats: { bench, swing },
    update(t: number): void {
      butterflies.forEach((b) => {
        const a = t * b.sp + b.ph;
        const x = b.cx + Math.sin(a) * b.ax;
        const z = b.cz + Math.cos(a * 1.3) * b.az;
        const dx = Math.cos(a) * b.ax * b.sp;
        const dz = -Math.sin(a * 1.3) * b.az * 1.3 * b.sp;
        b.g.position.set(x, 1.0 + Math.sin(a * 2.2) * 0.25, z);
        b.g.rotation.y = Math.atan2(dx, dz);
        const flap = Math.sin(t * 16 + b.ph) * 0.9;
        b.l.rotation.z = flap;
        b.r.rotation.z = -flap;
      });
      petals.forEach((p, i) => {
        const k = (t * 0.1 + i / petals.length) % 1;
        p.position.set(TREE.x + Math.sin(t * 0.7 + i * 1.9) * 0.9 + (i - 5) * 0.12, 3.1 - k * 3.05, TREE.z + Math.cos(t * 0.6 + i * 2.3) * 0.7);
        p.rotation.set(t + i, t * 0.7, i);
      });
      koi.forEach((f, i) => {
        const a = t * (0.5 + i * 0.2) + i * 3;
        const rr = 0.35 + i * 0.18;
        f.position.set(Math.cos(a) * rr, 0.07, Math.sin(a) * rr);
        f.rotation.y = -a - Math.PI / 2;
      });
    },
  };
}
