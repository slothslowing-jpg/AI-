// 筆畫路徑：把 "M x y L x y Q ... C ..." 這種字串攤平成一串點，並做長度計算與等距取樣。
export interface Point {
  x: number;
  y: number;
}

const CURVE_STEPS = 14;

export function flattenPath(d: string): Point[] {
  const tokens = d.match(/[MLQC]|-?\d+(?:\.\d+)?/g);
  if (!tokens) throw new Error(`bad stroke path: ${d}`);
  const pts: Point[] = [];
  let i = 0;
  const num = (): number => {
    const t = tokens[i++];
    if (t === undefined || /[MLQC]/.test(t)) throw new Error(`bad stroke path: ${d}`);
    return Number(t);
  };
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === "M" || cmd === "L") {
      pts.push({ x: num(), y: num() });
    } else if (cmd === "Q") {
      const p0 = pts[pts.length - 1];
      if (!p0) throw new Error(`curve before start: ${d}`);
      const [cx, cy, x, y] = [num(), num(), num(), num()];
      for (let s = 1; s <= CURVE_STEPS; s++) {
        const t = s / CURVE_STEPS;
        const u = 1 - t;
        pts.push({
          x: u * u * p0.x + 2 * u * t * cx + t * t * x,
          y: u * u * p0.y + 2 * u * t * cy + t * t * y,
        });
      }
    } else if (cmd === "C") {
      const p0 = pts[pts.length - 1];
      if (!p0) throw new Error(`curve before start: ${d}`);
      const [c1x, c1y, c2x, c2y, x, y] = [num(), num(), num(), num(), num(), num()];
      for (let s = 1; s <= CURVE_STEPS; s++) {
        const t = s / CURVE_STEPS;
        const u = 1 - t;
        pts.push({
          x: u * u * u * p0.x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x,
          y: u * u * u * p0.y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y,
        });
      }
    } else {
      throw new Error(`unknown command ${cmd} in ${d}`);
    }
  }
  return pts;
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pathLength(pts: readonly Point[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
  return len;
}

// 沿著折線每隔 spacing 取一個點（含起點與終點）。
export function resample(pts: readonly Point[], spacing: number): Point[] {
  if (pts.length === 0) return [];
  const out: Point[] = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const seg = dist(a, b);
    if (seg === 0) continue;
    let pos = spacing - carry;
    while (pos <= seg) {
      const t = pos / seg;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      pos += spacing;
    }
    carry = seg - (pos - spacing);
  }
  const last = pts[pts.length - 1];
  if (dist(out[out.length - 1], last) > 1e-6) out.push(last);
  return out;
}

// 折線上走了 distance 的位置（用在筆順動畫）。
export function pointAt(pts: readonly Point[], distance: number): Point {
  let left = Math.max(0, distance);
  for (let i = 1; i < pts.length; i++) {
    const seg = dist(pts[i - 1], pts[i]);
    if (left <= seg && seg > 0) {
      const t = left / seg;
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
    }
    left -= seg;
  }
  return pts[pts.length - 1];
}

// 折線從起點走到 distance 為止的那一段（用在筆順動畫）。
export function headOf(pts: readonly Point[], distance: number): Point[] {
  const out: Point[] = [pts[0]];
  let left = Math.max(0, distance);
  for (let i = 1; i < pts.length; i++) {
    const seg = dist(pts[i - 1], pts[i]);
    if (left >= seg) {
      out.push(pts[i]);
      left -= seg;
    } else {
      const t = seg > 0 ? left / seg : 0;
      out.push({ x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t });
      break;
    }
  }
  return out;
}
