// 開發用：把公主（可指定穿搭）用和遊戲相同的燈光，在一張大圖上從多個角度拍下來，方便檢查造型細節。
// 網址參數：?p=0|1|2 公主、?view=full|head|upper|lower、?look=hair:3,top:5,... 商品編號（類別:序號，從 1 起）
import { OrthographicCamera, Scene, WebGLRenderer, Vector3 } from "three";
import shopData from "../content/shop.json";
import { buildCatalog, slotOf, type RawShop } from "../src/shop/catalog.ts";
import { emptyWardrobe, resolveLooks, wear } from "../src/shop/wardrobe.ts";
import { RoomController } from "../src/room/controller.ts";
import { setupLighting, setupRenderer } from "../src/room/lighting.ts";
import { createPrincess, PRESETS } from "../src/room/princess.ts";
import { DEFAULT_DESIGN, designToPreset, withOption, type DesignSlot } from "../src/design/design.ts";

const q = new URLSearchParams(location.search);
const catalog = buildCatalog(shopData as unknown as RawShop);
let w = emptyWardrobe();
for (const part of (q.get("look") ?? "").split(",").filter(Boolean)) {
  const [cat, n] = part.split(":");
  const item = catalog.categories.find((c) => c.id === cat)?.items[Number(n) - 1];
  if (item) {
    w = { owned: [...w.owned, item.id], worn: { ...w.worn } };
    w = wear(w, item);
  }
}
void slotOf;
const looks = resolveLooks(w, catalog);

const VIEWS: Record<string, { cx: number; cy: number; half: number }> = {
  full: { cx: 0, cy: 1.02, half: 1.2 },
  upper: { cx: 0, cy: 1.35, half: 0.7 },
  head: { cx: 0, cy: 1.86, half: 0.46 },
  lower: { cx: 0, cy: 0.45, half: 0.55 },
  feet: { cx: 0, cy: 0.12, half: 0.2 },
};
const view = VIEWS[q.get("view") ?? "full"];
const SIZE = Number(q.get("size") ?? 520);
const yaws = (q.get("yaws") ?? "0,0.7,-0.7,3.14").split(",").map(Number);

const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(SIZE, SIZE);
renderer.setClearColor(0xffeaf1, 1);
setupRenderer(renderer, true);
const scene = new Scene();
setupLighting(scene, renderer, { shadows: true, shadowExtent: 3 });
// ?design=face:melon,hair:braid,... 用「打扮」的選項組一位公主
let preset = PRESETS[Number(q.get("p") ?? 0)];
if (q.get("design") !== null) {
  let d = DEFAULT_DESIGN;
  for (const part of (q.get("design") ?? "").split(",").filter(Boolean)) {
    const [slot, id] = part.split(":");
    d = withOption(d, slot as DesignSlot, id);
  }
  preset = designToPreset(d);
}
const pr = createPrincess(preset, looks);
const c = new RoomController();
pr.apply(c.update(1 / 60), 1);
pr.root.position.set(0, 0, 0);
scene.add(pr.root);
const cam = new OrthographicCamera(-view.half, view.half, view.half, -view.half, -50, 100);
cam.position.set(view.cx, view.cy + 1.2, 10);
cam.lookAt(new Vector3(view.cx, view.cy, 0));
cam.updateProjectionMatrix();
cam.updateMatrixWorld();

const out = document.getElementById("out")!;
const sheet = q.get("sheet");
if (sheet) {
  // 一覽：把某一類商品全部穿一遍，每件拍一張
  const cat = catalog.categories.find((c) => c.id === sheet)!;
  for (const item of cat.items) {
    let ww = emptyWardrobe();
    ww = wear({ owned: [item.id], worn: {} }, item);
    pr.setLooks(resolveLooks(ww, catalog));
    pr.root.rotation.y = yaws[0];
    renderer.render(scene, cam);
    const img = new Image();
    img.src = renderer.domElement.toDataURL("image/png");
    img.width = SIZE;
    img.height = SIZE;
    img.title = item.name;
    out.append(img);
  }
} else {
  for (const yaw of yaws) {
    pr.root.rotation.y = yaw;
    renderer.render(scene, cam);
    const img = new Image();
    img.src = renderer.domElement.toDataURL("image/png");
    img.width = SIZE;
    img.height = SIZE;
    out.append(img);
  }
}
renderer.domElement.remove();
(window as unknown as { done: boolean }).done = true;
