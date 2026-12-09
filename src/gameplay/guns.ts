import type { GunState, VehicleState } from './model.ts';
import { wrapPi } from './numbers.ts';

export function isGunSeat(seat: number): seat is 1 | 2 {
  return seat === 1 || seat === 2;
}

export function gunKey(seat: number): 'hood' | 'trunk' {
  if (!isGunSeat(seat)) throw new Error(`Seat ${seat} has no gun`);
  return seat === 1 ? 'hood' : 'trunk';
}

export function gunAt(car: Pick<VehicleState, 'gun'>, seat: number): GunState {
  if (!isGunSeat(seat)) throw new Error(`Seat ${seat} has no gun`);
  return car.gun[seat];
}

/** How the hood gun picks what to fire at by itself (data/guns.json auto). */
export interface AutoAim {
  /** Half-angle of the cone ahead, radians. */
  cone: number;
  /** Metres. */
  range: number;
}
interface AutoCar {
  team: number;
  alive: boolean;
  pos: { x: number; z: number };
}

/**
 * The opponent nearest the line of the gun (`ahead`, a world yaw), inside the cone, in range and in sight (`clear`
 * says no building is between two points); or none. Nearer the line and nearer the car both count.
 */
export function pickAutoTarget<C extends AutoCar>(
  car: C,
  ahead: number,
  cars: readonly C[],
  auto: AutoAim,
  clear: (ax: number, az: number, bx: number, bz: number) => boolean,
): C | null {
  let best: C | null = null,
    bestScore = Infinity;
  for (const c of cars) {
    if (c === car || !c.alive || c.team === car.team) continue;
    const dx = c.pos.x - car.pos.x,
      dz = c.pos.z - car.pos.z,
      d = Math.hypot(dx, dz);
    if (d > auto.range || d < 0.5) continue;
    const off = Math.abs(wrapPi(Math.atan2(dx, dz) - ahead));
    if (off > auto.cone) continue;
    if (!clear(car.pos.x, car.pos.z, c.pos.x, c.pos.z)) continue;
    const score = off / auto.cone + d / auto.range;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}
