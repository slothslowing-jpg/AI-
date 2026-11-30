import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RULES } from "../src/economy/rules.ts";
import { PRESETS } from "../src/room/princess.ts";
import { BED, OBSTACLES, SOFA, WALK_AREA } from "../src/room/plan.ts";
import {
  buildCatalog,
  CATEGORY_IDS,
  colorDistance,
  FURNITURE_KINDS,
  FURNITURE_SLOTS,
  JEWELRY_KINDS,
  JEWELRY_STYLES,
  lookSignature,
  MIN_PANTS_COVER,
  PANTS_COVER,
  slotOf,
  validateLook,
  type Item,
} from "../src/shop/catalog.ts";
import {
  buy,
  emptyWardrobe,
  isOwned,
  isWorn,
  parse,
  resolveLooks,
  serialize,
  takeOff,
  wear,
} from "../src/shop/wardrobe.ts";

const raw = JSON.parse(readFileSync(new URL("../content/shop.json", import.meta.url), "utf8"));
const catalog = buildCatalog(raw);
const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;
const itemsOf = (c: string): Item[] => catalog.categories.find((x) => x.id === c)!.items;
const first = (c: string): Item => itemsOf(c)[0];

test("catalog: 11 categories in the agreed order, each with exactly 20 items", () => {
  assert.deepEqual(catalog.categories.map((c) => c.id), [...CATEGORY_IDS]);
  for (const c of catalog.categories) assert.equal(c.items.length, RULES.shop.itemsPerCategory, c.id);
  assert.equal(catalog.items.length, 220);
});

test("catalog: ids and names are unique, ids are prefixed by their category", () => {
  assert.equal(new Set(catalog.items.map((i) => i.id)).size, 220);
  for (const c of catalog.categories) {
    assert.equal(new Set(c.items.map((i) => i.name)).size, 20, `${c.id} names`);
    for (const i of c.items) assert.ok(i.id.startsWith(`${c.id}-`), i.id);
  }
});

test("prices: price = basePrice + 5, whole coins, affordable, never free", () => {
  for (const i of catalog.items) {
    assert.ok(Number.isInteger(i.basePrice) && i.basePrice > 0, `${i.id} base`);
    assert.equal(i.price, i.basePrice + RULES.shop.priceAdjustmentPerItem, i.id);
    assert.ok(i.price <= 60, `${i.id} costs ${i.price}, too expensive for a child's coin income`);
  }
  // 同一類越後面的越貴（不會倒退）
  for (const c of catalog.categories) {
    for (let k = 1; k < c.items.length; k++) assert.ok(c.items[k].price >= c.items[k - 1].price, `${c.id} order`);
  }
});

test("every item has a valid look and no two items in a category look the same", () => {
  for (const c of catalog.categories) {
    const seen = new Set<string>();
    for (const i of c.items) {
      assert.equal(validateLook(c.id, i.look), null, i.id);
      const sig = lookSignature(i.look);
      assert.ok(!seen.has(sig), `${i.id} looks identical to another ${c.id} item`);
      seen.add(sig);
    }
  }
});

test("variety: each category offers clearly different shapes, not only different colours", () => {
  const distinct = (c: string, key: string): number =>
    new Set(itemsOf(c).map((i) => (i.look as unknown as Record<string, unknown>)[key])).size;
  assert.equal(distinct("hair", "shape"), 10);
  assert.ok(distinct("glasses", "shape") >= 7);
  assert.ok(distinct("top", "style") >= 8);
  assert.equal(distinct("pants", "length"), 5);
  assert.equal(distinct("skirt", "shape"), 7);
  assert.equal(distinct("shoes", "type"), 8); // 鞋頭、鞋口、鞋底、鞋跟都不一樣
  assert.equal(distinct("furniture", "kind"), 20);
  assert.equal(distinct("wallpaper", "pattern"), 10);
  assert.equal(distinct("floor", "pattern"), 10);
  assert.equal(distinct("pet", "kind"), 10);
});

test("shoes include long boots, slippers and high heels", () => {
  const types = new Set(itemsOf("shoes").map((i) => (i.look as { type: string }).type));
  for (const t of ["longBoot", "slipper", "heel"]) assert.ok(types.has(t), t);
});

test("jewelry is one category of 20, shared by headwear, earring, ring and necklace", () => {
  const jewelry = raw.categories.find((c: { id: string }) => c.id === "jewelry");
  assert.deepEqual(jewelry.styles, [...JEWELRY_STYLES]);
  for (const style of JEWELRY_STYLES) {
    const list = itemsOf("jewelry").filter((i) => (i.look as { style: string }).style === style);
    assert.equal(list.length, 5, style);
    const kinds = new Set(list.map((i) => (i.look as { kind: string }).kind));
    assert.deepEqual([...kinds].sort(), [...JEWELRY_KINDS[style]].sort(), style);
  }
});

test("clothing rule: every top covers the chest and is never skin coloured", () => {
  const skins = PRESETS.map((p) => hex(p.skin));
  for (const i of itemsOf("top")) {
    assert.equal(i.coversChest, true, `${i.id} must cover the chest`);
    const look = i.look as { color: string };
    for (const skin of skins) assert.ok(colorDistance(look.color, skin) > 45, `${i.id} looks like skin ${skin}`);
  }
});

test("clothing rule: every pants/skirt covers the hips, shorts are not too short", () => {
  const skins = PRESETS.map((p) => hex(p.skin));
  for (const i of [...itemsOf("pants"), ...itemsOf("skirt")]) {
    assert.equal(i.coversHips, true, `${i.id} must cover the hips`);
    const color = (i.look as { color: string }).color;
    for (const skin of skins) assert.ok(colorDistance(color, skin) > 45, `${i.id} looks like skin ${skin}`);
  }
  for (const i of itemsOf("pants")) {
    const len = (i.look as { length: keyof typeof PANTS_COVER }).length;
    assert.ok(PANTS_COVER[len] >= MIN_PANTS_COVER, `${i.id} too short`);
  }
});

test("furniture: every kind fits its slot, and slots never block walkable floor (or are registered obstacles), bed or sofa", () => {
  for (const [kind, f] of Object.entries(FURNITURE_KINDS)) {
    const slot = FURNITURE_SLOTS[f.slot];
    assert.ok(f.w <= slot.w + 1e-9, `${kind} too wide`);
    assert.ok(f.d <= slot.d + 1e-9, `${kind} too deep`);
    assert.ok(f.h <= slot.maxH + 1e-9, `${kind} too tall`);
  }
  const rects = Object.entries(FURNITURE_SLOTS).map(([id, s]) => {
    const alongX = Math.abs(Math.sin(s.yaw)) < 0.5; // 沿 x 方向的牆
    const hw = (alongX ? s.w : s.d) / 2;
    const hd = (alongX ? s.d : s.w) / 2;
    return { id, minX: s.x - hw, maxX: s.x + hw, minZ: s.z - hd, maxZ: s.z + hd };
  });
  const overlap = (a: typeof rects[number], b: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
    a.minX < b.maxX - 1e-9 && a.maxX > b.minX + 1e-9 && a.minZ < b.maxZ - 1e-9 && a.maxZ > b.minZ + 1e-9;
  const bed = { minX: BED.x - BED.width / 2, maxX: BED.x + BED.width / 2, minZ: BED.z - BED.length / 2, maxZ: BED.z + BED.length / 2 };
  const sofa = { minX: SOFA.x - SOFA.width / 2, maxX: SOFA.x + SOFA.width / 2, minZ: SOFA.z - SOFA.depth / 2, maxZ: SOFA.z + SOFA.depth / 2 };
  const contains = (outer: { minX: number; maxX: number; minZ: number; maxZ: number }, r: typeof rects[number]) =>
    r.minX >= outer.minX - 1e-9 && r.maxX <= outer.maxX + 1e-9 && r.minZ >= outer.minZ - 1e-9 && r.maxZ <= outer.maxZ + 1e-9;
  for (const r of rects) {
    // 家具位置要嘛在可行走範圍外面，要嘛整個被登記成障礙物（公主會繞過去，不會穿過家具）
    const registered = OBSTACLES.some((o) => o.id === `slot:${r.id}` && contains(o.rect, r));
    assert.ok(!overlap(r, WALK_AREA) || registered, `${r.id} blocks the walking area and is not a registered obstacle`);
    assert.ok(!overlap(r, bed), `${r.id} overlaps the bed`);
    assert.ok(!overlap(r, sofa), `${r.id} overlaps the sofa`);
    assert.ok(r.minX >= -5 && r.maxX <= 5 && r.minZ >= -3 && r.maxZ <= 2.4, `${r.id} outside the room`);
  }
  for (let a = 0; a < rects.length; a++) {
    for (let b = a + 1; b < rects.length; b++) assert.ok(!overlap(rects[a], rects[b]), `${rects[a].id} overlaps ${rects[b].id}`);
  }
  // 窗戶下緣離地約 0.9，窗下的家具要比窗矮
  assert.ok(FURNITURE_SLOTS["back-mid"].maxH < 0.9);
});

test("slots: pants and skirts share the bottom slot; jewelry is split by style", () => {
  assert.equal(slotOf(first("pants")), "bottom");
  assert.equal(slotOf(first("skirt")), "bottom");
  const slots = new Set(itemsOf("jewelry").map(slotOf));
  assert.deepEqual([...slots].sort(), ["earring", "headwear", "necklace", "ring"]);
  assert.equal(slotOf(itemsOf("furniture")[0]).startsWith("furniture:"), true);
});

// ---------- 買賣與穿戴 ----------
test("buy: not enough coins changes nothing and coins never go negative", () => {
  const item = first("hair"); // 10 枚
  const r = buy(emptyWardrobe(), item, item.price - 1);
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.reason, "insufficient");
    assert.equal(r.missing, 1);
  }
  const zero = buy(emptyWardrobe(), item, 0);
  assert.equal(zero.ok, false);
});

test("buy: pays the price, owns and wears the item; buying twice is refused", () => {
  const item = first("hair");
  const r = buy(emptyWardrobe(), item, 25);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.coins, 25 - item.price);
  assert.ok(isOwned(r.wardrobe, item));
  assert.ok(isWorn(r.wardrobe, item));
  const again = buy(r.wardrobe, item, 100);
  assert.equal(again.ok, false);
  if (!again.ok) assert.equal(again.reason, "owned");
});

test("buy with exactly the price leaves 0 coins (never below)", () => {
  const item = first("top");
  const r = buy(emptyWardrobe(), item, item.price);
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.coins, 0);
});

test("wear: needs ownership; same slot swaps; pants replace a skirt and vice versa", () => {
  const skirt = first("skirt");
  const pants = first("pants");
  let w = emptyWardrobe();
  assert.equal(wear(w, skirt), w, "cannot wear what you do not own");
  const r1 = buy(w, skirt, 100);
  assert.ok(r1.ok);
  if (!r1.ok) return;
  const r2 = buy(r1.wardrobe, pants, r1.coins);
  assert.ok(r2.ok);
  if (!r2.ok) return;
  w = r2.wardrobe;
  assert.ok(isWorn(w, pants));
  assert.ok(!isWorn(w, skirt), "buying pants takes the skirt off");
  assert.ok(isOwned(w, skirt), "but the skirt is still owned");
  w = wear(w, skirt);
  assert.ok(isWorn(w, skirt));
  assert.ok(!isWorn(w, pants));
});

test("takeOff clears a slot; the item stays owned", () => {
  const item = first("shoes");
  const r = buy(emptyWardrobe(), item, 100);
  assert.ok(r.ok);
  if (!r.ok) return;
  const w = takeOff(r.wardrobe, "shoes");
  assert.ok(!isWorn(w, item));
  assert.ok(isOwned(w, item));
  assert.equal(takeOff(w, "shoes"), w);
});

test("jewelry of different styles can be worn together; same style swaps", () => {
  const list = itemsOf("jewelry");
  const ring = list.find((i) => (i.look as { style: string }).style === "ring")!;
  const necklace = list.find((i) => (i.look as { style: string }).style === "necklace")!;
  const ring2 = list.filter((i) => (i.look as { style: string }).style === "ring")[1];
  let w = emptyWardrobe();
  for (const it of [ring, necklace, ring2]) {
    const r = buy(w, it, 500);
    assert.ok(r.ok);
    if (r.ok) w = r.wardrobe;
  }
  assert.ok(isWorn(w, necklace));
  assert.ok(isWorn(w, ring2));
  assert.ok(!isWorn(w, ring));
});

test("furniture: one piece per spot, and every spot can hold a piece at the same time", () => {
  let w = emptyWardrobe();
  const bySlot = new Map<string, Item[]>();
  for (const it of itemsOf("furniture")) {
    const s = (it.look as { slot: string }).slot;
    bySlot.set(s, [...(bySlot.get(s) ?? []), it]);
  }
  assert.equal(bySlot.size, 4);
  for (const list of bySlot.values()) assert.equal(list.length, 5);
  for (const list of bySlot.values()) {
    for (const it of list.slice(0, 2)) {
      const r = buy(w, it, 1000);
      assert.ok(r.ok);
      if (r.ok) w = r.wardrobe;
    }
  }
  const looks = resolveLooks(w, catalog);
  assert.deepEqual(Object.keys(looks.furniture).sort(), ["back-left", "back-mid", "edge", "left-front"]);
});

test("resolveLooks: shows what is worn, and a preview temporarily replaces its slot only", () => {
  const hairA = itemsOf("hair")[0];
  const hairB = itemsOf("hair")[1];
  const top = first("top");
  let w = emptyWardrobe();
  for (const it of [hairA, top]) {
    const r = buy(w, it, 1000);
    assert.ok(r.ok);
    if (r.ok) w = r.wardrobe;
  }
  const base = resolveLooks(w, catalog);
  assert.deepEqual(base.hair, hairA.look);
  assert.deepEqual(base.top, top.look);
  const preview = resolveLooks(w, catalog, hairB);
  assert.deepEqual(preview.hair, hairB.look);
  assert.deepEqual(preview.top, top.look);
  assert.deepEqual(resolveLooks(w, catalog).hair, hairA.look, "preview does not change the saved outfit");
  // 預覽裙子會暫時脫掉褲子
  const pants = first("pants");
  const r = buy(w, pants, 1000);
  assert.ok(r.ok);
  if (!r.ok) return;
  const withSkirt = resolveLooks(r.wardrobe, catalog, first("skirt"));
  assert.equal(withSkirt.bottom?.kind, "skirt");
});

test("save and load round-trips, and broken saves are cleaned up", () => {
  let w = emptyWardrobe();
  for (const it of [first("hair"), first("pet"), first("wallpaper")]) {
    const r = buy(w, it, 1000);
    assert.ok(r.ok);
    if (r.ok) w = r.wardrobe;
  }
  assert.deepEqual(parse(serialize(w), catalog), w);

  assert.deepEqual(parse(null, catalog), emptyWardrobe());
  assert.deepEqual(parse("not json", catalog), emptyWardrobe());
  assert.deepEqual(parse("42", catalog), emptyWardrobe());
  const dirty = JSON.stringify({
    v: 1,
    owned: ["hair-01", "hair-01", "nope-99", 7],
    worn: { hair: "hair-01", top: "top-01", shoes: "nope-99", pet: "hair-01" },
  });
  const cleaned = parse(dirty, catalog);
  assert.deepEqual(cleaned.owned, ["hair-01"]);
  assert.deepEqual(cleaned.worn, { hair: "hair-01" }); // 沒買過的、不存在的、位置不對的都被濾掉
});

test("buildCatalog rejects broken data", () => {
  const bad = { categories: [{ id: "hair", name: "髮型", items: [{ id: "hair-01", name: "x", basePrice: 5, price: 10, look: { shape: "nope" } }] }] };
  assert.throws(() => buildCatalog(bad));
  assert.throws(() => buildCatalog({ categories: [{ id: "weapons", name: "x", items: [] }] }));
});
