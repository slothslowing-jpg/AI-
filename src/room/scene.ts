import {
  Box3,
  CanvasTexture,
  DirectionalLight,
  Group,
  MeshStandardMaterial,
  Object3D,
  OrthographicCamera,
  Raycaster,
  Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { FURNITURE_SLOTS, type FurnitureSlot } from "../shop/catalog.ts";
import type { SceneLooks } from "../shop/wardrobe.ts";
import { RoomController } from "./controller.ts";
import { buildFurniture, buildPet } from "./decor.ts";
import { disposeTree } from "./kit.ts";
import { setupLighting, setupRenderer } from "./lighting.ts";
import { createGarden } from "./garden.ts";
import { createKitchen } from "./kitchen.ts";
import { PetWanderer, type PetPose } from "./pet.ts";
import { ACT_EMOTES, ACT_SECONDS, actPose, NEUTRAL, STAGE_SCALE, type PetAct, type PetStage } from "./petact.ts";
import { HOUSE, LIVING, OBSTACLES, TREE, ZONE_ANCHORS, zoneAt, type Action, type Furniture, type Pose, type SeatId, type ZoneId } from "./plan.ts";
import { createPrincess, CUSTOM_INDEX, PRESETS, type FocusPart, type Princess, type PrincessPreset } from "./princess.ts";
import { applyFloor, applyWallpaper, createRoom, disposeObject } from "./room.ts";
import { floorTexture } from "./surface.ts";
import { contactShadow, contactUnder, disposeContactTextures } from "./contact.ts";

export interface RoomApi {
  act(action: Action): void;
  setPrincess(index: number): void; // 0～2 是三位原創公主，3（CUSTOM_INDEX）是「我的公主」
  princessIndex(): number;
  // 設定「我的公主」的造型；select 為 true（預設）時，馬上換成她。
  setCustomPrincess(preset: PrincessPreset, select?: boolean): void;
  // 換裝與佈置：公主的穿搭、壁紙、地板、家具、寵物。沒指定的部位會回到預設。
  setLooks(looks: SceneLooks): void;
  // 鏡頭：close 跟著公主拉近，room 看見整個房間；試穿時可以再對準某個身體部位（null 取消）。
  setZoom(mode: "close" | "room"): void;
  zoomMode(): "close" | "room";
  setFocus(part: FocusPart | "room" | "pet" | null): void; // "pet" = 鏡頭跟著寵物
  // 寵物：做一個小動作（吃、玩、洗澡、睡、開心…），頭上飄出小圖
  petAct(act: PetAct): void;
  // 寵物的成長階段（決定大小）與心情（難過時垂頭、冒淚滴）
  setPetCondition(c: { stage: PetStage; sad: boolean }): void;
  // 點到寵物時要做的事（null = 不處理，點擊照常當作點地板）
  onPetTap(handler: (() => void) | null): void;
  petInfo(): { x: number; z: number; scale: number; act: PetAct | null; emotes: number } | null;
  // 「去某個區域」：鏡頭先拉到該區，公主在區裡面時維持；她走出去、或切換近／全，就回到跟著公主。
  showZone(id: ZoneId | null): void;
  // 目前場景裡有什麼（測試與除錯用）
  inspect(): { furniture: string[]; pet: string | null; wallpaper: boolean; floor: string | null };
  getState(): { pose: Pose; furniture: Furniture; x: number; y: number; z: number; busy: boolean };
  // 世界座標的點目前落在畫面的哪裡（0～1 的比例，左上為 0,0）；測試點擊用
  screenOf(x: number, y: number, z: number): [number, number];
  dispose(): void;
}

// 陰影相機只框住屋子與樹（不浪費貼圖解析度）：把屋子的角點與樹頂投到燈的座標系，取包圍範圍。
function fitShadowCamera(key: DirectionalLight): void {
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  cam.position.copy(key.position);
  cam.lookAt(key.target.position);
  cam.updateMatrixWorld();
  const inv = cam.matrixWorld.clone().invert();
  const pts: Vector3[] = [];
  for (const x of [HOUSE.minX, HOUSE.maxX]) {
    for (const z of [HOUSE.minZ, HOUSE.maxZ]) for (const y of [0, HOUSE.wallHeight]) pts.push(new Vector3(x, y, z));
  }
  for (const dx of [-1.6, 1.6]) for (const dz of [-1.6, 1.6]) pts.push(new Vector3(TREE.x + dx, 4.4, TREE.z + dz));
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    const v = p.applyMatrix4(inv);
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    minZ = Math.min(minZ, v.z); maxZ = Math.max(maxZ, v.z);
  }
  const m = 0.6;
  const sc = key.shadow.camera;
  sc.left = minX - m; sc.right = maxX + m; sc.bottom = minY - m; sc.top = maxY + m;
  sc.near = Math.max(0.1, -maxZ - m); sc.far = -minZ + m;
  sc.updateProjectionMatrix();
}

// 在 container 裡建立 3D 房間。裝置不支援 WebGL 時回傳 null，由呼叫端保留原本的占位畫面。
export function mountRoom(container: HTMLElement, startIndex = 0, initialLooks: SceneLooks = { furniture: {} }, customPreset: PrincessPreset | null = null): RoomApi | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;

  renderer.setClearColor(0x000000, 0);
  setupRenderer(renderer, true);
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.touchAction = "manipulation";
  container.append(canvas);

  const scene = new Scene();
  const rig = setupLighting(scene, renderer, { shadows: true, shadowExtent: 11.5 });
  // 屋子比原本的房間大很多（客廳、廚房、庭院）：主光改照屋子的中心，陰影範圍才罩得住。
  // 主光從左前上方打來，影子落在物件的右後方——從右前方的鏡頭看得到影子，東西才有立體感
  // （光跟鏡頭同一邊的話，影子全藏在物件後面，畫面會平平的）。補光從右前方補亮背光面。
  const HC = { x: (HOUSE.minX + HOUSE.maxX) / 2, z: (HOUSE.minZ + HOUSE.maxZ) / 2 };
  rig.key.position.set(HC.x - 3.2, 9, HC.z + 7.5);
  rig.key.target.position.set(HC.x, 0, HC.z);
  scene.add(rig.key.target);
  rig.fill.position.set(8, 4, 4);
  rig.hemi.intensity = 0.55;
  rig.key.intensity = 2.5;
  rig.fill.intensity = 1.0; // 背光面（左牆）補成粉色，不要變灰
  scene.environmentIntensity = 0.42;
  fitShadowCamera(rig.key);

  const room = createRoom();
  scene.add(room.group);
  const kitchen = createKitchen();
  scene.add(kitchen.group);
  const garden = createGarden();
  scene.add(garden.group);
  // 廚房的磁磚與庭院的石板、草地：在瀏覽器裡畫貼圖貼上去（不會被商店的地板換掉）
  const dress = (mat: MeshStandardMaterial, look: Parameters<typeof floorTexture>[0], w: number, d: number): void => {
    mat.map = floorTexture(look, w, d);
    mat.color.setHex(0xffffff);
    mat.needsUpdate = true;
  };
  dress(kitchen.floorTop, { pattern: "checker", base: "#ffffff", accent: "#c2efdc" }, 5, 5.4);
  dress(garden.patioTop, { pattern: "tiles", base: "#f4e8da", accent: "#d9c8b4" }, HOUSE.maxX - HOUSE.minX, 0.8);
  dress(garden.lawnTop, { pattern: "grass", base: "#9fe08c", accent: "#82cf74" }, HOUSE.maxX - HOUSE.minX, 3.6);

  // 貼地的柔和陰影（環境遮蔽的簡單做法）：家具腳下、牆腳、樹根
  const contactGroup = new Group();
  scene.add(contactGroup);
  const SOFT: Record<string, { strength: number; blur?: number; round?: boolean }> = {
    bed: { strength: 0.48 },
    sofa: { strength: 0.45 },
    island: { strength: 0.48 },
    stool1: { strength: 0.40, blur: 0.1, round: true },
    stool2: { strength: 0.40, blur: 0.1, round: true },
    bench: { strength: 0.48, blur: 0.16 },
    swing: { strength: 0.19, blur: 0.14 },
    "flowerbed-left": { strength: 0.42, blur: 0.14 },
    "flowerbed-mid": { strength: 0.42, blur: 0.14 },
    "flowerbed-right": { strength: 0.42, blur: 0.14 },
  };
  for (const o of OBSTACLES) {
    const look = SOFT[o.id];
    if (!look) continue;
    const r = o.rect;
    contactGroup.add(contactShadow((r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2, r.maxX - r.minX, r.maxZ - r.minZ, look));
  }
  // 樹根
  contactGroup.add(contactShadow(TREE.x, TREE.z, 1.0, 1.0, { strength: 0.54, blur: 0.28, round: true }));
  // 廚房靠牆那一排（冰箱、水槽、爐台、備料檯）的腳印
  contactGroup.add(contactShadow(7.55, -2.65, 4.75, 0.7, { strength: 0.42, blur: 0.2 }));
  // 牆腳：後牆（客廳＋廚房）與左牆
  contactGroup.add(contactShadow((HOUSE.minX + HOUSE.maxX) / 2, HOUSE.minZ - 0.02, HOUSE.maxX - HOUSE.minX, 0.12, { strength: 0.32, blur: 0.42 }));
  contactGroup.add(contactShadow(HOUSE.minX - 0.02, (HOUSE.minZ + LIVING.maxZ) / 2, 0.12, LIVING.maxZ - HOUSE.minZ, { strength: 0.32, blur: 0.42 }));

  const controller = new RoomController();
  let custom: PrincessPreset | null = customPreset;
  const maxIndex = (): number => (custom ? CUSTOM_INDEX : PRESETS.length - 1);
  const presetAt = (i: number): PrincessPreset => (i === CUSTOM_INDEX && custom ? custom : PRESETS[Math.min(i, PRESETS.length - 1)]);
  let index = Math.min(Math.max(startIndex, 0), maxIndex());
  let looks: SceneLooks = initialLooks;
  let princess: Princess = createPrincess(presetAt(index), looks);
  scene.add(princess.root);

  // ---- 家具、寵物、壁紙與地板 ----
  const furnitureGroup = new Group();
  scene.add(furnitureGroup);
  const placed = new Map<FurnitureSlot, { sig: string; obj: Group }>();
  let pet: { sig: string; obj: Group; walker: PetWanderer; last: PetPose | null } | null = null;
  let petStage: PetStage = "adult";
  let petSad = false;
  let petScale = STAGE_SCALE.adult;
  let petAnim: { act: PetAct; t: number } | null = null;
  let petTap: (() => void) | null = null;
  let sadTimer = 2;
  // 頭上飄出來的小圖（表情符號畫在小畫布上，貼在一張永遠朝向鏡頭的小板子上）
  interface Emote { sprite: Sprite; t: number; life: number; y0: number }
  const emotes: Emote[] = [];
  const pendingEmotes: { ch: string; wait: number }[] = [];
  const emoteTex = new Map<string, CanvasTexture>();
  function emoteTexture(ch: string): CanvasTexture {
    let tex = emoteTex.get(ch);
    if (!tex) {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const g = c.getContext("2d");
      if (g) {
        g.font = "92px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(ch, 64, 70);
      }
      tex = new CanvasTexture(c);
      tex.colorSpace = SRGBColorSpace;
      emoteTex.set(ch, tex);
    }
    return tex;
  }
  function spawnEmote(ch: string): void {
    if (!pet?.last) return;
    const mat = new SpriteMaterial({ map: emoteTexture(ch), transparent: true, depthTest: false, depthWrite: false });
    const sprite = new Sprite(mat);
    sprite.renderOrder = 20;
    const y0 = 0.62 * petScale + 0.18;
    sprite.position.set(pet.last.x + (Math.random() - 0.5) * 0.22, y0, pet.last.z + (Math.random() - 0.5) * 0.1);
    sprite.scale.setScalar(0.01);
    scene.add(sprite);
    emotes.push({ sprite, t: 0, life: 1.5, y0 });
  }
  function updateEmotes(dt: number): void {
    for (let i = pendingEmotes.length - 1; i >= 0; i--) {
      pendingEmotes[i].wait -= dt;
      if (pendingEmotes[i].wait <= 0) {
        spawnEmote(pendingEmotes[i].ch);
        pendingEmotes.splice(i, 1);
      }
    }
    for (let i = emotes.length - 1; i >= 0; i--) {
      const e = emotes[i];
      e.t += dt;
      const u = e.t / e.life;
      if (u >= 1) {
        scene.remove(e.sprite);
        e.sprite.material.dispose();
        emotes.splice(i, 1);
        continue;
      }
      e.sprite.position.y = e.y0 + 0.5 * u;
      e.sprite.material.opacity = u < 0.15 ? u / 0.15 : u > 0.7 ? (1 - u) / 0.3 : 1;
      e.sprite.scale.setScalar(0.36 * (0.55 + 0.45 * Math.min(1, u * 4)));
    }
  }
  let wallSig = "";
  let floorSig = "";

  function syncRoom(): void {
    const w = JSON.stringify(looks.wallpaper ?? null);
    if (w !== wallSig) {
      wallSig = w;
      applyWallpaper(room, looks.wallpaper);
    }
    const f = JSON.stringify(looks.floor ?? null);
    if (f !== floorSig) {
      floorSig = f;
      applyFloor(room, looks.floor);
    }
    for (const slot of Object.keys(FURNITURE_SLOTS) as FurnitureSlot[]) {
      const look = looks.furniture[slot];
      const sig = JSON.stringify(look ?? null);
      const cur = placed.get(slot);
      if (cur && cur.sig === sig) continue;
      if (cur) {
        furnitureGroup.remove(cur.obj);
        disposeTree(cur.obj);
        placed.delete(slot);
      }
      if (look) {
        const obj = buildFurniture(look);
        // 腳印還在原點、沒轉向的時候量，貼地陰影才會跟著家具一起搬
        const fb = new Box3().setFromObject(obj);
        contactUnder(obj, { minX: fb.min.x, maxX: fb.max.x, minZ: fb.min.z, maxZ: fb.max.z }, { strength: 0.45, blur: 0.18 });
        const pos = FURNITURE_SLOTS[slot];
        obj.position.set(pos.x, 0, pos.z);
        obj.rotation.y = pos.yaw;
        furnitureGroup.add(obj);
        placed.set(slot, { sig, obj });
      }
    }
    const psig = JSON.stringify(looks.pet ?? null);
    if (!pet || pet.sig !== psig) {
      if (pet) {
        scene.remove(pet.obj);
        disposeTree(pet.obj);
        pet = null;
      }
      if (looks.pet) {
        const obj = buildPet(looks.pet);
        scene.add(obj);
        pet = { sig: psig, obj, walker: new PetWanderer(), last: null };
        petScale = STAGE_SCALE[petStage]; // 換一隻寵物，直接是該有的大小
        petAnim = null;
      }
    }
  }
  syncRoom();

  // 從右前方斜上方看進房間（正交相機），看到後牆與左牆形成的轉角
  const camera = new OrthographicCamera(-1, 1, 1, -1, -50, 100);
  camera.position.set(8, 6.6, 9.2);
  camera.lookAt(0, 0.6, 0);
  camera.updateMatrixWorld();

  // 要完整入鏡的點：整個屋子（客廳、廚房、庭院）的地板四角、牆的頂端、櫻花樹的樹頂
  const H = HOUSE.wallHeight;
  const fitPoints = [
    new Vector3(HOUSE.minX, 0, HOUSE.minZ),
    new Vector3(HOUSE.maxX, 0, HOUSE.minZ),
    new Vector3(HOUSE.minX, 0, HOUSE.maxZ),
    new Vector3(HOUSE.maxX, 0, HOUSE.maxZ),
    new Vector3(HOUSE.minX, H, HOUSE.minZ),
    new Vector3(HOUSE.maxX, H, HOUSE.minZ),
    new Vector3(HOUSE.minX, H, LIVING.maxZ),
    new Vector3(TREE.x, 4.0, TREE.z),
  ];

  // 鏡頭構圖（相機座標系）：中心 cx, cy 與半高 halfH；半寬由畫面比例決定。
  interface Frame {
    cx: number;
    cy: number;
    halfH: number;
  }
  const roomBox = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  const roomFrame: Frame = { cx: 0, cy: 0, halfH: 1 };
  const cur: Frame = { cx: 0, cy: 0, halfH: 1 };
  let aspect = 1;
  let zoom: "close" | "room" = "close";
  let focus: FocusPart | "room" | "pet" | null = null;
  let zoneView: { id: ZoneId; entered: boolean } | null = null;
  let snap = true;

  // 各種構圖的半高（世界單位）。公主約 2.1 高。
  const CLOSE_HALF = 1.55;
  const PET_VIEW_HALF = 0.8; // 看寵物：畫面約 2 個單位高，寵物夠大又看得到身邊
  const FOCUS_HALF: Record<FocusPart, number> = { all: 1.5, head: 0.62, upper: 0.85, lower: 0.95, feet: 0.55 };

  function resize(): void {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);

    roomBox.minX = Infinity;
    roomBox.maxX = -Infinity;
    roomBox.minY = Infinity;
    roomBox.maxY = -Infinity;
    for (const p of fitPoints) {
      const v = p.clone().applyMatrix4(camera.matrixWorldInverse);
      roomBox.minX = Math.min(roomBox.minX, v.x);
      roomBox.maxX = Math.max(roomBox.maxX, v.x);
      roomBox.minY = Math.min(roomBox.minY, v.y);
      roomBox.maxY = Math.max(roomBox.maxY, v.y);
    }
    aspect = w / h;
    // 四周留一點邊，屋子與樹不會貼著畫面邊緣
    let halfW = ((roomBox.maxX - roomBox.minX) / 2) * 1.05 + 0.15;
    let halfH = ((roomBox.maxY - roomBox.minY) / 2) * 1.05 + 0.15;
    if (halfW / halfH > aspect) halfH = halfW / aspect;
    else halfW = halfH * aspect;
    roomFrame.cx = (roomBox.minX + roomBox.maxX) / 2;
    roomFrame.cy = (roomBox.minY + roomBox.maxY) / 2;
    roomFrame.halfH = halfH;
    snap = true;
    updateCamera(0);
  }

  const viewPoint = new Vector3();
  const ZONE_VIEW_HALF_W = 3.4; // 區域視角：畫面約容納這麼寬（相機座標單位）
  // 區域視角對準的地面點（不一定是公主站的位置：廚房要把整排流理台一起框進來）
  const ZONE_VIEW_AT: Record<ZoneId, { x: number; z: number }> = {
    bedroom: ZONE_ANCHORS.bedroom,
    living: ZONE_ANCHORS.living,
    kitchen: { x: 7.6, z: -0.2 },
    yard: ZONE_ANCHORS.yard,
  };
  function targetFrame(): Frame {
    if ((zoom === "room" && !focus) || focus === "room") return roomFrame;
    if (focus === "pet") {
      if (!pet?.last) return roomFrame;
      viewPoint.set(pet.last.x, 0.3, pet.last.z).applyMatrix4(camera.matrixWorldInverse);
      const half = PET_VIEW_HALF;
      const fit = (c: number, h: number, lo: number, hi: number): number =>
        h * 2 >= hi - lo ? (lo + hi) / 2 : Math.min(Math.max(c, lo + h), hi - h);
      return {
        cx: fit(viewPoint.x, half * aspect, roomBox.minX - 0.4, roomBox.maxX + 0.4),
        cy: fit(viewPoint.y, half, roomBox.minY - 0.4, roomBox.maxY + 0.4),
        halfH: half,
      };
    }
    if (zoneView && !focus) {
      const a = ZONE_VIEW_AT[zoneView.id];
      viewPoint.set(a.x, 0.9, a.z).applyMatrix4(camera.matrixWorldInverse);
      const halfH = Math.max(2.2, ZONE_VIEW_HALF_W / aspect);
      const clampZ = (c: number, half: number, lo: number, hi: number): number =>
        half * 2 >= hi - lo ? (lo + hi) / 2 : Math.min(Math.max(c, lo + half), hi - half);
      return {
        cx: clampZ(viewPoint.x, halfH * aspect, roomBox.minX, roomBox.maxX),
        cy: clampZ(viewPoint.y, halfH, roomBox.minY, roomBox.maxY),
        halfH,
      };
    }
    const part: FocusPart = focus ?? "all";
    const halfH = focus ? FOCUS_HALF[part] : CLOSE_HALF;
    viewPoint.copy(princess.anchor(part)).applyMatrix4(camera.matrixWorldInverse);
    // 不要拉到房間外面：框住的範圍超出房間時就貼著房間邊緣（房間比框還小就置中）
    const clamp = (c: number, half: number, lo: number, hi: number): number =>
      half * 2 >= hi - lo ? (lo + hi) / 2 : Math.min(Math.max(c, lo + half), hi - half);
    const m = 0.4;
    return {
      cx: clamp(viewPoint.x, halfH * aspect, roomBox.minX - m, roomBox.maxX + m),
      cy: clamp(viewPoint.y, halfH, roomBox.minY - m, roomBox.maxY + m),
      halfH,
    };
  }

  function updateCamera(dt: number): void {
    const t = targetFrame();
    const k = snap ? 1 : 1 - Math.exp(-dt * 5);
    snap = false;
    cur.cx += (t.cx - cur.cx) * k;
    cur.cy += (t.cy - cur.cy) * k;
    cur.halfH += (t.halfH - cur.halfH) * k;
    camera.left = cur.cx - cur.halfH * aspect;
    camera.right = cur.cx + cur.halfH * aspect;
    camera.top = cur.cy + cur.halfH;
    camera.bottom = cur.cy - cur.halfH;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // ---- 點擊：點地板走過去、點床躺下、點沙發／長椅／鞦韆／凳子坐下 ----
  const tappable: Object3D[] = [
    room.floor, kitchen.floor, garden.patio, garden.lawn, room.bed, room.sofa,
    ...(Object.values(kitchen.seats) as Object3D[]),
    ...(Object.values(garden.seats) as Object3D[]),
  ];
  const ray = new Raycaster();
  const ndc = new Vector2();
  function onPointerDown(ev: PointerEvent): void {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(tappable, true);
    if (petTap && pet && ray.intersectObject(pet.obj, true).length > 0) {
      petTap();
      return;
    }
    if (hits.length === 0) return;
    if (zoneView && !zoneView.entered) zoneView = null; // 半路改去別處，鏡頭回到跟著公主
    let o: Object3D | null = hits[0].object;
    while (o && !o.userData.kind) o = o.parent;
    const kind = o?.userData.kind as string | undefined;
    if (kind === "bed") controller.act({ kind: "lie" });
    else if (kind === "sofa" || kind === "bench" || kind === "swing" || kind === "stool1" || kind === "stool2") {
      controller.act({ kind: "sit", on: kind as SeatId });
    } else if (kind === "floor") controller.act({ kind: "walk", x: hits[0].point.x, z: hits[0].point.z });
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
    kitchen.update(clock);
    garden.update(clock);
    if (zoneView) {
      const st = controller.getState();
      const a = ZONE_ANCHORS[zoneView.id];
      const d = Math.hypot(st.x - a.x, st.z - a.z);
      if (d < 0.7) zoneView.entered = true;
      else if (zoneView.entered && d > 3.2) zoneView = null; // 走遠了，鏡頭回到跟著公主
    }
    updateCamera(dt);
    if (pet) {
      // 做動作的時候，寵物停在原地；動作結束才繼續逛
      const p = petAnim && pet.last ? pet.last : pet.walker.update(dt);
      pet.last = p;
      let ap = NEUTRAL;
      if (petAnim) {
        petAnim.t += dt;
        ap = actPose(petAnim.act, petAnim.t);
        if (petAnim.t >= ACT_SECONDS[petAnim.act]) petAnim = null;
      } else if (petSad) {
        sadTimer -= dt;
        if (sadTimer <= 0) {
          spawnEmote("💧");
          sadTimer = 4.5;
        }
      }
      petScale += (STAGE_SCALE[petStage] - petScale) * (1 - Math.exp(-dt * 4));
      const droop = petSad && !petAnim ? 0.16 : 0;
      pet.obj.position.set(p.x, (petAnim ? 0 : p.hop) + ap.dy, p.z);
      pet.obj.rotation.set(ap.pitch + droop, p.yaw + ap.spin, ap.roll, "YXZ");
      pet.obj.scale.set(petScale * ap.sx, petScale * ap.sy * (petSad && !petAnim ? 0.95 : 1), petScale * ap.sz);
    }
    updateEmotes(dt);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return {
    act: (a) => controller.act(a),
    setPrincess(i: number): void {
      const next = Math.min(Math.max(i, 0), maxIndex());
      if (next === index) return;
      scene.remove(princess.root);
      princess.dispose();
      index = next;
      princess = createPrincess(presetAt(index), looks);
      scene.add(princess.root);
    },
    setCustomPrincess(preset: PrincessPreset, select = true): void {
      custom = preset;
      if (!select && index !== CUSTOM_INDEX) return;
      scene.remove(princess.root);
      princess.dispose();
      index = CUSTOM_INDEX;
      princess = createPrincess(preset, looks);
      scene.add(princess.root);
    },
    princessIndex: () => index,
    setZoom(mode): void {
      zoom = mode;
      zoneView = null;
    },
    showZone(id): void {
      zoneView = id ? { id, entered: false } : null;
    },
    zoomMode: () => zoom,
    setFocus(part): void {
      focus = part;
      if (part) zoneView = null;
    },
    petAct(act): void {
      if (!pet) return;
      petAnim = { act, t: 0 };
      pendingEmotes.length = 0;
      ACT_EMOTES[act].forEach((ch, i) => pendingEmotes.push({ ch, wait: 0.1 + i * 0.55 }));
    },
    setPetCondition(c): void {
      petStage = c.stage;
      petSad = c.sad;
      if (!c.sad) sadTimer = 2;
    },
    onPetTap(handler): void {
      petTap = handler;
    },
    petInfo: () =>
      pet ? { x: pet.last?.x ?? 0, z: pet.last?.z ?? 0, scale: petScale, act: petAnim?.act ?? null, emotes: emotes.length + pendingEmotes.length } : null,
    setLooks(next: SceneLooks): void {
      looks = next;
      princess.setLooks(looks);
      syncRoom();
    },
    inspect: () => ({
      furniture: [...placed.keys()].sort(),
      pet: looks.pet ? looks.pet.kind : null,
      wallpaper: Boolean(looks.wallpaper),
      floor: looks.floor ? looks.floor.pattern : null,
    }),
    getState: () => controller.getState(),
    screenOf(x, y, z): [number, number] {
      const p = new Vector3(x, y, z).project(camera);
      return [(p.x + 1) / 2, (1 - p.y) / 2];
    },
    dispose(): void {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      princess.dispose();
      disposeTree(furnitureGroup);
      disposeTree(kitchen.group);
      disposeTree(garden.group);
      disposeTree(contactGroup);
      disposeContactTextures();
      if (pet) disposeTree(pet.obj);
      for (const e of emotes) {
        scene.remove(e.sprite);
        e.sprite.material.dispose();
      }
      for (const tex of emoteTex.values()) tex.dispose();
      disposeObject(room.group);
      renderer.dispose();
      canvas.remove();
    },
  };
}
