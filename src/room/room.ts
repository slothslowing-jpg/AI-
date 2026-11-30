import {
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type Material,
  type Object3D,
} from "three";
import type { FloorLook, WallpaperLook } from "../shop/catalog.ts";
import { BED, SOFA } from "./plan.ts";
import { cyl, ellipseShape, flat, glossy, heartShape, matte, mesh, rbox, ringOf, sphere, starShape } from "./kit.ts";
import { floorTexture, wallpaperTexture } from "./surface.ts";

export const ROOM_SIZE = { minX: -5, maxX: 5, minZ: -3, maxZ: 2.4, wallHeight: 2.4 };

export interface RoomObjects {
  group: Group;
  floor: Group;
  bed: Group;
  sofa: Group;
  floorTop: MeshStandardMaterial; // 地板上面那一面，換地板時換它的貼圖
  backWall: MeshStandardMaterial; // 後牆朝房間的那一面
  leftWall: MeshStandardMaterial; // 左牆朝房間的那一面
}

export const DEFAULT_FLOOR: FloorLook = { pattern: "planks", base: "#e8c89c", accent: "#dfbc8e" };
const WALL_COLORS = { back: 0xfff0f5, left: 0xffe2ec };
const FLOOR_SPAN = { w: 10, d: 5.4 };
const BACK_WALL = { w: 10.15, h: 2.4 }; // 客廳這一段後牆（x -5.15～5）；廚房那一段在 kitchen.ts
const BACK_WALL_CX = -0.075;
const LEFT_WALL = { w: 5.4, h: 2.4 };

// 長方體的 6 個面用不同材質：只有朝房間的那一面會貼壁紙。faceIndex：0 = +x、4 = +z、2 = +y。
function faceBox(w: number, h: number, d: number, side: Material, face: Material, faceIndex: number, x: number, y: number, z: number): Mesh {
  const mats = [side, side, side, side, side, side];
  mats[faceIndex] = face;
  const m = new Mesh(new BoxGeometry(w, h, d), mats);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, rough = 0.7): Mesh {
  const m = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial({ color, roughness: rough }));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// 雲朵形的輪廓（床頭板用）：底部平、兩側直、上緣是 n 個圓弧凸起。
function cloudShape(w: number, h: number, bumps: number): Shape {
  const sh = new Shape();
  const x0 = -w / 2;
  const bump = w / bumps;
  const base = h * 0.72;
  sh.moveTo(x0, 0);
  sh.lineTo(x0, base);
  for (let i = 0; i < bumps; i++) {
    const a = x0 + i * bump;
    sh.bezierCurveTo(a, base + bump * 0.55, a + bump, base + bump * 0.55, a + bump, base);
  }
  sh.lineTo(w / 2, 0);
  sh.lineTo(x0, 0);
  return sh;
}

// 有皺褶的窗簾布：沿寬度方向做正弦起伏。
function curtainGeometry(w: number, h: number, amp: number, folds: number): PlaneGeometry {
  const g = new PlaneGeometry(w, h, 40, 8);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = (y + h / 2) / h; // 0 下 → 1 上
    pos.setZ(i, amp * Math.sin((x / w + 0.5) * Math.PI * 2 * folds) * (0.5 + 0.5 * (1 - t * 0.4)));
  }
  g.computeVertexNormals();
  return g;
}

export function createRoom(): RoomObjects {
  const group = new Group();
  group.name = "room";

  // 地板：一整塊，上面貼地板花紋（預設是兩種木色交錯的長條地板）
  const floor = new Group();
  floor.name = "floor";
  floor.userData.kind = "floor";
  const floorSide = new MeshStandardMaterial({ color: 0xcfa878, roughness: 0.9 });
  const floorTop = new MeshStandardMaterial({ color: 0xe3c295, roughness: 0.8 });
  const slab = faceBox(FLOOR_SPAN.w, 0.05, FLOOR_SPAN.d, floorSide, floorTop, 2, 0, -0.025, -0.3);
  slab.castShadow = false;
  floor.add(slab);
  group.add(floor);

  // 牆：後牆與左牆，從右前方看進來是房間的轉角
  const backWall = new MeshStandardMaterial({ color: WALL_COLORS.back, roughness: 0.95 });
  const leftWall = new MeshStandardMaterial({ color: WALL_COLORS.left, roughness: 0.95 });
  const wallSide = new MeshStandardMaterial({ color: 0xf6e4ea, roughness: 0.95 });
  group.add(faceBox(BACK_WALL.w, BACK_WALL.h, 0.15, wallSide, backWall, 4, BACK_WALL_CX, ROOM_SIZE.wallHeight / 2, ROOM_SIZE.minZ - 0.075));
  group.add(faceBox(0.15, LEFT_WALL.h, LEFT_WALL.w, wallSide, leftWall, 0, ROOM_SIZE.minX - 0.075, ROOM_SIZE.wallHeight / 2, -0.3));
  const white = matte(0xffffff, 0.55);
  const cream = matte(0xfff6ee, 0.6);
  const woodMat = matte(0xd9a066, 0.7);
  const place = <T extends Object3D>(o: T, x: number, y: number, z: number): T => {
    o.position.set(x, y, z);
    return o;
  };

  // 踢腳板與天花板線板：圓角、有層次
  group.add(place(rbox(BACK_WALL.w, 0.2, 0.09, white, "baseboard", 0.03), BACK_WALL_CX, 0.1, ROOM_SIZE.minZ + 0.045));
  group.add(place(rbox(0.09, 0.2, 5.4, white, "baseboard", 0.03), ROOM_SIZE.minX + 0.045, 0.1, -0.3));
  group.add(place(rbox(BACK_WALL.w, 0.07, 0.12, white, "crown", 0.025), BACK_WALL_CX, ROOM_SIZE.wallHeight - 0.035, ROOM_SIZE.minZ + 0.06));
  group.add(place(rbox(0.12, 0.07, 5.4, white, "crown", 0.025), ROOM_SIZE.minX + 0.06, ROOM_SIZE.wallHeight - 0.035, -0.3));

  // ---- 後牆的窗戶：圓角窗框、發亮的天空、白雲、窗台、盆栽與兩側窗簾 ----
  const WZ = ROOM_SIZE.minZ;
  const WX = 0.2;
  group.add(place(rbox(2.0, 1.6, 0.1, white, "windowFrame", 0.04), WX, 1.65, WZ + 0.05));
  const sky = new MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0x8fcfff, emissiveIntensity: 0.55, roughness: 0.3 });
  group.add(place(mesh(new BoxGeometry(1.74, 1.34, 0.02), sky, "windowSky"), WX, 1.65, WZ + 0.1));
  const cloudMat = matte(0xffffff, 0.9);
  for (const [cx, cy, sc] of [[-0.35, 1.95, 1], [0.05, 1.8, 0.8], [0.7, 2.0, 0.9]] as const) {
    const cloud = new Group();
    cloud.position.set(WX + cx, cy, WZ + 0.115);
    for (const [dx, dy, r] of [[0, 0, 0.12], [0.13, 0.03, 0.1], [-0.13, -0.01, 0.09], [0.04, 0.08, 0.09]] as const) {
      const puffy = mesh(new SphereGeometry(r * sc, 14, 9), cloudMat, "cloud");
      puffy.scale.set(1, 0.85, 0.12);
      cloud.add(place(puffy, dx * sc, dy * sc, 0));
    }
    group.add(cloud);
  }
  group.add(place(rbox(0.07, 1.34, 0.08, white, "muntin", 0.02), WX, 1.65, WZ + 0.11));
  group.add(place(rbox(1.74, 0.07, 0.08, white, "muntin", 0.02), WX, 1.65, WZ + 0.11));
  group.add(place(rbox(2.2, 0.08, 0.3, white, "sill", 0.035), WX, 0.84, WZ + 0.15));
  // 窗台上的小盆栽
  const potted = new Group();
  potted.position.set(WX + 0.7, 0.88, WZ + 0.17);
  potted.add(place(cyl(0.09, 0.07, 0.12, matte(0xff9ebb, 0.6), 20, "pot"), 0, 0.06, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = sphere(0.06, matte(0x7ad37f, 0.6), "leaf", 0.6, 1.7, 0.3);
    leaf.position.set(Math.cos(a) * 0.05, 0.2, Math.sin(a) * 0.05);
    leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    potted.add(leaf);
  }
  group.add(potted);
  // 窗簾：吊桿＋兩片有皺褶的布＋綁帶
  const rod = place(cyl(0.018, 0.018, 3.1, matte(0xc98f5a, 0.4), 12, "rod"), WX, 2.2, WZ + 0.22);
  rod.rotation.z = Math.PI / 2;
  group.add(rod);
  for (const sx of [-1, 1]) {
    group.add(place(sphere(0.04, glossy(0xffc86b, 0.8, 0.3), "finial"), WX + sx * 1.56, 2.2, WZ + 0.22));
    const curtain = new Mesh(curtainGeometry(0.6, 1.85, 0.05, 5), new MeshPhysicalMaterial({ color: 0xffb3c8, roughness: 0.7, sheen: 1, sheenColor: new Color(0xffe0ea), side: DoubleSide }));
    curtain.name = "curtain";
    curtain.position.set(WX + sx * 1.3, 1.27, WZ + 0.2);
    group.add(curtain);
    const tie = rbox(0.66, 0.05, 0.12, glossy(0xffc86b, 0.7, 0.3), "curtainTie", 0.02);
    tie.position.set(WX + sx * 1.3, 0.9, WZ + 0.22);
    group.add(tie);
    group.add(place(sphere(0.04, glossy(0xffffff, 1, 0.2), "tiePearl"), WX + sx * 1.3 + sx * 0.0, 0.9, WZ + 0.3));
  }

  // 地毯：三層同心圓、中間一顆愛心、邊緣一圈小毛球
  const rugG = new Group();
  rugG.name = "rug";
  rugG.position.set(0.6, 0, 0.7);
  rugG.scale.set(1, 1, 0.7);
  const rugLayer = (r: number, h: number, color: number, name: string): void => {
    const m = new Mesh(new CylinderGeometry(r, r, h, 56), new MeshPhysicalMaterial({ color, roughness: 1, sheen: 1, sheenColor: new Color(color).lerp(new Color(0xffffff), 0.5) }));
    m.name = name;
    m.position.y = h / 2;
    m.receiveShadow = true;
    rugG.add(m);
  };
  rugLayer(1.7, 0.02, 0xff9ebb, "rug");
  rugLayer(1.5, 0.026, 0xffc2d6, "rugRing");
  rugLayer(1.28, 0.03, 0xfff0f5, "rugInner");
  const rugHeart = flat(heartShape(0.5), 0.012, matte(0xff9ebb, 1), "rugHeart");
  rugHeart.rotation.x = -Math.PI / 2;
  rugHeart.position.set(0, 0.032, 0.08);
  rugG.add(rugHeart);
  const puff = new SphereGeometry(0.045, 10, 6);
  puff.scale(1, 0.5, 1);
  rugG.add(ringOf(puff, 52, 1.72, 0.012, matte(0xfff0f5, 1), "rugFringe"));
  group.add(rugG);

  // ---- 床（長邊沿 z 軸，床頭靠後牆）----
  const bed = new Group();
  bed.name = "bed";
  bed.userData.kind = "bed";
  const bedY = BED.top;
  const headZ = BED.z - BED.length / 2;
  bed.add(place(rbox(BED.width, 0.28, BED.length, woodMat, "bedFrame", 0.06), BED.x, 0.2, BED.z));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    bed.add(place(cyl(0.06, 0.05, 0.08, matte(0xb97a48, 0.6), 14, "bedFoot"), BED.x + sx * (BED.width / 2 - 0.1), 0.04, BED.z + sz * (BED.length / 2 - 0.1)));
  }
  bed.add(place(rbox(BED.width - 0.1, 0.2, BED.length - 0.1, matte(0xfff4f8, 0.9), "mattress", 0.07), BED.x, bedY - 0.1, BED.z));
  // 床單的粉紅邊條
  bed.add(place(rbox(BED.width - 0.06, 0.05, BED.length - 0.06, matte(0xffc2d6, 0.9), "sheetEdge", 0.025), BED.x, bedY - 0.2, BED.z));
  // 雲朵形的床頭板，上面有軟墊與鈕釦
  const headW = BED.width + 0.1;
  const board = new Mesh(new ExtrudeGeometry(cloudShape(headW, 1.1, 4), { depth: 0.1, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 14 }), woodMat);
  board.name = "headboard";
  board.position.set(BED.x, 0.12, headZ + 0.02);
  bed.add(board);
  const padding = new Mesh(new ExtrudeGeometry(cloudShape(headW - 0.22, 0.86, 4), { depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 14 }), matte(0xffc2d6, 0.8));
  padding.name = "headboardPad";
  padding.position.set(BED.x, 0.2, headZ + 0.145);
  bed.add(padding);
  for (let i = 0; i < 5; i++) {
    const row = i < 3 ? 0 : 1;
    const bx = row === 0 ? (i - 1) * 0.42 : (i === 3 ? -0.21 : 0.21);
    bed.add(place(sphere(0.026, glossy(0xffc86b, 0.9, 0.25), "bedButton", 1, 1, 0.6), BED.x + bx, row === 0 ? 0.62 : 0.88, headZ + 0.205));
  }
  // 兩根床柱與金色圓球
  for (const sx of [-1, 1]) {
    bed.add(place(rbox(0.1, 1.0, 0.1, woodMat, "bedPost", 0.04), BED.x + sx * (headW / 2), 0.55, headZ + 0.07));
    bed.add(place(sphere(0.065, glossy(0xffc86b, 0.9, 0.25), "bedFinial"), BED.x + sx * (headW / 2), 1.1, headZ + 0.07));
  }
  const pillow = new Mesh(
    new SphereGeometry(0.4, 28, 18),
    new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.85, sheen: 1, sheenColor: new Color(0xffd6e4) }),
  );
  pillow.name = "pillow";
  pillow.scale.set(1.15, 0.28, 0.75);
  pillow.position.set(BED.x, bedY + 0.06, headZ + 0.5);
  pillow.castShadow = true;
  bed.add(pillow);
  // 床尾折起來的小被子（避開公主的腳）
  const blanket = place(rbox(BED.width - 0.08, 0.1, 0.36, matte(0xff9ebb, 0.85), "blanket", 0.04), BED.x, bedY + 0.04, BED.z + BED.length / 2 - 0.2);
  bed.add(blanket);
  bed.add(place(rbox(BED.width - 0.06, 0.02, 0.12, matte(0xffffff, 0.85), "blanketBand", 0.01), BED.x, bedY + 0.095, BED.z + BED.length / 2 - 0.3));
  group.add(bed);

  // ---- 沙發（靠後牆，面向前方）：軟綿綿的圓角坐墊、背墊、扶手與抱枕 ----
  const sofa = new Group();
  sofa.name = "sofa";
  sofa.userData.kind = "sofa";
  const sofaMain = matte(0xa7d8ff, 0.85);
  sofaMain.sheen = 0.8;
  sofaMain.sheenColor = new Color(0xe6f4ff);
  const sofaDark = matte(0x8cc6f2, 0.85);
  const SZ = SOFA.z;
  sofa.add(place(rbox(SOFA.width, 0.2, SOFA.depth, sofaDark, "sofaBase", 0.06), SOFA.x, 0.2, SZ));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    sofa.add(place(cyl(0.05, 0.035, 0.1, matte(0xc98f5a, 0.6), 12, "sofaLeg"), SOFA.x + sx * (SOFA.width / 2 - 0.12), 0.05, SZ + sz * (SOFA.depth / 2 - 0.12)));
  }
  const seatW = (SOFA.width - 0.56) / 2;
  for (const sx of [-1, 1]) {
    sofa.add(place(rbox(seatW - 0.02, 0.16, SOFA.depth - 0.3, sofaMain, "sofaSeat", 0.07), SOFA.x + sx * (seatW / 2 + 0.005), SOFA.seatTop - 0.08, SZ + 0.12));
  }
  sofa.add(place(rbox(SOFA.width - 0.1, 0.6, 0.22, sofaDark, "sofaBackFrame", 0.07), SOFA.x, 0.55, SZ - SOFA.depth / 2 + 0.11));
  for (const sx of [-1, 0, 1]) {
    const cushion = place(rbox(0.78, 0.5, 0.2, sofaMain, "sofaBack", 0.08), SOFA.x + sx * 0.82, 0.72, SZ - SOFA.depth / 2 + 0.28);
    cushion.rotation.x = -0.14;
    sofa.add(cushion);
    sofa.add(place(sphere(0.02, glossy(0xffffff, 0.9, 0.3), "sofaButton"), SOFA.x + sx * 0.82, 0.75, SZ - SOFA.depth / 2 + 0.385));
  }
  for (const sx of [-1, 1]) {
    sofa.add(place(rbox(0.27, 0.52, SOFA.depth, sofaMain, "sofaArm", 0.11), SOFA.x + sx * (SOFA.width / 2 - 0.135), 0.46, SZ));
  }
  const throwPillow = (x: number, color: number, tilt: number, kind: "heart" | "star"): void => {
    const pg = new Group();
    pg.position.set(x, 0.58, SZ - 0.18);
    pg.rotation.set(-0.5, 0, tilt);
    pg.add(rbox(0.38, 0.38, 0.12, matte(color, 0.85), "throwPillow", 0.05));
    const decal = flat(kind === "heart" ? heartShape(0.13) : starShape(0.09), 0.012, matte(0xffffff, 0.8), "pillowDecal");
    decal.position.set(0, 0.0, 0.062);
    pg.add(decal);
    sofa.add(pg);
  };
  throwPillow(SOFA.x - 0.85, 0xff9ebb, 0.25, "heart");
  throwPillow(SOFA.x + 0.85, 0xffd36b, -0.25, "star");
  group.add(sofa);

  // ---- 牆上的畫框、小夜燈串 ----
  const picture = (x: number, y: number, z: number, yaw: number, w: number, h: number, shape: "heart" | "star" | "moon", color: number): void => {
    const fg = new Group();
    fg.position.set(x, y, z);
    fg.rotation.y = yaw;
    fg.add(rbox(w, h, 0.06, woodMat, "frame", 0.025));
    fg.add(place(rbox(w - 0.1, h - 0.1, 0.02, cream, "mat", 0.01), 0, 0, 0.035));
    const sh = shape === "heart" ? heartShape(Math.min(w, h) * 0.36) : shape === "star" ? starShape(Math.min(w, h) * 0.32) : ellipseShape(Math.min(w, h) * 0.26, Math.min(w, h) * 0.26);
    fg.add(place(flat(sh, 0.012, matte(color, 0.7), "art"), 0, 0, 0.05));
    group.add(fg);
  };
  // 沙發上方（後牆）與床上方（左牆）
  picture(2.5, 1.65, WZ + 0.05, 0, 0.55, 0.7, "heart", 0xff9ebb);
  picture(3.2, 1.9, WZ + 0.05, 0, 0.5, 0.5, "star", 0xffc86b);
  picture(3.9, 1.65, WZ + 0.05, 0, 0.55, 0.7, "moon", 0xa88bf0);
  picture(ROOM_SIZE.minX + 0.05, 1.75, -0.9, Math.PI / 2, 0.55, 0.7, "star", 0x7ad37f);
  picture(ROOM_SIZE.minX + 0.05, 1.75, -1.65, Math.PI / 2, 0.55, 0.7, "heart", 0xff8fb1);
  const lightColors = [0xffd36b, 0xff9ebb, 0x9fd4ff, 0xa88bf0, 0x9be3b0];
  const stringOf = (from: Vector3, to: Vector3, sag: number, n: number, normal: Vector3): void => {
    const mid = from.clone().lerp(to, 0.5);
    mid.y -= sag;
    const curve = new CatmullRomCurve3([from, from.clone().lerp(mid, 0.5).setY(from.y - sag * 0.75), mid, mid.clone().lerp(to, 0.5).setY(to.y - sag * 0.75), to]);
    group.add(mesh(new TubeGeometry(curve, 40, 0.008, 5, false), matte(0xb97a48, 0.8), "lightWire"));
    for (let i = 1; i < n; i++) {
      const pt = curve.getPoint(i / n);
      const bulb = new Mesh(new SphereGeometry(0.04, 14, 10), new MeshStandardMaterial({ color: lightColors[i % lightColors.length], emissive: lightColors[i % lightColors.length], emissiveIntensity: 0.8, roughness: 0.3 }));
      bulb.name = "lightBulb";
      bulb.position.copy(pt).addScaledVector(normal, 0.03);
      bulb.position.y -= 0.03;
      group.add(bulb);
    }
  };
  stringOf(new Vector3(-4.9, 2.18, WZ + 0.08), new Vector3(0.0 - 0.9, 2.18, WZ + 0.08), 0.18, 7, new Vector3(0, 0, 1));
  stringOf(new Vector3(1.4, 2.18, WZ + 0.08), new Vector3(4.9, 2.18, WZ + 0.08), 0.18, 9, new Vector3(0, 0, 1));

  return { group, floor, bed, sofa, floorTop, backWall, leftWall };
}

function swapMap(mat: MeshStandardMaterial, map: MeshStandardMaterial["map"], color: number): void {
  mat.map?.dispose();
  mat.map = map;
  mat.color.setHex(color);
  mat.needsUpdate = true;
}

// 換壁紙：look 為 undefined 就回到原本的粉紅牆。只能在瀏覽器執行（要畫圖）。
export function applyWallpaper(room: RoomObjects, look: WallpaperLook | undefined): void {
  if (!look) {
    swapMap(room.backWall, null, WALL_COLORS.back);
    swapMap(room.leftWall, null, WALL_COLORS.left);
    return;
  }
  swapMap(room.backWall, wallpaperTexture(look, BACK_WALL.w, BACK_WALL.h), 0xffffff);
  swapMap(room.leftWall, wallpaperTexture(look, LEFT_WALL.w, LEFT_WALL.h), 0xffffff);
}

// 換地板：look 為 undefined 就回到預設的木地板。
export function applyFloor(room: RoomObjects, look: FloorLook | undefined): void {
  swapMap(room.floorTop, floorTexture(look ?? DEFAULT_FLOOR, FLOOR_SPAN.w, FLOOR_SPAN.d), 0xffffff);
}

export function disposeObject(root: Object3D): void {
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      const m = o.material;
      (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
    }
  });
}
