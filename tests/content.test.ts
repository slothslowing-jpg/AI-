import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RULES } from "../src/economy/rules.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));

test("zhuyin.json has all 37 symbols, unique, 21 聲母 and 16 韻母", () => {
  const { symbols } = read("../content/zhuyin.json");
  assert.equal(symbols.length, 37);
  assert.equal(new Set(symbols.map((s: { symbol: string }) => s.symbol)).size, 37);
  assert.equal(symbols.filter((s: { type: string }) => s.type === "聲母").length, 21);
  assert.equal(symbols.filter((s: { type: string }) => s.type === "韻母").length, 16);
});

test("rules.json matches the constants in src/economy/rules.ts", () => {
  const json = read("../content/rules.json");
  assert.deepEqual(json.coins, RULES.coins);
  assert.deepEqual(json.shop, RULES.shop);
});

test("shop.json has 11 categories and 首飾 has four styles", () => {
  const { categories } = read("../content/shop.json");
  assert.equal(categories.length, 11);
  const jewelry = categories.find((c: { id: string }) => c.id === "jewelry");
  assert.deepEqual(jewelry.styles, ["headwear", "earring", "ring", "necklace"]);
});
