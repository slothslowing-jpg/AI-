import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BED_ACCESS,
  BED_SPOT,
  BODY_RADIUS,
  OBSTACLES,
  SEATS,
  SOFA_ACCESS,
  SOFA_SPOT,
  WALK_AREA,
  ZONE_ANCHORS,
  ZONE_IDS,
  clampToWalkArea,
  findPath,
  inflate,
  insideStrict,
  nearestFree,
  planFor,
  segmentCrossesRect,
  type SeatId,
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

// ---------- 屋子分區：路線、座位、區域 ----------
const EPSILON = 1e-6;
const inflated = OBSTACLES.map((o) => inflate(o.rect, BODY_RADIUS - 0.001)); // 比實際略小一點，避免擦邊的誤判

function pathIsClear(from: { x: number; z: number }, pts: { x: number; z: number }[]): boolean {
  let a = from;
  for (const b of pts) {
    for (const r of inflated) if (segmentCrossesRect(a.x, a.z, b.x, b.z, r)) return false;
    if (b.x < WALK_AREA.minX - EPSILON || b.x > WALK_AREA.maxX + EPSILON || b.z < WALK_AREA.minZ - EPSILON || b.z > WALK_AREA.maxZ + EPSILON) return false;
    a = b;
  }
  return true;
}

test("segmentCrossesRect: through, around, grazing an edge, and starting inside", () => {
  const r = { minX: 0, maxX: 2, minZ: 0, maxZ: 2 };
  assert.equal(segmentCrossesRect(-1, 1, 3, 1, r), true);
  assert.equal(segmentCrossesRect(-1, 3, 3, 3, r), false);
  assert.equal(segmentCrossesRect(-1, 0, 3, 0, r), false); // 沿著邊走不算穿過
  assert.equal(segmentCrossesRect(1, 1, 5, 1, r), true); // 從裡面出發
  assert.equal(segmentCrossesRect(-1, -1, 3, 3, r), true); // 斜著穿過
  assert.equal(segmentCrossesRect(-1, -1, -0.1, 3, r), false);
});

test("an open floor is a straight line; a blocked one goes around, never through", () => {
  assert.equal(findPath(0.6, 0.8, 2.5, 1.2).length, 1);
  // 隔著廚房餐檯：從餐檯左邊走到右邊，路線要繞開
  const from = { x: 5.6, z: 0.35 };
  const pts = findPath(from.x, from.z, 9.2, 0.35);
  assert.ok(pts.length >= 2, "should detour around the island");
  assert.ok(pathIsClear(from, pts));
  // 隔著池塘
  const from2 = { x: 4.8, z: 5.0 };
  const pts2 = findPath(from2.x, from2.z, 8.6, 5.0);
  assert.ok(pts2.length >= 2 && pathIsClear(from2, pts2));
  const last = pts2.at(-1) as { x: number; z: number };
  assert.ok(Math.abs(last.x - 8.6) < 1e-9 && Math.abs(last.z - 5.0) < 1e-9);
});

test("a tap on an obstacle ends next to it, not inside it", () => {
  for (const o of OBSTACLES) {
    const cx = (o.rect.minX + o.rect.maxX) / 2;
    const cz = (o.rect.minZ + o.rect.maxZ) / 2;
    const p = nearestFree(cx, cz);
    for (const r of OBSTACLES) assert.ok(!insideStrict(p.x, p.z, inflate(r.rect, BODY_RADIUS - 0.001)), `${o.id} -> (${p.x}, ${p.z}) is inside ${r.id}`);
    assert.ok(p.x >= WALK_AREA.minX && p.x <= WALK_AREA.maxX && p.z >= WALK_AREA.minZ && p.z <= WALK_AREA.maxZ);
  }
});

test("any two free points in the house can be connected without touching furniture", () => {
  let seed = 12345;
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const freePoint = (): { x: number; z: number } =>
    nearestFree(WALK_AREA.minX + rnd() * (WALK_AREA.maxX - WALK_AREA.minX), WALK_AREA.minZ + rnd() * (WALK_AREA.maxZ - WALK_AREA.minZ));
  for (let i = 0; i < 400; i++) {
    const a = freePoint();
    const b = freePoint();
    const pts = findPath(a.x, a.z, b.x, b.z);
    assert.ok(pathIsClear(a, pts), `blocked path (${a.x.toFixed(2)},${a.z.toFixed(2)}) -> (${b.x.toFixed(2)},${b.z.toFixed(2)})`);
    const end = pts.at(-1) as { x: number; z: number };
    assert.ok(Math.hypot(end.x - b.x, end.z - b.z) < 1e-6);
  }
});

test("every seat entrance and zone anchor is free floor inside the walkable area", () => {
  const points: [string, { x: number; z: number }][] = [
    ["bed access", BED_ACCESS],
    ...(Object.entries(SEATS) as [SeatId, (typeof SEATS)[SeatId]][]).map(([id, s]) => [`${id} access`, s.access] as [string, { x: number; z: number }]),
    ...ZONE_IDS.map((z) => [`zone ${z}`, ZONE_ANCHORS[z]] as [string, { x: number; z: number }]),
  ];
  for (const [name, p] of points) {
    assert.ok(p.x >= WALK_AREA.minX && p.x <= WALK_AREA.maxX && p.z >= WALK_AREA.minZ && p.z <= WALK_AREA.maxZ, `${name} outside the walk area`);
    for (const o of OBSTACLES) assert.ok(!insideStrict(p.x, p.z, inflate(o.rect, BODY_RADIUS - 0.001)), `${name} is blocked by ${o.id}`);
  }
});

test("every seat can be reached from every zone and from every other seat", () => {
  for (const id of Object.keys(SEATS) as SeatId[]) {
    for (const zone of ZONE_IDS) {
      const a = ZONE_ANCHORS[zone];
      const steps = planFor({ furniture: null, x: a.x, z: a.z }, { kind: "sit", on: id });
      const last = steps.at(-1);
      assert.equal(last?.furniture, id);
      assert.equal(last?.pose, "sit");
      let from = a;
      for (const s of steps.filter((t) => t.walking)) {
        assert.ok(pathIsClear(from, [s]), `${zone} -> ${id}: step crosses furniture`);
        from = s;
      }
    }
  }
  // 從一個座位直接去另一個座位：先起身走到入口，再繞路，再坐下
  const steps = planFor({ furniture: "sofa", x: SEATS.sofa.spot.x, z: SEATS.sofa.spot.z }, { kind: "sit", on: "swing" });
  assert.equal(steps[0].furniture, null);
  assert.deepEqual([steps[0].x, steps[0].z], [SEATS.sofa.access.x, SEATS.sofa.access.z]);
  assert.equal(steps.at(-1)?.furniture, "swing");
});

test("sitting on a seat you are already on does nothing; a different seat does", () => {
  assert.deepEqual(planFor({ furniture: "bench" }, { kind: "sit", on: "bench" }), []);
  assert.ok(planFor({ furniture: "bench" }, { kind: "sit", on: "swing" }).length > 0);
  assert.equal(planFor({ furniture: null }, { kind: "sit" }).at(-1)?.furniture, "sofa"); // 沒指定＝沙發
});

test("controller: walking from the living room to the yard stays off the furniture the whole way", () => {
  const c = new RoomController();
  c.act({ kind: "walk", x: -3.0, z: 6.0 });
  let worst = Infinity;
  for (let i = 0; i < 40 * 60 && c.getState().busy; i++) {
    c.update(1 / 60);
    const st = c.getState();
    for (const o of OBSTACLES) {
      const r = inflate(o.rect, BODY_RADIUS - 0.02);
      assert.ok(!insideStrict(st.x, st.z, r), `walked into ${o.id} at (${st.x.toFixed(2)}, ${st.z.toFixed(2)})`);
    }
    worst = Math.min(worst, st.z);
  }
  const st = c.getState();
  assert.ok(!st.busy);
  assert.ok(Math.abs(st.x - -3.0) < 0.05 && Math.abs(st.z - 6.0) < 0.05, `ended at ${st.x}, ${st.z}`);
});

test("controller: sit on the garden bench, then go to the kitchen stool", () => {
  const c = new RoomController();
  c.act({ kind: "sit", on: "bench" });
  settle(c, 40);
  assert.equal(c.getState().furniture, "bench");
  assert.equal(c.getState().pose, "sit");
  c.act({ kind: "sit", on: "stool1" });
  settle(c, 60);
  assert.equal(c.getState().furniture, "stool1");
  assert.ok(Math.abs(c.getState().x - SEATS.stool1.spot.x) < 0.01);
});
