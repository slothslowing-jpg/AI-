import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Material,
  type Object3D,
} from "three";
import type { FloorLook, WallpaperLook } from "../shop/catalog.ts";
import { BED, SOFA } from "./plan.ts";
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
const BACK_WALL = { w: 10.3, h: 2.4 };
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
  group.add(faceBox(BACK_WALL.w, BACK_WALL.h, 0.15, wallSide, backWall, 4, 0, ROOM_SIZE.wallHeight / 2, ROOM_SIZE.minZ - 0.075));
  group.add(faceBox(0.15, LEFT_WALL.h, LEFT_WALL.w, wallSide, leftWall, 0, ROOM_SIZE.minX - 0.075, ROOM_SIZE.wallHeight / 2, -0.3));
  group.add(box(10.3, 0.18, 0.1, 0xffffff, 0, 0.09, ROOM_SIZE.minZ + 0.05)); // 踢腳板
  group.add(box(0.1, 0.18, 5.4, 0xffffff, ROOM_SIZE.minX + 0.05, 0.09, -0.3));

  // 後牆的窗戶
  group.add(box(1.9, 1.5, 0.08, 0xffffff, 0.2, 1.65, ROOM_SIZE.minZ + 0.02));
  const glass = box(1.65, 1.25, 0.09, 0xbfe6ff, 0.2, 1.65, ROOM_SIZE.minZ + 0.03, 0.2);
  group.add(glass);
  group.add(box(0.07, 1.25, 0.1, 0xffffff, 0.2, 1.65, ROOM_SIZE.minZ + 0.04));
  group.add(box(1.65, 0.07, 0.1, 0xffffff, 0.2, 1.65, ROOM_SIZE.minZ + 0.04));

  // 地毯
  const rug = new Mesh(
    new CylinderGeometry(1.7, 1.7, 0.02, 40),
    new MeshStandardMaterial({ color: 0xff9ebb, roughness: 1 }),
  );
  rug.scale.set(1, 1, 0.7);
  rug.position.set(0.6, 0.01, 0.7);
  rug.receiveShadow = true;
  group.add(rug);

  // ---- 床（長邊沿 z 軸，床頭靠後牆）----
  const bed = new Group();
  bed.name = "bed";
  bed.userData.kind = "bed";
  const bedY = BED.top;
  bed.add(box(BED.width, 0.3, BED.length, 0xc98f5a, BED.x, 0.2, BED.z));
  bed.add(box(BED.width - 0.1, 0.2, BED.length - 0.1, 0xfff4f8, BED.x, bedY - 0.1, BED.z, 0.9));
  bed.add(box(BED.width + 0.1, 0.95, 0.12, 0xb97a48, BED.x, 0.55, BED.z - BED.length / 2 + 0.06));
  const pillow = new Mesh(new SphereGeometry(0.4, 20, 14), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
  pillow.scale.set(1.15, 0.28, 0.75);
  pillow.position.set(BED.x, bedY + 0.06, BED.z - BED.length / 2 + 0.5);
  pillow.castShadow = true;
  bed.add(pillow);
  group.add(bed);

  // ---- 沙發（靠後牆，面向前方）----
  const sofa = new Group();
  sofa.name = "sofa";
  sofa.userData.kind = "sofa";
  const sofaColor = 0xa7d8ff;
  const sofaDark = 0x8cc6f2;
  sofa.add(box(SOFA.width, 0.3, SOFA.depth, sofaDark, SOFA.x, 0.15, SOFA.z));
  sofa.add(box(SOFA.width - 0.5, 0.12, SOFA.depth - 0.25, sofaColor, SOFA.x, SOFA.seatTop - 0.06, SOFA.z + 0.1, 0.9));
  sofa.add(box(SOFA.width, 0.75, 0.25, sofaColor, SOFA.x, 0.65, SOFA.z - SOFA.depth / 2 + 0.125, 0.9));
  for (const side of [-1, 1]) {
    sofa.add(box(0.25, 0.5, SOFA.depth, sofaDark, SOFA.x + side * (SOFA.width / 2 - 0.125), 0.5, SOFA.z, 0.9));
  }
  group.add(sofa);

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
