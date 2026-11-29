import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BED_ACCESS,
  BED_SPOT,
  SOFA_ACCESS,
  SOFA_SPOT,
  WALK_AREA,
  clampToWalkArea,
  planFor,
} from "../src/room/plan.ts";
import { RoomController } from "../src/room/controller.ts";

function settle(c: RoomController, seconds = 20): void {
  for (let i = 0; i < seconds * 60 && c.getState().busy; i++) c.update(1 / 60);
}

test("taps outside the walkable area are clamped inside it", () => {
  assert.deepEqual(clampToWalkArea(-10, 10), { x: WALK_AREA.minX, z: WALK_AREA.maxZ });
  assert.deepEqual(clampToWalkArea(1, 1), { x: 1, z: 1 });
});

test("lying: walk to bed side, then enter bed", () => {
  const steps = planFor({ furniture: null }, { kind: "lie" });
  assert.equal(steps.length, 2);
  assert.deepEqual([steps[0].x, steps[0].z, steps[0].walking], [BED_ACCESS.x, BED_ACCESS.z, true]);
  assert.equal(steps[1].pose, "lie");
  assert.equal(steps[1].furniture, "bed");
  assert.deepEqual([steps[1].x, steps[1].z], [BED_SPOT.x, BED_SPOT.z]);
});

test("from the bed, going to the sofa gets up first, via the bed side", () => {
  const steps = planFor({ furniture: "bed" }, { kind: "sit" });
  assert.equal(steps[0].furniture, null);
  assert.equal(steps[0].pose, "stand");
  assert.deepEqual([steps[0].x, steps[0].z], [BED_ACCESS.x, BED_ACCESS.z]);
  assert.equal(steps.at(-1)?.pose, "sit");
});

test("already on the target furniture means nothing to do", () => {
  assert.deepEqual(planFor({ furniture: "bed" }, { kind: "lie" }), []);
  assert.deepEqual(planFor({ furniture: "sofa" }, { kind: "sit" }), []);
  assert.deepEqual(planFor({ furniture: null }, { kind: "stand" }), []);
});

test("every walking step ends inside the walkable area", () => {
  for (const action of [
    { kind: "walk", x: 99, z: -99 },
    { kind: "sit" },
    { kind: "lie" },
  ] as const) {
    for (const s of planFor({ furniture: null }, action)) {
      if (!s.walking) continue;
      assert.ok(s.x >= WALK_AREA.minX && s.x <= WALK_AREA.maxX, `x ${s.x}`);
      assert.ok(s.z >= WALK_AREA.minZ && s.z <= WALK_AREA.maxZ, `z ${s.z}`);
    }
  }
});

test("controller: lie on the bed, then walk away", () => {
  const c = new RoomController();
  c.act({ kind: "lie" });
  settle(c);
  let st = c.getState();
  assert.equal(st.pose, "lie");
  assert.equal(st.furniture, "bed");
  assert.ok(Math.abs(st.x - BED_SPOT.x) < 0.01 && Math.abs(st.z - BED_SPOT.z) < 0.01);
  assert.ok(Math.abs(st.y - BED_SPOT.y) < 0.01);

  c.act({ kind: "walk", x: 1, z: 1 });
  settle(c);
  st = c.getState();
  assert.equal(st.pose, "stand");
  assert.equal(st.furniture, null);
  assert.ok(Math.abs(st.x - 1) < 0.01 && Math.abs(st.z - 1) < 0.01);
  assert.equal(st.y, 0);
});

test("controller: sit pose has thighs forward and shins down", () => {
  const c = new RoomController();
  c.act({ kind: "sit" });
  settle(c);
  assert.equal(c.getState().furniture, "sofa");
  let p = c.update(1 / 60);
  for (let i = 0; i < 120; i++) p = c.update(1 / 60); // 讓姿勢完全靠近目標
  assert.ok(Math.abs(p.thighL - -1.5) < 0.02, `thigh ${p.thighL}`); // 大腿朝前
  assert.ok(Math.abs(p.kneeL - 1.5) < 0.02, `knee ${p.kneeL}`); // 小腿向下
  assert.ok(Math.abs(p.x - SOFA_SPOT.x) < 0.01 && Math.abs(p.z - SOFA_SPOT.z) < 0.01);
  assert.ok(Math.abs(Math.hypot(p.x - SOFA_ACCESS.x, p.z - SOFA_ACCESS.z) - 0.85) < 0.01);
});

test("controller: lying body is horizontal and head points along the bed", () => {
  const c = new RoomController();
  c.act({ kind: "lie" });
  settle(c);
  let p = c.update(1 / 60);
  for (let i = 0; i < 120; i++) p = c.update(1 / 60);
  assert.ok(Math.abs(p.pitch - -Math.PI / 2) < 0.02);
  assert.ok(Math.abs(p.yaw) < 0.01); // yaw 0 + pitch -90° → 頭朝 -z（床頭方向）
});

test("a new command during entering furniture waits for the move to finish", () => {
  const c = new RoomController();
  c.act({ kind: "lie" });
  // 走到床邊（走路步驟）後進入「上床」步驟
  for (let i = 0; i < 20 * 60 && !(c.getState().busy && c.getState().pose === "lie"); i++) c.update(1 / 60);
  c.act({ kind: "walk", x: 2, z: 1 }); // 上床途中收到指令 → 先記著
  settle(c);
  const st = c.getState();
  assert.equal(st.furniture, null);
  assert.ok(Math.abs(st.x - 2) < 0.01 && Math.abs(st.z - 1) < 0.01);
});
