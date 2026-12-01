import { test } from "node:test";
import assert from "node:assert/strict";
import { ACT_EMOTES, ACT_SECONDS, actPose, NEUTRAL, STAGE_SCALE, type PetAct } from "../src/room/petact.ts";

const ACTS = Object.keys(ACT_SECONDS) as PetAct[];

test("every act starts and ends at the neutral pose (no pop)", () => {
  for (const a of ACTS) {
    assert.deepEqual(actPose(a, 0), NEUTRAL, a);
    assert.deepEqual(actPose(a, ACT_SECONDS[a]), NEUTRAL, a);
    assert.deepEqual(actPose(a, ACT_SECONDS[a] + 5), NEUTRAL, a);
    assert.deepEqual(actPose(a, -1), NEUTRAL, a);
    assert.deepEqual(actPose(a, Number.NaN), NEUTRAL, a);
  }
});

test("poses stay finite, small and never flip the pet inside out", () => {
  for (const a of ACTS) {
    for (let t = 0; t <= ACT_SECONDS[a]; t += 0.02) {
      const p = actPose(a, t);
      for (const v of Object.values(p)) assert.ok(Number.isFinite(v), `${a} ${t}`);
      assert.ok(p.dy >= 0 && p.dy <= 0.25, `${a} dy ${p.dy}`);
      assert.ok(Math.abs(p.pitch) <= 0.6 && Math.abs(p.roll) <= 0.4, `${a} tilt`);
      for (const s of [p.sx, p.sy, p.sz]) assert.ok(s > 0.7 && s < 1.3, `${a} scale ${s}`);
    }
  }
});

test("sleeping flattens the pet; playing makes it hop; growing makes it swell", () => {
  const mid = (a: PetAct) => actPose(a, ACT_SECONDS[a] / 2);
  assert.ok(mid("sleep").sy < 0.95);
  assert.ok(mid("grow").sy > 1.1);
  let hop = 0;
  for (let t = 0; t < ACT_SECONDS.play; t += 0.02) hop = Math.max(hop, actPose("play", t).dy);
  assert.ok(hop > 0.1);
});

test("every act has at least one floating emoji, and growth stages get bigger", () => {
  for (const a of ACTS) assert.ok(ACT_EMOTES[a].length >= 1, a);
  assert.ok(STAGE_SCALE.baby < STAGE_SCALE.teen && STAGE_SCALE.teen < STAGE_SCALE.adult);
  assert.equal(STAGE_SCALE.adult, 1);
});
