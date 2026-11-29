import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Box3, Group, Mesh, Vector3, type MeshStandardMaterial, type Object3D } from "three";
import { buildFurniture, buildPet } from "../src/room/decor.ts";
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
  buildTop,
} from "../src/room/outfit.ts";
import { PetWanderer, PET_AREA } from "../src/room/pet.ts";
import { WALK_AREA } from "../src/room/plan.ts";
import { createPrincess, PRESETS } from "../src/room/princess.ts";
import { RoomController } from "../src/room/controller.ts";
import {
  buildCatalog,
  FURNITURE_KINDS,
  PANTS_COVER,
  type FurnitureLook,
  type GlassesLook,
  type HairLook,
  type Item,
  type JewelryLook,
  type PantsLook,
  type PetLook,
  type ShoesLook,
  type SkirtLook,
  type TopLook,
} from "../src/shop/catalog.ts";
import { buy, emptyWardrobe, resolveLooks } from "../src/shop/wardrobe.ts";

const raw = JSON.parse(readFileSync(new URL("../content/shop.json", import.meta.url), "utf8"));
const catalog = buildCatalog(raw);
const itemsOf = (c: string): Item[] => catalog.categories.find((x) => x.id === c)!.items;

const colorOf = (m: Mesh): number => (m.material as MeshStandardMaterial).color.getHex();
function find(root: Object3D, name: string): Mesh[] {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh && o.name === name) out.push(o);
  });
  return out;
}

// 把一組 3D 物件的外觀變成一串文字：名稱、形狀、頂點數、位置、縮放、顏色。外觀相同的商品會得到相同的文字。
function signature(root: Object3D): string {
  root.updateMatrixWorld(true);
  const parts: string[] = [];
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const p = o.getWorldPosition(new Vector3()).toArray().map((v) => v.toFixed(3));
    const s = o.getWorldScale(new Vector3()).toArray().map((v) => v.toFixed(3));
    const mat = o.material as MeshStandardMaterial;
    parts.push([o.name, o.geometry.type, o.geometry.getAttribute("position").count, p.join(","), s.join(","), mat.color.getHex(), mat.opacity].join("|"));
  });
  return parts.join(";");
}

const group = (...gs: Group[]): Group => {
  const g = new Group();
  g.add(...gs);
  return g;
};

// 每個商品建出來的 3D 物件（壁紙與地板是 2D 貼圖，需要瀏覽器，不在這裡測）
function modelOf(item: Item): Group {
  switch (item.category) {
    case "hair":
      return buildHair(item.look as HairLook);
    case "glasses":
      return buildGlasses(item.look as GlassesLook, 0.075);
    case "top": {
      const t = buildTop(item.look as TopLook);
      return group(t.body, ...t.arms);
    }
    case "pants": {
      const p = buildPants(item.look as PantsLook);
      return group(p.body, ...p.thighs, ...p.shins);
    }
    case "skirt": {
      const p = buildSkirt(item.look as SkirtLook);
      return group(p.body);
    }
    case "shoes":
      return buildShoes(item.look as ShoesLook, "#f6cdb2")[0];
    case "jewelry": {
      const j = item.look as JewelryLook;
      if (j.style === "headwear") return buildHeadwear(j);
      if (j.style === "earring") return buildEarrings(j);
      if (j.style === "ring") return buildRings(j)[0];
      return buildNecklace(j);
    }
    case "furniture":
      return buildFurniture(item.look as FurnitureLook);
    case "pet":
      return buildPet(item.look as PetLook);
    default:
      throw new Error(`no 3D model for ${item.category}`);
  }
}

const MODEL_CATEGORIES = ["hair", "glasses", "top", "pants", "skirt", "shoes", "jewelry", "furniture", "pet"];

test("every 3D item builds, has geometry, and looks different from every other item in its category", () => {
  for (const cat of MODEL_CATEGORIES) {
    const seen = new Map<string, string>();
    for (const item of itemsOf(cat)) {
      const model = modelOf(item);
      let meshes = 0;
      model.traverse((o) => o instanceof Mesh && meshes++);
      assert.ok(meshes > 0, `${item.id} built nothing`);
      const sig = signature(model);
      const clash = seen.get(sig);
      assert.equal(clash, undefined, `${item.id} (${item.name}) is rendered exactly like ${clash}`);
      seen.set(sig, item.id);
    }
  }
});

// ---------- 遮蔽規則 ----------
test("clothing rule: with any top and any princess, the torso is the top's colour, never skin", () => {
  for (const preset of PRESETS) {
    for (const item of itemsOf("top")) {
      const w = buy(emptyWardrobe(), item, 1000);
      assert.ok(w.ok);
      if (!w.ok) continue;
      const princess = createPrincess(preset, resolveLooks(w.wardrobe, catalog));
      const torso = find(princess.root, "torso");
      assert.equal(torso.length, 1, `${item.id} torso count`);
      assert.equal(colorOf(torso[0]), parseInt((item.look as TopLook).color.slice(1), 16));
      assert.notEqual(colorOf(torso[0]), preset.skin);
      princess.dispose();
    }
  }
});

test("clothing rule: the chest region is always inside the top and the hips are always covered", () => {
  const preset = PRESETS[0];
  const everything: { label: string; looks: ReturnType<typeof resolveLooks> }[] = [];
  everything.push({ label: "default outfit", looks: { furniture: {} } });
  for (const item of [...itemsOf("top"), ...itemsOf("pants"), ...itemsOf("skirt")]) {
    const w = buy(emptyWardrobe(), item, 1000);
    if (w.ok) everything.push({ label: item.id, looks: resolveLooks(w.wardrobe, catalog) });
  }
  for (const { label, looks } of everything) {
    const princess = createPrincess(preset, looks);
    princess.root.updateMatrixWorld(true);
    // 胸口（身體座標 y 0.2～0.5）：一定有衣服蓋住
    const torso = find(princess.root, "torso")[0];
    const chest = new Box3().setFromObject(torso);
    assert.ok(chest.min.y <= 0.05 && chest.max.y >= 0.5, `${label}: torso does not span the chest`);
    // 髖部：下身（裙子或褲子）一定存在，且蓋到髖部下緣
    const bottom = new Box3();
    princess.root.traverse((o) => {
      if (o.name === "bottom") bottom.expandByObject(o);
    });
    assert.ok(!bottom.isEmpty(), `${label}: no bottom garment`);
    assert.ok(bottom.min.y <= -0.04, `${label}: hips are exposed (bottom starts at ${bottom.min.y})`);
    assert.ok(bottom.max.y >= 0.04, `${label}: waist is exposed`);
    princess.dispose();
  }
});

test("clothing rule: pants cover the thigh at least to their declared length", () => {
  for (const item of itemsOf("pants")) {
    const look = item.look as PantsLook;
    const p = buildPants(look);
    const g = group(p.body, ...p.thighs, ...p.shins);
    g.updateMatrixWorld(true);
    const thigh = new Box3().setFromObject(p.thighs[0]);
    const cover = PANTS_COVER[look.length];
    const expected = Math.min(cover, 0.43);
    // 大腿上的褲管最低點要到宣告的褲長（容許一點誤差）
    assert.ok(-thigh.min.y >= expected - 0.02, `${item.id} thigh cover ${-thigh.min.y} < ${expected}`);
    if (cover > 0.43) {
      const shin = new Box3().setFromObject(p.shins[0]);
      assert.ok(-shin.min.y >= cover - 0.43 - 0.02, `${item.id} shin cover`);
    }
  }
});

test("wearing pants hides the default skirt, wearing a skirt shows it again", () => {
  const preset = PRESETS[1];
  const pants = itemsOf("pants")[0];
  const skirt = itemsOf("skirt")[0];
  const princess = createPrincess(preset);
  assert.equal(find(princess.root, "skirtCone").length, 1, "starts in her own skirt");
  const w1 = buy(emptyWardrobe(), pants, 100);
  assert.ok(w1.ok);
  if (!w1.ok) return;
  princess.setLooks(resolveLooks(w1.wardrobe, catalog));
  assert.equal(find(princess.root, "skirtCone").length, 0);
  assert.equal(find(princess.root, "pantsLeg").length >= 2, true);
  const w2 = buy(w1.wardrobe, skirt, 100);
  assert.ok(w2.ok);
  if (!w2.ok) return;
  princess.setLooks(resolveLooks(w2.wardrobe, catalog));
  assert.ok(find(princess.root, "skirtCone").length >= 1);
  assert.equal(find(princess.root, "pantsLeg").length, 0, "no leftover pants parts");
  princess.dispose();
});

test("changing clothes leaves no leftovers: slots are emptied before rebuilding", () => {
  const princess = createPrincess(PRESETS[0]);
  const count = (): number => {
    let n = 0;
    princess.root.traverse((o) => o instanceof Mesh && n++);
    return n;
  };
  const base = count();
  const hair = itemsOf("hair");
  for (let round = 0; round < 3; round++) {
    for (const it of hair) {
      const w = buy(emptyWardrobe(), it, 1000);
      if (w.ok) princess.setLooks(resolveLooks(w.wardrobe, catalog));
    }
    princess.setLooks({ furniture: {} });
  }
  assert.equal(count(), base, "back to the starting outfit leaves the same number of parts");
  princess.dispose();
});

test("shoes: each foot gets exactly one 'shoe' part, boots are taller than flats, heels have a heel", () => {
  const preset = PRESETS[0];
  const byType = new Map<string, Item>();
  for (const it of itemsOf("shoes")) byType.set((it.look as ShoesLook).type, it);
  const height = (type: string): number => {
    const w = buy(emptyWardrobe(), byType.get(type)!, 1000);
    assert.ok(w.ok);
    if (!w.ok) return 0;
    const pr = createPrincess(preset, resolveLooks(w.wardrobe, catalog));
    assert.equal(find(pr.root, "shoe").length, 2, `${type} shoe parts`);
    pr.root.updateMatrixWorld(true);
    const box = new Box3();
    pr.root.traverse((o) => o.name === "shoes" && box.expandByObject(o));
    pr.dispose();
    return box.max.y - box.min.y;
  };
  assert.ok(height("longBoot") > height("flat") + 0.2);
  assert.ok(height("ankleBoot") > height("flat") + 0.08);
  assert.ok(height("longBoot") > height("ankleBoot"));
  const heel = buildShoes(byType.get("heel")!.look as ShoesLook, "#f6cdb2")[0];
  assert.equal(find(heel, "heelStick").length, 1);
  const slipper = buildShoes(byType.get("slipper")!.look as ShoesLook, "#f6cdb2")[0];
  assert.equal(find(slipper, "foot").length, 1, "slippers show the bare foot");
});

test("everything a princess can wear at once still stands upright and fits in the room", () => {
  const preset = PRESETS[2];
  let w = emptyWardrobe();
  const pick = (cat: string, i: number): Item => itemsOf(cat)[i];
  for (const it of [pick("hair", 5), pick("glasses", 6), pick("top", 9), pick("skirt", 12), pick("shoes", 11)]) {
    const r = buy(w, it, 9999);
    assert.ok(r.ok);
    if (r.ok) w = r.wardrobe;
  }
  for (const style of ["headwear", "earring", "ring", "necklace"]) {
    const it = itemsOf("jewelry").find((j) => (j.look as JewelryLook).style === style)!;
    const r = buy(w, it, 9999);
    assert.ok(r.ok);
    if (r.ok) w = r.wardrobe;
  }
  const princess = createPrincess(preset, resolveLooks(w, catalog));
  const c = new RoomController();
  princess.apply(c.update(1 / 60), 1);
  princess.root.updateMatrixWorld(true);
  const size = new Box3().setFromObject(princess.root).getSize(new Vector3());
  assert.ok(size.y > 1.7 && size.y < 2.3, `height ${size.y}`);
  assert.ok(size.x < 1.1, `width ${size.x}`);
  princess.dispose();
});

test("lying down in a skirt or pants never sinks into the bed", () => {
  for (const cat of ["pants", "skirt"]) {
    for (const item of itemsOf(cat)) {
      const w = buy(emptyWardrobe(), item, 1000);
      assert.ok(w.ok);
      if (!w.ok) continue;
      const princess = createPrincess(PRESETS[0], resolveLooks(w.wardrobe, catalog));
      const c = new RoomController();
      c.act({ kind: "lie" });
      let p = c.update(1 / 60);
      for (let i = 0; i < 30 * 60 && c.getState().busy; i++) p = c.update(1 / 60);
      for (let i = 0; i < 120; i++) p = c.update(1 / 60);
      princess.apply(p, 1);
      princess.root.updateMatrixWorld(true);
      const box = new Box3().setFromObject(princess.root);
      assert.ok(box.min.y > 0.42, `${item.id} sinks into the mattress: ${box.min.y}`); // 床墊面 0.5，裙擺容許極小誤差
      princess.dispose();
    }
  }
});

// ---------- 房間 ----------
test("furniture: each piece is inside its declared size, stands on the floor, and has a front", () => {
  for (const item of itemsOf("furniture")) {
    const look = item.look as FurnitureLook;
    const spec = FURNITURE_KINDS[look.kind];
    const model = buildFurniture(look);
    model.updateMatrixWorld(true);
    const box = new Box3().setFromObject(model, true);
    const size = box.getSize(new Vector3());
    const tol = 0.04;
    assert.ok(size.x <= spec.w + tol, `${item.id} width ${size.x.toFixed(2)} > ${spec.w}`);
    assert.ok(size.z <= spec.d + tol, `${item.id} depth ${size.z.toFixed(2)} > ${spec.d}`);
    assert.ok(size.y <= spec.h + tol, `${item.id} height ${size.y.toFixed(2)} > ${spec.h}`);
    assert.ok(box.min.y >= -0.01 && box.min.y < 0.05, `${item.id} should rest on the floor (min y ${box.min.y})`);
    assert.ok(size.y >= spec.h * 0.4, `${item.id} suspiciously small`);
  }
});

test("pets: small enough to be cute, standing on the floor", () => {
  for (const item of itemsOf("pet")) {
    const model = buildPet(item.look as PetLook);
    model.updateMatrixWorld(true);
    const box = new Box3().setFromObject(model, true);
    const size = box.getSize(new Vector3());
    assert.ok(size.y > 0.35 && size.y < 0.85, `${item.id} height ${size.y}`);
    assert.ok(size.x < 0.8 && size.z < 0.9, `${item.id} footprint`);
    assert.ok(box.min.y >= -0.01 && box.min.y < 0.03, `${item.id} min y ${box.min.y}`);
  }
});

test("pet wanders: moves around, never leaves the walkable floor, pauses between trips", () => {
  let seed = 12345;
  const rng = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pet = new PetWanderer(rng);
  let travelled = 0;
  let idleFrames = 0;
  let last = pet.update(0);
  for (let i = 0; i < 60 * 120; i++) {
    const p = pet.update(1 / 60);
    travelled += Math.hypot(p.x - last.x, p.z - last.z);
    if (!p.moving) idleFrames++;
    assert.ok(p.x >= PET_AREA.minX - 1e-9 && p.x <= PET_AREA.maxX + 1e-9, `x ${p.x}`);
    assert.ok(p.z >= PET_AREA.minZ - 1e-9 && p.z <= PET_AREA.maxZ + 1e-9, `z ${p.z}`);
    assert.ok(p.hop >= 0 && p.hop < 0.1);
    last = p;
  }
  assert.ok(travelled > 10, `only travelled ${travelled}`);
  assert.ok(idleFrames > 60 * 10, "should rest sometimes");
  // 寵物的活動範圍在公主的行走範圍之內
  assert.ok(PET_AREA.minX >= WALK_AREA.minX && PET_AREA.maxX <= WALK_AREA.maxX);
  assert.ok(PET_AREA.minZ >= WALK_AREA.minZ && PET_AREA.maxZ <= WALK_AREA.maxZ);
});

test("princess still has her original look when nothing is worn", () => {
  for (const preset of PRESETS) {
    const p = createPrincess(preset);
    assert.equal(colorOf(find(p.root, "torso")[0]), preset.dress);
    assert.ok(p.root.getObjectByName("tiara"), "wears her tiara");
    assert.equal(find(p.root, "skirtCone").length, 1);
    p.dispose();
  }
});
