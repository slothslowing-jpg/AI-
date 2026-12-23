// 商店格子裡的縮圖：用一個很小的離屏 3D 畫面，把商品穿在公主身上（或單獨擺出來）拍成圖片。
// 只在瀏覽器執行。壁紙與地板用 2D 畫的小圖（surface.ts）。
import {
  Box3,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import type { Catalog, FloorLook, Item, SlotKey, WallpaperLook } from "../shop/catalog.ts";
import { slotOf } from "../shop/catalog.ts";
import { emptyWardrobe, resolveLooks } from "../shop/wardrobe.ts";
import { RoomController } from "./controller.ts";
import { buildFurniture, buildPet } from "./decor.ts";
import { disposeTree } from "./kit.ts";
import { setupLighting, setupRenderer } from "./lighting.ts";
import { createPrincess, CUSTOM_INDEX, PRESETS, type Princess, type PrincessPreset } from "./princess.ts";
import { designToPreset, thumbKey, withOption, type DesignSlot, type PrincessDesign } from "../design/design.ts";
import { swatch } from "./surface.ts";

const SIZE = 176;
const DESIGN_CACHE_MAX = 120;

// 各種穿搭的取景（公主站立時的座標）：cx、cy 是畫面中心，half 是畫面的一半高度，yaw 是公主轉的角度。
const FRAMES: Partial<Record<SlotKey, { cx: number; cy: number; half: number; yaw: number }>> = {
  hair: { cx: 0, cy: 1.68, half: 0.5, yaw: 0.6 },
  glasses: { cx: 0, cy: 1.75, half: 0.25, yaw: 0.0 },
  headwear: { cx: 0, cy: 1.9, half: 0.33, yaw: 0.35 },
  earring: { cx: 0.14, cy: 1.72, half: 0.2, yaw: -1.1 },
  top: { cx: 0, cy: 1.18, half: 0.44, yaw: 0.35 },
  necklace: { cx: 0, cy: 1.4, half: 0.23, yaw: 0.2 },
  ring: { cx: 0.125, cy: 0.9, half: 0.09, yaw: -0.25 },
  bottom: { cx: 0, cy: 0.62, half: 0.62, yaw: 0.35 },
  shoes: { cx: 0, cy: 0.07, half: 0.165, yaw: 0.6 },
};

// 「打扮」的縮圖取景：臉型看整張臉（盤髮，下巴才看得到）、髮型看整顆頭、裙子看下半身
const DESIGN_FRAMES: Partial<Record<DesignSlot, { cx: number; cy: number; half: number; yaw: number }>> = {
  face: { cx: 0, cy: 1.77, half: 0.3, yaw: 0.3 },
  hair: { cx: 0, cy: 1.68, half: 0.5, yaw: 0.6 },
  skirt: { cx: 0, cy: 0.62, half: 0.62, yaw: 0.35 },
};

export interface Thumbs {
  // 取得商品縮圖（data URL）。第一次要現拍，之後用快取。
  get(item: Item, princessIndex: number): string;
  // 「打扮」某一類的某個選項的縮圖：把選項套在目前設計的公主上拍。render 為 false 時只看快取。
  design(slot: DesignSlot, optionId: string, design: PrincessDesign, render: boolean): string | null;
  // 「我的公主」的造型改了：之後商店縮圖穿在新的她身上
  setCustom(preset: PrincessPreset): void;
  dispose(): void;
}

export function createThumbs(catalog: Catalog): Thumbs | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.setClearColor(0x000000, 0);
  setupRenderer(renderer, false);

  const scene = new Scene();
  setupLighting(scene, renderer, { shadows: false });
  const camera = new OrthographicCamera(-1, 1, 1, -1, -50, 100);

  const princesses = new Map<number, Princess>();
  const cache = new Map<string, string>();
  const designCache = new Map<string, string>();

  let customPreset: PrincessPreset | null = null;
  const presetFor = (i: number): PrincessPreset => (i === CUSTOM_INDEX && customPreset ? customPreset : PRESETS[Math.min(i, PRESETS.length - 1)]);

  function princessFor(index: number): Princess {
    let p = princesses.get(index);
    if (!p) {
      p = createPrincess(presetFor(index));
      const c = new RoomController();
      p.apply(c.update(1 / 60), 1);
      p.root.position.set(0, 0, 0);
      scene.add(p.root);
      p.root.visible = false;
      princesses.set(index, p);
    }
    return p;
  }

  function shoot(): string {
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/png");
  }

  function frameCenter(cx: number, cy: number, half: number): void {
    // 正交相機的上下左右是「相對相機中心」的距離，所以要對稱；取景中心靠移動相機位置。
    camera.left = -half;
    camera.right = half;
    camera.top = half;
    camera.bottom = -half;
    camera.position.set(cx, cy, 10);
    camera.lookAt(cx, cy, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  // 單獨的物件（家具、寵物）：從右前方斜上方看，自動取景
  function shootObject(obj: Object3D): string {
    obj.rotation.y = 0.45;
    obj.updateMatrixWorld(true);
    scene.add(obj);
    camera.position.set(6, 5.2, 7.5);
    camera.lookAt(0, 0.4, 0);
    camera.updateMatrixWorld();
    const box = new Box3().setFromObject(obj);
    const corners: Vector3[] = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new Vector3(x, y, z));
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of corners) {
      const v = c.applyMatrix4(camera.matrixWorldInverse);
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }
    const half = Math.max(maxX - minX, maxY - minY) / 2 / 0.88;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    camera.left = cx - half;
    camera.right = cx + half;
    camera.top = cy + half;
    camera.bottom = cy - half;
    camera.updateProjectionMatrix();
    const url = shoot();
    scene.remove(obj);
    disposeTree(obj);
    return url;
  }

  return {
    setCustom(preset: PrincessPreset): void {
      customPreset = preset;
      const old = princesses.get(CUSTOM_INDEX);
      if (old) {
        scene.remove(old.root);
        old.dispose();
        princesses.delete(CUSTOM_INDEX);
      }
      for (const k of [...cache.keys()]) if (k.startsWith(`${preset.id}:`)) cache.delete(k);
    },
    design(slot, optionId, design, render): string | null {
      const frame = DESIGN_FRAMES[slot];
      if (!frame) return null;
      const key = `design:${slot}:${optionId}:${thumbKey(design, slot)}`;
      const hit = designCache.get(key);
      if (hit || !render) return hit ?? null;
      // 臉型縮圖固定盤髮（丸子頭），頭髮不會遮住臉頰與下巴
      const base = slot === "face" ? withOption(design, "hair", "bun") : design;
      const p = createPrincess(designToPreset(withOption(base, slot, optionId)));
      const c = new RoomController();
      p.apply(c.update(1 / 60), 1);
      p.root.position.set(0, 0, 0);
      p.root.rotation.y = frame.yaw;
      scene.add(p.root);
      p.root.updateMatrixWorld(true);
      frameCenter(frame.cx, frame.cy, frame.half);
      const url = shoot();
      scene.remove(p.root);
      p.dispose();
      designCache.set(key, url);
      if (designCache.size > DESIGN_CACHE_MAX) designCache.delete(designCache.keys().next().value as string); // 丟掉最舊的，換太多次也不會一直吃記憶體
      return url;
    },
    get(item: Item, princessIndexIn: number): string {
      // 耳環要看得到耳朵：改用盤髮的公主（長髮會把耳朵遮住）
      const princessIndex = slotOf(item) === "earring" ? PRESETS.findIndex((x) => x.hairStyle === "bun") : princessIndexIn;
      const key = `${item.category === "wallpaper" || item.category === "floor" || item.category === "furniture" || item.category === "pet" ? "-" : presetFor(princessIndex).id}:${item.id}`;
      const hit = cache.get(key);
      if (hit) return hit;
      let url: string;
      if (item.category === "wallpaper") url = swatch("wallpaper", item.look as WallpaperLook);
      else if (item.category === "floor") url = swatch("floor", item.look as FloorLook);
      else if (item.category === "furniture") url = shootObject(buildFurniture(item.look));
      else if (item.category === "pet") url = shootObject(buildPet(item.look));
      else {
        const p = princessFor(princessIndex);
        const frame = FRAMES[slotOf(item)];
        if (!frame) throw new Error(`no thumbnail frame for ${item.id}`);
        for (const other of princesses.values()) other.root.visible = false;
        p.root.visible = true;
        p.setLooks(resolveLooks(emptyWardrobe(), catalog, item));
        p.root.rotation.y = frame.yaw;
        p.root.updateMatrixWorld(true);
        frameCenter(frame.cx, frame.cy, frame.half);
        url = shoot();
        p.setLooks({ furniture: {} });
        p.root.visible = false;
      }
      cache.set(key, url);
      return url;
    },
    dispose(): void {
      for (const p of princesses.values()) {
        scene.remove(p.root);
        p.dispose();
      }
      renderer.dispose();
    },
  };
}
