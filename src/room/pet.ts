// 寵物的行為（純邏輯）：發呆一下、挑一個地方走過去、再發呆。永遠待在可行走的區域內。
import { WALK_AREA } from "./plan.ts";

export interface PetPose {
  x: number;
  z: number;
  yaw: number;
  hop: number; // 走路時一蹦一跳的高度
  moving: boolean;
}

export const PET_AREA = {
  minX: WALK_AREA.minX + 0.35,
  maxX: WALK_AREA.maxX - 0.35,
  minZ: WALK_AREA.minZ + 0.35,
  maxZ: WALK_AREA.maxZ - 0.2,
};
export const PET_SPEED = 0.75;

export class PetWanderer {
  private x: number;
  private z: number;
  private yaw = 0;
  private tx: number;
  private tz: number;
  private wait: number;
  private phase = 0;
  private moving = false;
  private readonly rng: () => number;

  constructor(rng: () => number = Math.random, startX = 2.2, startZ = 1.2) {
    this.rng = rng;
    this.x = Math.min(PET_AREA.maxX, Math.max(PET_AREA.minX, startX));
    this.z = Math.min(PET_AREA.maxZ, Math.max(PET_AREA.minZ, startZ));
    this.tx = this.x;
    this.tz = this.z;
    this.wait = 0.8;
  }

  private pickTarget(): void {
    for (let i = 0; i < 8; i++) {
      const x = PET_AREA.minX + this.rng() * (PET_AREA.maxX - PET_AREA.minX);
      const z = PET_AREA.minZ + this.rng() * (PET_AREA.maxZ - PET_AREA.minZ);
      if (Math.hypot(x - this.x, z - this.z) > 0.9) {
        this.tx = x;
        this.tz = z;
        return;
      }
    }
    this.tx = this.x;
    this.tz = this.z;
  }

  update(dt: number): PetPose {
    dt = Math.min(dt, 0.1);
    if (this.moving) {
      const dx = this.tx - this.x;
      const dz = this.tz - this.z;
      const dist = Math.hypot(dx, dz);
      const step = PET_SPEED * dt;
      if (dist <= step) {
        this.x = this.tx;
        this.z = this.tz;
        this.moving = false;
        this.wait = 1.2 + this.rng() * 2.5;
      } else {
        this.x += (dx / dist) * step;
        this.z += (dz / dist) * step;
        const target = Math.atan2(dx, dz);
        let d = (target - this.yaw) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        this.yaw += d * (1 - Math.exp(-dt * 8));
        this.phase += dt * 11;
      }
    } else {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.pickTarget();
        this.moving = this.tx !== this.x || this.tz !== this.z;
        if (!this.moving) this.wait = 1;
      }
    }
    const hop = this.moving ? Math.abs(Math.sin(this.phase)) * 0.06 : 0;
    return { x: this.x, z: this.z, yaw: this.yaw, hop, moving: this.moving };
  }
}
