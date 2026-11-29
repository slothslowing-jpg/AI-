import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCoinDelta } from "../src/economy/coins.ts";

test("coin balance never goes below zero", () => {
  assert.equal(applyCoinDelta(3, -5), 0);
  assert.equal(applyCoinDelta(0, -5), 0);
});

test("coin balance adds positive deltas", () => {
  assert.equal(applyCoinDelta(10, 1), 11);
});

test("invalid inputs are rejected", () => {
  assert.throws(() => applyCoinDelta(-1, 1), RangeError);
  assert.throws(() => applyCoinDelta(1.5, 1), RangeError);
  assert.throws(() => applyCoinDelta(1, 0.5), RangeError);
});
