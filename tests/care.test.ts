import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RULES } from "../src/economy/rules.ts";
import {
  addExp,
  care,
  decay,
  expInLevel,
  expToNext,
  feed,
  isSad,
  levelOf,
  levelsToNextStage,
  newPet,
  parseBook,
  pat,
  play,
  serializeBook,
  stageOf,
  topNeed,
  type PetState,
} from "../src/care/care.ts";
import { adoptStarter, hasPet, ownedPets, STARTER_PET_IDS, starterPets } from "../src/care/adopt.ts";
import { buildCatalog, type RawShop } from "../src/shop/catalog.ts";
import { buy, emptyWardrobe } from "../src/shop/wardrobe.ts";

const R = RULES.pet;
const MIN = 60_000;
const catalog = buildCatalog(JSON.parse(readFileSync(new URL("../content/shop.json", import.meta.url), "utf8")) as RawShop);
const pet = (over: Partial<PetState["stats"]> = {}, exp = 0, at = 0): PetState => ({
  stats: { ...newPet(0).stats, ...over },
  exp,
  at,
});

test("new pet starts at the start value, level 1, baby", () => {
  const p = newPet(5);
  assert.deepEqual(p.stats, { food: 80, mood: 80, clean: 80, energy: 80 });
  assert.equal(levelOf(p.exp), 1);
  assert.equal(stageOf(levelOf(p.exp)), "baby");
  assert.equal(p.at, 5);
});

test("level = 1 + exp/50, stages change at Lv4 and Lv8", () => {
  assert.equal(levelOf(0), 1);
  assert.equal(levelOf(49), 1);
  assert.equal(levelOf(50), 2);
  assert.equal(stageOf(3), "baby");
  assert.equal(stageOf(4), "teen");
  assert.equal(stageOf(7), "teen");
  assert.equal(stageOf(8), "adult");
  assert.equal(expInLevel(130), 30);
  assert.equal(expToNext(130), 20);
  assert.equal(levelsToNextStage(1), 3);
  assert.equal(levelsToNextStage(4), 4);
  assert.equal(levelsToNextStage(8), null);
});

test("addExp reports level-ups and stage-ups, ignores non-positive amounts", () => {
  const p = pet({}, 40);
  const r = addExp(p, 10);
  assert.equal(r.pet.exp, 50);
  assert.equal(r.leveledUp, true);
  assert.equal(r.stageUp, false);
  const up = addExp(pet({}, 149), 1); // Lv3 -> Lv4
  assert.equal(up.stageUp, true);
  assert.equal(addExp(p, 0).pet, p);
  assert.equal(addExp(p, -5).pet, p);
  assert.equal(addExp(pet({}, 0), 2).leveledUp, false);
});

test("decay drops every stat by 1 per 2 minutes and keeps the remainder time", () => {
  const p = pet({}, 0, 0);
  assert.equal(decay(p, MIN), p); // 還不到 2 分鐘
  const d = decay(p, 5 * MIN); // 兩次
  assert.deepEqual(d.stats, { food: 78, mood: 78, clean: 78, energy: 78 });
  assert.equal(d.at, 4 * MIN);
});

test("decay never goes below the floor, even after a very long absence", () => {
  const d = decay(pet(), 100 * 24 * 60 * MIN);
  for (const v of Object.values(d.stats)) assert.equal(v, R.decayFloor);
  assert.equal(isSad(d.stats), true); // 會難過，但不會「死掉」
});

test("decay leaves a stat that is already under the floor alone", () => {
  const d = decay(pet({ clean: 4 }), 60 * MIN);
  assert.equal(d.stats.clean, 4);
  assert.equal(d.stats.food, 50);
});

test("decay copes with the clock going backwards", () => {
  const p = pet({}, 0, 10 * MIN);
  const d = decay(p, 3 * MIN);
  assert.equal(d.at, 3 * MIN);
  assert.deepEqual(d.stats, p.stats);
});

test("isSad when any stat is under 25", () => {
  assert.equal(isSad(pet().stats), false);
  assert.equal(isSad(pet({ mood: 24 }).stats), true);
  assert.equal(isSad(pet({ mood: 25 }).stats), false);
});

test("topNeed picks the lowest stat under 60, or nothing", () => {
  assert.equal(topNeed(pet().stats), null);
  assert.equal(topNeed(pet({ food: 50, clean: 30 }).stats)?.action, "bath");
  assert.equal(topNeed(pet({ food: 10, clean: 30 }).stats)?.action, "feed");
  assert.equal(topNeed(pet({ energy: 59 }).stats)?.action, "sleep");
  assert.equal(topNeed(pet({ mood: 40 }).stats)?.action, "play");
});

test("feed costs 5 coins, +25 food +5 mood, capped at 100", () => {
  const r = feed(pet({ food: 50, mood: 50 }), 20);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.pet.stats.food, 75);
    assert.equal(r.pet.stats.mood, 55);
    assert.equal(r.coins, 15);
    assert.equal(r.spent, 5);
  }
  const capped = feed(pet({ food: 90, mood: 98 }), 20);
  assert.ok(capped.ok);
  if (capped.ok) {
    assert.equal(capped.pet.stats.food, 100);
    assert.equal(capped.pet.stats.mood, 100);
  }
});

test("feed refuses without enough coins, and when already full — coins never go negative", () => {
  const poor = feed(pet({ food: 10 }), 4);
  assert.deepEqual(poor, { ok: false, reason: "insufficient", missing: 1 });
  assert.deepEqual(feed(pet({ food: 100 }), 50), { ok: false, reason: "full", missing: 0 });
  const exact = feed(pet({ food: 10 }), 5);
  assert.ok(exact.ok);
  if (exact.ok) assert.equal(exact.coins, 0);
});

test("play: +20 mood, -5 food, -8 clean, -12 energy; free; needs energy and food", () => {
  const r = play(pet(), 3);
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.pet.stats, { food: 75, mood: 100, clean: 72, energy: 68 });
    assert.equal(r.coins, 3);
    assert.equal(r.spent, 0);
  }
  assert.deepEqual(play(pet({ energy: 14 }), 0), { ok: false, reason: "tired", missing: 1 });
  assert.deepEqual(play(pet({ food: 9 }), 0), { ok: false, reason: "hungry", missing: 1 });
  assert.ok(play(pet({ energy: 15, food: 10 }), 0).ok);
});

test("play never pushes a stat below 0", () => {
  const r = play(pet({ clean: 3, food: 12, energy: 15 }), 0);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.pet.stats.clean, 0);
    assert.equal(r.pet.stats.energy, 3);
  }
});

test("bath +30 clean +3 mood; sleep +50 energy +5 mood; refused when already at 100", () => {
  const b = care("bath", pet({ clean: 40, mood: 50 }), 0);
  assert.ok(b.ok);
  if (b.ok) {
    assert.equal(b.pet.stats.clean, 70);
    assert.equal(b.pet.stats.mood, 53);
  }
  const s = care("sleep", pet({ energy: 40, mood: 50 }), 0);
  assert.ok(s.ok);
  if (s.ok) {
    assert.equal(s.pet.stats.energy, 90);
    assert.equal(s.pet.stats.mood, 55);
  }
  assert.equal(care("bath", pet({ clean: 100 }), 0).ok, false);
  assert.equal(care("sleep", pet({ energy: 100 }), 0).ok, false);
});

test("pat raises mood by 2", () => {
  assert.equal(pat(pet({ mood: 50 })).stats.mood, 52);
  assert.equal(pat(pet({ mood: 100 })).stats.mood, 100);
});

test("serialize / parse round-trips, drops pets that are no longer owned, fixes broken numbers", () => {
  const book = { "pet-04": pet({ food: 33 }, 120, 777), "pet-05": newPet(1) };
  const back = parseBook(serializeBook(book), ["pet-04"], 9);
  assert.deepEqual(Object.keys(back), ["pet-04"]);
  assert.equal(back["pet-04"].stats.food, 33);
  assert.equal(back["pet-04"].exp, 120);
  assert.equal(back["pet-04"].at, 777);
});

test("parseBook gives a fresh pet for owned pets with no save, and survives garbage", () => {
  assert.equal(parseBook(null, ["pet-04"], 5)["pet-04"].stats.food, 80);
  assert.equal(parseBook("{not json", ["pet-04"], 5)["pet-04"].at, 5);
  assert.equal(parseBook("42", ["pet-04"], 5)["pet-04"].exp, 0);
  const bad = JSON.stringify({ pets: { "pet-04": { stats: { food: "x", mood: 9999, clean: -4, energy: null }, exp: "?", at: "now" } } });
  const p = parseBook(bad, ["pet-04"], 7)["pet-04"];
  assert.deepEqual(p.stats, { food: 80, mood: 100, clean: 0, energy: 80 });
  assert.equal(p.exp, 0);
  assert.equal(p.at, 7);
});

test("the three starter pets exist in the shop and are pets", () => {
  assert.deepEqual(STARTER_PET_IDS, ["pet-04", "pet-05", "pet-06"]);
  const starters = starterPets(catalog);
  assert.equal(starters.length, 3);
  for (const s of starters) assert.equal(s.category, "pet");
});

test("adoptStarter is free, wears the pet, and only works when you have no pet yet", () => {
  const w = emptyWardrobe();
  assert.equal(hasPet(w, catalog), false);
  const adopted = adoptStarter(w, catalog, "pet-05");
  assert.ok(adopted);
  assert.deepEqual(adopted?.owned, ["pet-05"]);
  assert.equal(adopted?.worn.pet, "pet-05");
  assert.equal(adoptStarter(adopted!, catalog, "pet-06"), null); // 已經有寵物了
  assert.equal(adoptStarter(w, catalog, "pet-01"), null); // 不是新手寵物
  assert.equal(adoptStarter(w, catalog, "nope"), null);
});

test("owning a bought pet counts as having a pet; ownedPets lists them", () => {
  const item = catalog.byId.get("pet-01");
  assert.ok(item);
  const r = buy(emptyWardrobe(), item!, 100);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(hasPet(r.wardrobe, catalog), true);
    assert.deepEqual(ownedPets(r.wardrobe, catalog).map((i) => i.id), ["pet-01"]);
    assert.equal(adoptStarter(r.wardrobe, catalog, "pet-04"), null);
  }
});
