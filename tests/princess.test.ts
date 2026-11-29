import { test } from "node:test";
import assert from "node:assert/strict";
import { Box3, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, Vector3, type Object3D } from "three";
import { createPrincess, PRESETS } from "../src/room/princess.ts";
import { RoomController } from "../src/room/controller.ts";

function find(root: Object3D, name: string): Mesh[] {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh && o.name === name) out.push(o);
  });
  return out;
}

const colorOf = (m: Mesh): number =>
  (m.material as MeshStandardMaterial | MeshPhysicalMaterial).color.getHex();

test("three princesses exist and are all different from one another", () => {
  assert.equal(PRESETS.length, 3);
  const styles = new Set(PRESETS.map((p) => p.hairStyle));
  const hairs = new Set(PRESETS.map((p) => p.hair));
  const skins = new Set(PRESETS.map((p) => p.skin));
  const dresses = new Set(PRESETS.map((p) => p.dress));
  const faces = new Set(PRESETS.map((p) => `${p.faceW}x${p.faceH}`));
  for (const s of [styles, hairs, skins, dresses, faces]) assert.equal(s.size, 3);
});

test("the torso is covered by clothing, never skin (chest is always covered)", () => {
  for (const preset of PRESETS) {
    const princess = createPrincess(preset);
    const torso = find(princess.root, "torso");
    assert.equal(torso.length, 1);
    assert.equal(colorOf(torso[0]), preset.dress);
    assert.notEqual(colorOf(torso[0]), preset.skin);
    // 肩膀上的袖子與衣服同色，露出的只有手臂、手、脖子、臉與腿
    for (const sleeve of find(princess.root, "sleeve")) assert.equal(colorOf(sleeve), preset.dress);
    princess.dispose();
  }
});

test("each hair style produces its own hair parts", () => {
  const parts = (id: string) => {
    const p = createPrincess(PRESETS.find((x) => x.id === id)!);
    const names = new Set<string>();
    p.root.traverse((o) => o.name.startsWith("hair") && names.add(o.name));
    p.dispose();
    return names;
  };
  assert.ok(parts("flower").has("hairLong"));
  assert.ok(parts("star").has("hairTail"));
  assert.ok(parts("moon").has("hairBun"));
});

test("standing figure is slender and about 2.1 units tall (big-headed collectible proportions)", () => {
  const princess = createPrincess(PRESETS[0]);
  const c = new RoomController();
  princess.apply(c.update(1 / 60), 1);
  princess.root.updateMatrixWorld(true);
  const size = new Box3().setFromObject(princess.root).getSize(new Vector3());
  assert.ok(size.y > 1.8 && size.y < 2.35, `height ${size.y}`);
  assert.ok(size.x < 0.9, `width ${size.x}`); // 不會又胖又寬
  princess.dispose();
});

test("lying figure stays on the bed: horizontal and above the mattress", () => {
  const princess = createPrincess(PRESETS[0]);
  const c = new RoomController();
  c.act({ kind: "lie" });
  let p = c.update(1 / 60);
  for (let i = 0; i < 30 * 60 && c.getState().busy; i++) p = c.update(1 / 60);
  for (let i = 0; i < 120; i++) p = c.update(1 / 60);
  princess.apply(p, 1);
  princess.root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(princess.root);
  const size = box.getSize(new Vector3());
  assert.ok(size.z > size.y * 2, `lying should be long in z: ${size.z} vs ${size.y}`);
  assert.ok(box.min.y > 0.45, `body sinks into the bed: ${box.min.y}`); // 床墊面 0.5
  assert.ok(box.min.z > -3.0 && box.max.z < -0.4, `outside the bed: ${box.min.z}..${box.max.z}`);
  princess.dispose();
});

test("sitting feet point forward (+z) and stay clear of the sofa back", () => {
  const princess = createPrincess(PRESETS[0]);
  const c = new RoomController();
  c.act({ kind: "sit" });
  let p = c.update(1 / 60);
  for (let i = 0; i < 30 * 60 && c.getState().busy; i++) p = c.update(1 / 60);
  for (let i = 0; i < 120; i++) p = c.update(1 / 60);
  princess.apply(p, 1);
  princess.root.updateMatrixWorld(true);
  const shoes = find(princess.root, "shoe").map((s) => s.getWorldPosition(new Vector3()));
  const head = find(princess.root, "face")[0].getWorldPosition(new Vector3());
  for (const s of shoes) assert.ok(s.z > head.z + 0.3, `feet z ${s.z} vs head z ${head.z}`);
  princess.dispose();
});
