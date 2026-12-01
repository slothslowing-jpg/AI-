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
  assert.deepEqual(json.pet, RULES.pet);
});

test("shop.json has 11 categories and 首飾 has four styles", () => {
  const { categories } = read("../content/shop.json");
  assert.equal(categories.length, 11);
  const jewelry = categories.find((c: { id: string }) => c.id === "jewelry");
  assert.deepEqual(jewelry.styles, ["headwear", "earring", "ring", "necklace"]);
});

test("every zhuyin symbol has an example word, its zhuyin reading and a picture", () => {
  const { symbols } = read("../content/zhuyin.json");
  for (const s of symbols as { symbol: string; word: string; reading: string; emoji: string }[]) {
    assert.ok(s.word && s.reading && s.emoji, `${s.symbol} 缺例字資料`);
    assert.ok(s.reading.includes(s.symbol), `${s.symbol} 的例字讀法「${s.reading}」裡沒有這個符號`);
    assert.ok(!/[A-Za-z]/.test(s.reading), `${s.symbol} 的讀法不可有英文字母`);
  }
});
