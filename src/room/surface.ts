// 壁紙與地板的花紋：用 2D 畫布畫出一塊可以無縫重複的磁磚，再貼到牆與地板上。
// 只在瀏覽器執行（需要 document）。商店的小圖示也用同一組畫法。
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import type { FloorLook, WallpaperLook } from "../shop/catalog.ts";
import { seeded } from "./kit.ts";

const TILE = 256;
export const WALL_TILE_WORLD = 1.2; // 一塊壁紙磁磚在場景裡的邊長
export const FLOOR_TILE_WORLD = 2.0;

type Ctx = CanvasRenderingContext2D;

function heart(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.95);
  ctx.bezierCurveTo(cx + s * 1.5, cy + s * 0.1, cx + s * 0.85, cy - s * 0.95, cx, cy - s * 0.3);
  ctx.bezierCurveTo(cx - s * 0.85, cy - s * 0.95, cx - s * 1.5, cy + s * 0.1, cx, cy + s * 0.95);
  ctx.fill();
}

function star(ctx: Ctx, cx: number, cy: number, R: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? R : R * 0.45;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function circle(ctx: Ctx, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

// 在磁磚上以 (x,y) 為中心畫，超出邊界的部分也補畫到對面，讓花紋無縫連接。
function wrapped(ctx: Ctx, x: number, y: number, r: number, draw: (cx: number, cy: number) => void): void {
  for (const dx of [-TILE, 0, TILE]) {
    for (const dy of [-TILE, 0, TILE]) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx + r < 0 || cx - r > TILE || cy + r < 0 || cy - r > TILE) continue;
      draw(cx, cy);
    }
  }
}

export function drawWallpaper(ctx: Ctx, look: WallpaperLook): void {
  ctx.fillStyle = look.base;
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.fillStyle = look.accent;
  ctx.strokeStyle = look.accent;
  const spots: [number, number][] = [
    [64, 64],
    [192, 192],
  ];
  switch (look.pattern) {
    case "stripe":
      for (let i = 0; i < 4; i++) ctx.fillRect(i * 64 + 16, 0, 32, TILE);
      break;
    case "dots":
      for (const [x, y] of spots) wrapped(ctx, x, y, 22, (cx, cy) => circle(ctx, cx, cy, 20));
      for (const [x, y] of [[192, 64], [64, 192]]) wrapped(ctx, x, y, 12, (cx, cy) => circle(ctx, cx, cy, 8));
      break;
    case "hearts":
      for (const [x, y] of spots) wrapped(ctx, x, y, 44, (cx, cy) => heart(ctx, cx, cy, 28));
      for (const [x, y] of [[192, 64], [64, 192]]) wrapped(ctx, x, y, 20, (cx, cy) => heart(ctx, cx, cy, 12));
      break;
    case "stars":
      for (const [x, y] of spots) wrapped(ctx, x, y, 36, (cx, cy) => star(ctx, cx, cy, 32));
      for (const [x, y] of [[192, 64], [64, 192]]) wrapped(ctx, x, y, 14, (cx, cy) => star(ctx, cx, cy, 12));
      break;
    case "checks":
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) ctx.fillRect(i * 64, j * 64, 64, 64);
      break;
    case "flowers":
      for (const [x, y] of spots) {
        wrapped(ctx, x, y, 48, (cx, cy) => {
          ctx.fillStyle = look.accent;
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
            circle(ctx, cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, 15);
          }
          ctx.fillStyle = "#ffd36b";
          circle(ctx, cx, cy, 11);
        });
      }
      ctx.fillStyle = look.accent;
      for (const [x, y] of [[192, 64], [64, 192]]) wrapped(ctx, x, y, 10, (cx, cy) => circle(ctx, cx, cy, 7));
      break;
    case "clouds":
      for (const [x, y] of spots) {
        wrapped(ctx, x, y, 56, (cx, cy) => {
          circle(ctx, cx - 24, cy + 6, 20);
          circle(ctx, cx, cy - 6, 26);
          circle(ctx, cx + 26, cy + 6, 20);
          ctx.fillRect(cx - 24, cy + 6, 50, 20);
          circle(ctx, cx - 24, cy + 26, 0);
        });
      }
      break;
    case "diamonds":
      for (const [x, y] of [[64, 64], [192, 64], [64, 192], [192, 192]]) {
        wrapped(ctx, x, y, 52, (cx, cy) => {
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 46);
          ctx.lineTo(cx + 46, cy);
          ctx.lineTo(cx, cy + 46);
          ctx.lineTo(cx - 46, cy);
          ctx.closePath();
          ctx.stroke();
          circle(ctx, cx, cy, 8);
        });
      }
      break;
    case "waves":
      ctx.lineWidth = 12;
      for (const y of [32, 96, 160, 224]) {
        ctx.beginPath();
        for (let x = 0; x <= TILE; x += 4) {
          const yy = y + Math.sin((x / TILE) * Math.PI * 4) * 14;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      break;
    case "zigzag":
      ctx.lineWidth = 12;
      ctx.lineJoin = "round";
      for (const y of [40, 104, 168, 232]) {
        ctx.beginPath();
        for (let x = 0; x <= TILE; x += 32) {
          const yy = y + ((x / 32) % 2 === 0 ? -16 : 16);
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      break;
  }
}

function shade(color: string, k: number): string {
  const n = parseInt(color.slice(1), 16);
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export function drawFloor(ctx: Ctx, look: FloorLook): void {
  const rnd = seeded(11);
  ctx.fillStyle = look.base;
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.fillStyle = look.accent;
  ctx.strokeStyle = shade(look.accent, 0.82);
  switch (look.pattern) {
    case "planks":
      ctx.fillRect(128, 0, 128, TILE);
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(0, 0, 3, TILE);
      ctx.fillRect(126, 0, 3, TILE);
      ctx.strokeStyle = "rgba(0,0,0,0.07)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rnd() - 0.5) * 6, y + 30 + rnd() * 50);
        ctx.stroke();
      }
      break;
    case "checker":
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) ctx.fillRect(i * 64, j * 64, 64, 64);
      break;
    case "tiles":
      ctx.lineWidth = 6;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 128, 0);
        ctx.lineTo(i * 128, TILE);
        ctx.moveTo(0, i * 128);
        ctx.lineTo(TILE, i * 128);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) ctx.fillRect(i * 128 + 10, j * 128 + 10, 40, 8);
      break;
    case "diagonal":
      ctx.lineWidth = 32;
      ctx.strokeStyle = look.accent;
      for (let k = -TILE; k <= TILE * 2; k += 64) {
        ctx.beginPath();
        ctx.moveTo(k, -8);
        ctx.lineTo(k + TILE + 16, TILE + 8);
        ctx.stroke();
      }
      break;
    case "carpet":
      for (let i = 0; i < 520; i++) {
        ctx.fillStyle = rnd() > 0.5 ? look.accent : "rgba(255,255,255,0.35)";
        ctx.fillRect(rnd() * TILE, rnd() * TILE, 3, 3);
      }
      break;
    case "grass":
      ctx.lineWidth = 3;
      for (let i = 0; i < 520; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE;
        ctx.strokeStyle = rnd() > 0.5 ? look.accent : shade(look.base, 1.12);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rnd() - 0.5) * 10, y - 8 - rnd() * 8);
        ctx.stroke();
      }
      break;
    case "stripes":
      for (let i = 0; i < 4; i += 2) ctx.fillRect(i * 64 + 64, 0, 64, TILE);
      break;
    case "dots":
      ctx.fillStyle = look.accent;
      for (const [x, y] of [[64, 64], [192, 64], [128, 192], [0, 192], [256, 192]]) circle(ctx, x, y, 22);
      break;
    case "wave":
      ctx.fillStyle = look.accent;
      for (const y0 of [32, 160]) {
        ctx.beginPath();
        ctx.moveTo(0, y0 + 48);
        for (let x = 0; x <= TILE; x += 4) ctx.lineTo(x, y0 + Math.sin((x / TILE) * Math.PI * 4) * 16);
        ctx.lineTo(TILE, y0 + 48);
        ctx.closePath();
        ctx.fill();
      }
      break;
    case "parquet":
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          const horizontal = (i + j) % 2 === 0;
          for (let k = 0; k < 4; k++) {
            ctx.fillStyle = k % 2 ? look.accent : look.base;
            if (horizontal) ctx.fillRect(i * 64, j * 64 + k * 16, 64, 16);
            else ctx.fillRect(i * 64 + k * 16, j * 64, 16, 64);
          }
        }
      }
      ctx.strokeStyle = "rgba(0,0,0,0.14)";
      ctx.lineWidth = 2;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 64, 0);
        ctx.lineTo(i * 64, TILE);
        ctx.moveTo(0, i * 64);
        ctx.lineTo(TILE, i * 64);
        ctx.stroke();
      }
      break;
  }
}

function tileCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = TILE;
  c.height = TILE;
  return c;
}

function toTexture(c: HTMLCanvasElement, repeatX: number, repeatY: number): CanvasTexture {
  const t = new CanvasTexture(c);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8; // 斜著看的地板、牆面才不會糊（超過裝置上限會自動降）
  return t;
}

export function wallpaperTexture(look: WallpaperLook, worldW: number, worldH: number): CanvasTexture {
  const c = tileCanvas();
  drawWallpaper(c.getContext("2d") as Ctx, look);
  return toTexture(c, worldW / WALL_TILE_WORLD, worldH / WALL_TILE_WORLD);
}

export function floorTexture(look: FloorLook, worldW: number, worldD: number): CanvasTexture {
  const c = tileCanvas();
  drawFloor(c.getContext("2d") as Ctx, look);
  return toTexture(c, worldW / FLOOR_TILE_WORLD, worldD / FLOOR_TILE_WORLD);
}

// 商店格子裡的小圖：把磁磚畫成 size × size 的 data URL。
export function swatch(kind: "wallpaper" | "floor", look: WallpaperLook | FloorLook, size = 128): string {
  const tile = tileCanvas();
  const ctx = tile.getContext("2d") as Ctx;
  if (kind === "wallpaper") drawWallpaper(ctx, look as WallpaperLook);
  else drawFloor(ctx, look as FloorLook);
  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const o = out.getContext("2d") as Ctx;
  const pat = o.createPattern(tile, "repeat");
  if (pat) {
    const k = size / (TILE * 2); // 小圖裡看到 2 × 2 塊磁磚
    o.scale(k, k);
    o.fillStyle = pat;
    o.fillRect(0, 0, TILE * 2, TILE * 2);
  }
  return out.toDataURL("image/png");
}
