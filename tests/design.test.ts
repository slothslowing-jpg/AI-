import { test } from "node:test";
import assert from "node:assert/strict";
import { Box3, Mesh, Vector3, type Object3D } from "three";
import {
  CUSTOM_ID,
  DEFAULT_DESIGN,
  DESIGN_SLOTS,
  currentOf,
  designToPreset,
  optionsFor,
  parseDesign,
  randomDesign,
  serializeDesign,
  thumbKey,
  withOption,
} from "../src/design/design.ts";
import { FACE_SHAPES, FACE_SHAPE_IDS } from "../src/room/faceshape.ts";
import { createPrincess, PRESETS } from "../src/room/princess.ts";
import { HAIR_SHAPES, SKIRT_SHAPES } from "../src/shop/catalog.ts";

test("every face shape is an oval: narrow forehead, tapered jaw, never round", () => {
  assert.deepEqual([...FACE_SHAPE_IDS].sort(), Object.keys(FACE_SHAPES).sort());
  for (const f of Object.values(FACE_SHAPES)) {
    assert.ok(f.skullW <= 0.9, `${f.id} head too wide: ${f.skullW}`); // 上半部太寬會變成大圓臉
    assert.ok(f.jawTaper >= 0.12, `${f.id} jaw not tapered`); // 最圓潤的甜美臉也要比鵝蛋臉的一半多
    assert.ok(f.chinDrop >= 0.07, `${f.id} chin not pulled down`);
    assert.ok(f.faceH >= f.faceW * 0.98, `${f.id} face should not be wider than tall`);
  }
});

test("face shapes are visibly different from each other", () => {
  const sig = new Set(Object.values(FACE_SHAPES).map((f) => `${f.skullW}|${f.jawTaper}|${f.chinDrop}`));
  assert.equal(sig.size, FACE_SHAPE_IDS.length);
});

test("each slot has options with unique ids, names and (for colours) colours", () => {
  for (const slot of DESIGN_SLOTS) {
    const opts = optionsFor(slot.id);
    assert.ok(opts.length >= 4, `${slot.id} has too few options`);
    assert.equal(new Set(opts.map((o) => o.id)).size, opts.length, `${slot.id} duplicate ids`);
    assert.equal(new Set(opts.map((o) => o.name)).size, opts.length, `${slot.id} duplicate names`);
    if (["hairColor", "skin", "eye", "dress"].includes(slot.id)) {
      assert.equal(new Set(opts.map((o) => o.color)).size, opts.length, `${slot.id} duplicate colours`);
      for (const o of opts) assert.equal(typeof o.color, "number");
    }
  }
  assert.equal(optionsFor("hair").length, HAIR_SHAPES.length);
  assert.equal(optionsFor("skirt").length, SKIRT_SHAPES.length);
});

test("the default design is valid in every slot", () => {
  for (const slot of DESIGN_SLOTS) {
    assert.ok(optionsFor(slot.id).some((o) => o.id === currentOf(DEFAULT_DESIGN, slot.id)), slot.id);
  }
});

test("withOption changes one slot, and ignores unknown options", () => {
  const d = withOption(DEFAULT_DESIGN, "face", "melon");
  assert.equal(d.face, "melon");
  assert.equal(d.hair, DEFAULT_DESIGN.hair);
  assert.equal(withOption(DEFAULT_DESIGN, "face", "round"), DEFAULT_DESIGN); // 沒有圓臉
  assert.equal(withOption(DEFAULT_DESIGN, "hair", "mohawk"), DEFAULT_DESIGN);
  assert.equal(DEFAULT_DESIGN.face, "egg"); // 不會改到原本的物件
});

test("designToPreset carries every choice into a princess preset", () => {
  let d = DEFAULT_DESIGN;
  d = withOption(d, "face", "slim");
  d = withOption(d, "hair", "braid");
  d = withOption(d, "hairColor", "pink");
  d = withOption(d, "skin", "cocoa");
  d = withOption(d, "eye", "violet");
  d = withOption(d, "dress", "mint");
  d = withOption(d, "skirt", "tutu");
  const p = designToPreset(d);
  assert.equal(p.id, CUSTOM_ID);
  assert.equal(p.faceShape, "slim");
  assert.equal(p.hairStyle, "braid");
  assert.equal(p.hair, optionsFor("hairColor").find((o) => o.id === "pink")!.color);
  assert.equal(p.skin, optionsFor("skin").find((o) => o.id === "cocoa")!.color);
  assert.equal(p.eye, optionsFor("eye").find((o) => o.id === "violet")!.color);
  assert.equal(p.dress, optionsFor("dress").find((o) => o.id === "mint")!.color);
  assert.equal(p.skirt, "tutu");
  assert.equal(p.faceW, FACE_SHAPES.slim.faceW);
  assert.equal(p.faceH, FACE_SHAPES.slim.faceH);
  assert.notEqual(p.dress, p.skin); // 軀幹一律是衣服，不是皮膚
});

test("save and load round-trip, and broken data falls back safely", () => {
  const d = withOption(withOption(DEFAULT_DESIGN, "face", "sweet"), "hair", "curly");
  assert.deepEqual(parseDesign(serializeDesign(d)), d);
  assert.deepEqual(parseDesign(null), DEFAULT_DESIGN);
  assert.deepEqual(parseDesign(undefined), DEFAULT_DESIGN);
  assert.deepEqual(parseDesign(""), DEFAULT_DESIGN);
  assert.deepEqual(parseDesign("{not json"), DEFAULT_DESIGN);
  assert.deepEqual(parseDesign("42"), DEFAULT_DESIGN);
  assert.deepEqual(parseDesign("null"), DEFAULT_DESIGN);
  assert.deepEqual(parseDesign("[1,2]"), DEFAULT_DESIGN);
});

test("one bad field does not spoil the rest of a saved design", () => {
  const raw = JSON.stringify({ v: 1, face: "round", hair: "twin", hairColor: 123, skin: "wheat", eye: null, dress: "sky", skirt: "mini" });
  const d = parseDesign(raw);
  assert.equal(d.face, DEFAULT_DESIGN.face); // 沒有的臉型 → 預設
  assert.equal(d.hairColor, DEFAULT_DESIGN.hairColor);
  assert.equal(d.eye, DEFAULT_DESIGN.eye);
  assert.equal(d.hair, "twin");
  assert.equal(d.skin, "wheat");
  assert.equal(d.dress, "sky");
  assert.equal(d.skirt, "mini");
});

test("randomDesign is always valid and can reach every option", () => {
  let seed = 12345;
  const rng = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const seen = new Map<string, Set<string>>(DESIGN_SLOTS.map((s) => [s.id, new Set()]));
  for (let i = 0; i < 400; i++) {
    const d = randomDesign(rng);
    for (const slot of DESIGN_SLOTS) {
      const v = currentOf(d, slot.id);
      assert.ok(optionsFor(slot.id).some((o) => o.id === v));
      seen.get(slot.id)!.add(v);
    }
  }
  for (const slot of DESIGN_SLOTS) assert.equal(seen.get(slot.id)!.size, optionsFor(slot.id).length, `${slot.id} not fully reachable`);
  // rng 回傳最大值也不會超出範圍
  assert.ok(optionsFor("face").some((o) => o.id === randomDesign(() => 0.999999).face));
});

test("thumbnail cache keys ignore what a thumbnail cannot show", () => {
  const a = DEFAULT_DESIGN;
  const b = withOption(a, "dress", "pink");
  assert.equal(thumbKey(a, "face"), thumbKey(b, "face")); // 換洋裝顏色，臉的縮圖不用重拍
  assert.equal(thumbKey(a, "hair"), thumbKey(b, "hair"));
  assert.notEqual(thumbKey(a, "face"), thumbKey(withOption(a, "skin", "cocoa"), "face"));
  assert.notEqual(thumbKey(a, "hair"), thumbKey(withOption(a, "hairColor", "pink"), "hair"));
});

// ---------- 3D：每一種組合都畫得出來，臉型真的不一樣 ----------
function faceMesh(root: Object3D): Mesh {
  let found: Mesh | null = null;
  root.traverse((o) => {
    if (o instanceof Mesh && o.name === "face" && !found) found = o;
  });
  assert.ok(found, "face mesh");
  return found;
}

test("every face shape, hairstyle and skirt builds a princess", () => {
  for (const face of FACE_SHAPE_IDS) {
    for (const hair of HAIR_SHAPES) {
      const p = createPrincess(designToPreset(withOption(withOption(DEFAULT_DESIGN, "face", face), "hair", hair)));
      assert.ok(p.root.children.length > 0);
      p.dispose();
    }
  }
  for (const skirt of SKIRT_SHAPES) {
    const p = createPrincess(designToPreset(withOption(DEFAULT_DESIGN, "skirt", skirt)));
    let skirts = 0;
    p.root.traverse((o) => o.name.toLowerCase().includes("skirt") && skirts++);
    assert.ok(skirts > 0, `${skirt} has no skirt parts`);
    p.dispose();
  }
});

test("the head really gets narrower with a narrower face shape (and keeps the same height order)", () => {
  const widthOf = (face: (typeof FACE_SHAPE_IDS)[number]): { w: number; h: number } => {
    const p = createPrincess(designToPreset(withOption(DEFAULT_DESIGN, "face", face)));
    p.root.updateMatrixWorld(true);
    const size = new Box3().setFromObject(faceMesh(p.root)).getSize(new Vector3());
    p.dispose();
    return { w: size.x, h: size.y };
  };
  const slim = widthOf("slim");
  const egg = widthOf("egg");
  const sweet = widthOf("sweet");
  assert.ok(slim.w < egg.w && egg.w < sweet.w, `widths ${slim.w} ${egg.w} ${sweet.w}`);
  assert.ok(slim.h > sweet.h, `slim should be longer: ${slim.h} vs ${sweet.h}`);
  for (const s of [slim, egg, sweet]) assert.ok(s.w < s.h * 0.95, `head must stay oval, not round: ${s.w} x ${s.h}`);
});

test("the custom princess never looks like one of the three built-in ones", () => {
  const custom = designToPreset(DEFAULT_DESIGN);
  for (const p of PRESETS) {
    const same = p.hairStyle === custom.hairStyle && p.hair === custom.hair && p.dress === custom.dress && p.skin === custom.skin;
    assert.ok(!same, `default design duplicates ${p.id}`);
  }
});
