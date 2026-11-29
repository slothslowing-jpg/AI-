import {
  DirectionalLight,
  HemisphereLight,
  Object3D,
  OrthographicCamera,
  PCFShadowMap,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomController } from "./controller.ts";
import type { Action, Furniture, Pose } from "./plan.ts";
import { createPrincess, PRESETS, type Princess } from "./princess.ts";
import { createRoom, disposeObject, ROOM_SIZE } from "./room.ts";

export interface RoomApi {
  act(action: Action): void;
  setPrincess(index: number): void;
  princessIndex(): number;
  getState(): { pose: Pose; furniture: Furniture; x: number; y: number; z: number; busy: boolean };
  dispose(): void;
}

// 在 container 裡建立 3D 房間。裝置不支援 WebGL 時回傳 null，由呼叫端保留原本的占位畫面。
export function mountRoom(container: HTMLElement, startIndex = 0): RoomApi | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;

  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.touchAction = "manipulation";
  container.append(canvas);

  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0xffe3ec, 2.3));
  const sun = new DirectionalLight(0xffffff, 1.5);
  sun.position.set(4, 9, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const room = createRoom();
  scene.add(room.group);

  const controller = new RoomController();
  let index = Math.min(Math.max(startIndex, 0), PRESETS.length - 1);
  let princess: Princess = createPrincess(PRESETS[index]);
  scene.add(princess.root);

  // 從右前方斜上方看進房間（正交相機），看到後牆與左牆形成的轉角
  const camera = new OrthographicCamera(-1, 1, 1, -1, -50, 100);
  camera.position.set(8, 6.6, 9.2);
  camera.lookAt(0, 0.6, 0);
  camera.updateMatrixWorld();

  // 要完整入鏡的點：地板四角、兩面牆的頂端
  const H = ROOM_SIZE.wallHeight;
  const fitPoints = [
    new Vector3(ROOM_SIZE.minX, 0, ROOM_SIZE.minZ),
    new Vector3(ROOM_SIZE.maxX, 0, ROOM_SIZE.minZ),
    new Vector3(ROOM_SIZE.minX, 0, ROOM_SIZE.maxZ),
    new Vector3(ROOM_SIZE.maxX, 0, ROOM_SIZE.maxZ),
    new Vector3(ROOM_SIZE.minX, H, ROOM_SIZE.minZ),
    new Vector3(ROOM_SIZE.maxX, H, ROOM_SIZE.minZ),
    new Vector3(ROOM_SIZE.minX, H, ROOM_SIZE.maxZ),
  ];

  function resize(): void {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of fitPoints) {
      const v = p.clone().applyMatrix4(camera.matrixWorldInverse);
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }
    const aspect = w / h;
    const pad = 1.0;
    let halfW = ((maxX - minX) / 2) * pad;
    let halfH = ((maxY - minY) / 2) * pad;
    if (halfW / halfH > aspect) halfH = halfW / aspect;
    else halfW = halfH * aspect;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    camera.left = cx - halfW;
    camera.right = cx + halfW;
    camera.top = cy + halfH;
    camera.bottom = cy - halfH;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // ---- 點擊：點地板走過去、點床躺下、點沙發坐下 ----
  const ray = new Raycaster();
  const ndc = new Vector2();
  function onPointerDown(ev: PointerEvent): void {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects([room.floor, room.bed, room.sofa], true);
    if (hits.length === 0) return;
    let o: Object3D | null = hits[0].object;
    while (o && !o.userData.kind) o = o.parent;
    const kind = o?.userData.kind;
    if (kind === "bed") controller.act({ kind: "lie" });
    else if (kind === "sofa") controller.act({ kind: "sit" });
    else if (kind === "floor") controller.act({ kind: "walk", x: hits[0].point.x, z: hits[0].point.z });
  }
  canvas.addEventListener("pointerdown", onPointerDown);

  // ---- 動畫迴圈 ----
  let last = performance.now();
  let blinkAt = 2.5;
  let clock = 0;
  let raf = 0;
  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (document.hidden) return;
    clock += dt;
    const params = controller.update(dt);
    // 偶爾眨眼
    let blink = 1;
    if (clock > blinkAt) {
      const t = (clock - blinkAt) / 0.16;
      blink = t < 1 ? Math.abs(1 - 2 * t) : 1;
      if (t >= 1) blinkAt = clock + 2 + Math.random() * 3;
    }
    princess.apply(params, blink);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return {
    act: (a) => controller.act(a),
    setPrincess(i: number): void {
      const next = Math.min(Math.max(i, 0), PRESETS.length - 1);
      if (next === index) return;
      scene.remove(princess.root);
      princess.dispose();
      index = next;
      princess = createPrincess(PRESETS[index]);
      scene.add(princess.root);
    },
    princessIndex: () => index,
    getState: () => controller.getState(),
    dispose(): void {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      princess.dispose();
      disposeObject(room.group);
      renderer.dispose();
      canvas.remove();
    },
  };
}
