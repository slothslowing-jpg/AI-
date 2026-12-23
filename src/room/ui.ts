import { ZONE_ANCHORS, ZONE_IDS, zoneAt, type ZoneId } from "./plan.ts";
import { CUSTOM_INDEX, PRESETS, type PrincessPreset } from "./princess.ts";
import type { RoomApi } from "./scene.ts";

const KEY = "zhuyin.princess";

export function savedPrincessIndex(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return Number.isInteger(v) && v >= 0 && v <= CUSTOM_INDEX ? v : 0; // 3 = 我的公主
  } catch {
    return 0;
  }
}

function savePrincessIndex(i: number): void {
  try {
    localStorage.setItem(KEY, String(i));
  } catch {
    // 無法儲存就算了
  }
}

export function savePrincessChoice(i: number): void {
  savePrincessIndex(i);
}

export interface RoomControls {
  // 「我的公主」的造型改了：更新按鈕上的顏色
  refreshCustom(preset: PrincessPreset): void;
  // 公主是別的地方換掉的（例如進入「打扮」分頁自動換成我的公主）：按鈕的選取狀態跟著更新
  syncPick(): void;
}

const css = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

// 房間下緣的按鈕：站／坐／躺，以及公主的選擇（三位原創公主＋我的公主）。
export function buildRoomControls(parent: HTMLElement, api: RoomApi, custom: PrincessPreset, onPrincessChange?: () => void): RoomControls {
  const bar = document.createElement("div");
  bar.className = "stage-controls";

  const actions = document.createElement("div");
  actions.className = "ctl-group";
  const defs: { label: string; title: string; run: () => void }[] = [
    { label: "站", title: "站起來", run: () => api.act({ kind: "stand" }) },
    { label: "坐", title: "坐沙發", run: () => api.act({ kind: "sit" }) },
    { label: "躺", title: "躺床上", run: () => api.act({ kind: "lie" }) },
  ];
  for (const d of defs) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "act";
    b.textContent = d.label;
    b.title = d.title;
    b.setAttribute("aria-label", d.title);
    b.addEventListener("click", d.run);
    actions.append(b);
  }

  const zoomBtn = document.createElement("button");
  zoomBtn.type = "button";
  zoomBtn.className = "act zoom";
  const syncZoom = (): void => {
    const close = api.zoomMode() === "close";
    zoomBtn.textContent = close ? "全" : "近";
    zoomBtn.title = close ? "看整個房間" : "靠近看公主";
    zoomBtn.setAttribute("aria-label", zoomBtn.title);
  };
  zoomBtn.addEventListener("click", () => {
    api.setZoom(api.zoomMode() === "close" ? "room" : "close");
    syncZoom();
  });
  syncZoom();
  actions.append(zoomBtn);

  const picks = document.createElement("div");
  picks.className = "ctl-group";
  const buttons: HTMLButtonElement[] = [];
  const paint = (b: HTMLButtonElement, p: PrincessPreset): void => {
    b.style.setProperty("--swatch", css(p.dress));
    b.style.setProperty("--hair", css(p.hair));
  };
  const syncPick = (): void => buttons.forEach((x, j) => x.setAttribute("aria-pressed", String(j === api.princessIndex())));
  [...PRESETS, custom].forEach((p, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = i === CUSTOM_INDEX ? "pick mine" : "pick";
    paint(b, p);
    if (i === CUSTOM_INDEX) b.textContent = "我";
    b.title = p.name;
    b.setAttribute("aria-label", `選擇${p.name}`);
    b.setAttribute("aria-pressed", String(i === api.princessIndex()));
    b.addEventListener("click", () => {
      api.setPrincess(i);
      savePrincessIndex(i);
      syncPick();
      onPrincessChange?.();
    });
    buttons.push(b);
    picks.append(b);
  });

  bar.append(actions, picks);
  parent.append(bar);

  // 左上角的四個區域按鈕：臥室、客廳、廚房、庭院。按一下，公主就走過去；公主在哪一區，那一顆就亮起來。
  const ZONES: Record<ZoneId, { icon: string; name: string }> = {
    bedroom: { icon: "🛏️", name: "臥室" },
    living: { icon: "🛋️", name: "客廳" },
    kitchen: { icon: "🍳", name: "廚房" },
    yard: { icon: "🌷", name: "庭院" },
  };
  const zoneBar = document.createElement("div");
  zoneBar.className = "zone-bar";
  const zoneButtons = new Map<ZoneId, HTMLButtonElement>();
  for (const id of ZONE_IDS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "zone";
    b.textContent = ZONES[id].icon;
    b.title = `去${ZONES[id].name}`;
    b.setAttribute("aria-label", `去${ZONES[id].name}`);
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => {
      api.showZone(id);
      api.act({ kind: "walk", x: ZONE_ANCHORS[id].x, z: ZONE_ANCHORS[id].z });
    });
    zoneButtons.set(id, b);
    zoneBar.append(b);
  }
  parent.append(zoneBar);
  const syncZone = (): void => {
    const st = api.getState();
    const here = zoneAt(st.x, st.z);
    for (const [id, b] of zoneButtons) b.setAttribute("aria-pressed", String(id === here));
  };
  syncZone();
  window.setInterval(syncZone, 250);
  return {
    refreshCustom: (preset) => paint(buttons[CUSTOM_INDEX], preset),
    syncPick,
  };
}
