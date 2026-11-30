import { planFor, WALK_SPEED, type Action, type Furniture, type Pose, type Step } from "./plan.ts";

// 公主每一幀要套用的姿勢參數（角度單位：弧度）。
export interface PoseParams {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pelvisY: number;
  thighL: number;
  thighR: number;
  kneeL: number;
  kneeR: number;
  pitch: number; // 身體整體前後傾；躺下時為 -π/2
  armL: number;
  armR: number;
  skirtTilt: number; // 裙子跟著大腿動作傾斜，衣服才不會死板
  skirtFlat: number; // 裙子前後方向的厚度；躺下時壓扁，才不會穿進床墊
}

interface BasePose {
  pelvisY: number;
  thigh: number;
  knee: number;
  pitch: number;
  arm: number;
  skirt: number;
  flat: number;
}

const BASE: Record<Pose, BasePose> = {
  // 站：骨盆高度＝腿長
  stand: { pelvisY: 0.88, thigh: 0, knee: 0, pitch: 0, arm: 0.05, skirt: 0, flat: 1 },
  // 坐：大腿水平朝前、小腿垂直向下（腳朝前方）
  sit: { pelvisY: 0.5, thigh: -1.5, knee: 1.5, pitch: 0, arm: -0.25, skirt: -1.2, flat: 1 },
  // 躺：整個身體以骨盆為軸向後倒 90°，臉朝上
  lie: { pelvisY: 0.2, thigh: 0, knee: 0, pitch: -Math.PI / 2, arm: 0.05, skirt: 0, flat: 0.3 },
};

function shortestAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

export class RoomController {
  private x: number;
  private y = 0;
  private z: number;
  private yaw = 0;
  private cur: BasePose = { ...BASE.stand };
  private furniture: Furniture = null;
  private pose: Pose = "stand";
  private queue: Step[] = [];
  private step: (Step & { fx: number; fy: number; fz: number; fyaw: number; dur: number; t: number }) | null = null;
  private pending: Action | null = null;
  private phase = 0;
  private walkAmt = 0;

  constructor(startX = 0.6, startZ = 0.8) {
    this.x = startX;
    this.z = startZ;
  }

  act(action: Action): void {
    // 正在進出床或座位時先記下，等這一步做完再處理，避免人物瞬間跳位。
    if (this.step && !this.step.walking) {
      this.pending = action;
      return;
    }
    this.queue = planFor({ furniture: this.furniture, x: this.x, z: this.z }, action);
    this.step = null;
  }

  getState(): { pose: Pose; furniture: Furniture; x: number; y: number; z: number; busy: boolean } {
    return {
      pose: this.pose,
      furniture: this.furniture,
      x: this.x,
      y: this.y,
      z: this.z,
      busy: this.step !== null || this.queue.length > 0,
    };
  }

  private begin(s: Step): void {
    const fx = this.x;
    const fz = this.z;
    let dur = s.duration ?? 0.5;
    if (s.walking) {
      const dist = Math.hypot(s.x - fx, s.z - fz);
      dur = Math.max(dist / WALK_SPEED, 0.001);
    }
    this.step = { ...s, fx, fy: this.y, fz, fyaw: this.yaw, dur, t: 0 };
    this.pose = s.pose;
  }

  update(dt: number): PoseParams {
    dt = Math.min(dt, 0.1);

    if (!this.step && this.queue.length > 0) this.begin(this.queue.shift() as Step);

    let walking = false;
    const s = this.step;
    if (s) {
      s.t = Math.min(1, s.t + dt / s.dur);
      const k = s.walking ? s.t : ease(s.t);
      this.x = s.fx + (s.x - s.fx) * k;
      this.z = s.fz + (s.z - s.fz) * k;
      this.y = s.fy + (s.y - s.fy) * k;
      if (s.walking) {
        walking = s.t < 1;
        const dx = s.x - s.fx;
        const dz = s.z - s.fz;
        if (Math.hypot(dx, dz) > 0.01) {
          const target = Math.atan2(dx, dz);
          this.yaw += shortestAngle(this.yaw, target) * (1 - Math.exp(-dt * 12));
        }
      } else if (s.yaw !== undefined) {
        this.yaw = s.fyaw + shortestAngle(s.fyaw, s.yaw) * k;
      }
      if (s.t >= 1) {
        this.x = s.x;
        this.y = s.y;
        this.z = s.z;
        this.furniture = s.furniture;
        this.step = null;
        if (!this.queue.length && this.pending) {
          const a = this.pending;
          this.pending = null;
          this.act(a);
        }
      }
    }

    // 姿勢逐漸靠近目標，動作才會平順
    const target = BASE[this.pose];
    const blend = 1 - Math.exp(-dt * 9);
    this.cur.pelvisY += (target.pelvisY - this.cur.pelvisY) * blend;
    this.cur.thigh += (target.thigh - this.cur.thigh) * blend;
    this.cur.knee += (target.knee - this.cur.knee) * blend;
    this.cur.pitch += (target.pitch - this.cur.pitch) * blend;
    this.cur.arm += (target.arm - this.cur.arm) * blend;
    this.cur.skirt += (target.skirt - this.cur.skirt) * blend;
    this.cur.flat += (target.flat - this.cur.flat) * blend;

    this.walkAmt += ((walking ? 1 : 0) - this.walkAmt) * (1 - Math.exp(-dt * 10));
    this.phase += dt * 9 * this.walkAmt;
    const sw = Math.sin(this.phase) * this.walkAmt;
    const bend = Math.max(0, -Math.sin(this.phase)) * this.walkAmt;
    const bendR = Math.max(0, Math.sin(this.phase)) * this.walkAmt;

    return {
      x: this.x,
      y: this.y,
      z: this.z,
      yaw: this.yaw,
      pelvisY: this.cur.pelvisY + Math.abs(Math.sin(this.phase)) * 0.02 * this.walkAmt,
      thighL: this.cur.thigh + sw * 0.55,
      thighR: this.cur.thigh - sw * 0.55,
      kneeL: this.cur.knee + bend * 0.7,
      kneeR: this.cur.knee + bendR * 0.7,
      pitch: this.cur.pitch,
      armL: this.cur.arm - sw * 0.45,
      armR: this.cur.arm + sw * 0.45,
      skirtTilt: this.cur.skirt + Math.sin(this.phase * 0.5) * 0.04 * this.walkAmt,
      skirtFlat: this.cur.flat,
    };
  }
}
