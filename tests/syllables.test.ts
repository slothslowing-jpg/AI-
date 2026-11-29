import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildSyllable, validInitials, type FinalRule } from "../src/learning/syllables.ts";
import type { ZhuyinSymbol } from "../src/learning/quiz.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const ALL: ZhuyinSymbol[] = read("../content/zhuyin.json").symbols;
const RULES: FinalRule[] = read("../content/syllables.json").finals;

test("known syllables are built with the right pinyin", () => {
  assert.deepEqual(buildSyllable(ALL, RULES, "ㄅ", "ㄚ"), { zhuyin: "ㄅㄚ", pinyin: "ba" });
  assert.deepEqual(buildSyllable(ALL, RULES, "ㄐ", "ㄧ"), { zhuyin: "ㄐㄧ", pinyin: "ji" });
  assert.deepEqual(buildSyllable(ALL, RULES, "ㄓ", "ㄨ"), { zhuyin: "ㄓㄨ", pinyin: "zhu" });
  assert.deepEqual(buildSyllable(ALL, RULES, "ㄕ", "ㄚ"), { zhuyin: "ㄕㄚ", pinyin: "sha" });
});

test("combinations that are not syllables return null", () => {
  assert.equal(buildSyllable(ALL, RULES, "ㄐ", "ㄨ"), null);
  assert.equal(buildSyllable(ALL, RULES, "ㄖ", "ㄚ"), null);
  assert.equal(buildSyllable(ALL, RULES, "ㄈ", "ㄧ"), null);
  assert.equal(buildSyllable(ALL, RULES, "ㄅ", "ㄩ"), null); // 未收錄的韻母
});

test("syllable counts per final: ㄚ 17, ㄧ 10, ㄨ 18", () => {
  assert.equal(validInitials(RULES, "ㄚ").length, 17);
  assert.equal(validInitials(RULES, "ㄧ").length, 10);
  assert.equal(validInitials(RULES, "ㄨ").length, 18);
});

test("every rule refers to real symbols and has no duplicates", () => {
  for (const r of RULES) {
    assert.ok(ALL.some((s) => s.symbol === r.final && s.type === "韻母"), r.final);
    assert.equal(new Set(r.initials).size, r.initials.length, `dup in ${r.final}`);
    for (const ini of r.initials) {
      assert.ok(ALL.some((s) => s.symbol === ini && s.type === "聲母"), ini);
      assert.ok(buildSyllable(ALL, RULES, ini, r.final), `${ini}${r.final}`);
    }
  }
});
