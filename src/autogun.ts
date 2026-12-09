import * as THREE from 'three';
import type { Car } from './car-types.ts';
import { TURRETS, clamp, damp, wrapPi } from './core.ts';
import { D } from './data.ts';
import { gunAt, pickAutoTarget } from './gameplay/guns.ts';
import { aimDir } from './gameplay/geometry.ts';
import { G } from './state.ts';
import { segmentClear } from './world.ts';
import { gunMuzzle } from './combat.ts';
import { clampGunToArc } from './control.ts';

// =====================================================================
//  The hood gun fires by itself (data/guns.json auto): at an opponent's car (and the radar on its roof) inside a
//  cone ahead of the car, within range, that no building hides. Aiming is driving: the turret only leans part of the
//  way toward the car, and the balls go where it points. The same for every driver: a person, an agent or the CPU.
//  Heat still stops it: held on a target too long, the gun overheats and waits until it cools (combat.ts).
// =====================================================================
interface Lock {
  target: Car | null;
  /** Seconds since the target was last inside the cone. */
  lost: number;
}
const locks = new WeakMap<Car, Lock>();
const _muzzle = new THREE.Vector3(),
  _aim = new THREE.Vector3(),
  _dir = new THREE.Vector3();
/** The height above a car's ground point the gun aims at: its doors and roof (the radar on it). */
const AIM_HEIGHT = 0.8;
/** How quickly the turret leans toward where it wants to point (per second). */
const LEAN = 7;

/** The opponent whose car is nearest the line of the bonnet, inside the cone and in range, in sight; or none. */
export function autoTarget(car: Car): Car | null {
  // a building between: no shot (posts and trees thinner than a building don't block)
  return pickAutoTarget(car, car.yaw + TURRETS.hood.center, G.cars, D.guns.auto, (ax, az, bx, bz) =>
    segmentClear(ax, az, bx, bz, 0),
  );
}

/** Every frame, for every car with a driver: point the hood gun and fire it, or not. The host's game only. */
export function updateAutoGun(car: Car, dt: number): void {
  const g = gunAt(car, 1),
    A = D.guns.auto;
  const lock = locks.get(car) ?? { target: null, lost: Infinity };
  locks.set(car, lock);
  if (!car.alive || !car.occ[0] || G.state !== 'playing') {
    g.firing = false;
    lock.target = null;
    return;
  }
  const seen = autoTarget(car);
  if (seen) {
    lock.target = seen;
    lock.lost = 0;
  } else lock.lost += dt;
  // fire holds a moment after the car leaves the cone (or goes behind something), so a weave doesn't stop it at once
  const target = seen ?? (lock.target?.alive && lock.lost < A.hold ? lock.target : null);
  if (!target) lock.target = null;
  gunMuzzle(car, 1, _muzzle);
  const center = TURRETS.hood.center;
  let wantRel = 0,
    wantPitch = 0.02,
    dist = 30;
  if (target) {
    dist = _muzzle.distanceTo(target.pos);
    const lead = dist / D.guns.speed; // where the car will be when the ball gets there
    _aim.set(
      target.pos.x + target.vel.x * lead,
      target.pos.y + AIM_HEIGHT,
      target.pos.z + target.vel.z * lead,
    );
    wantRel = wrapPi(Math.atan2(_aim.x - _muzzle.x, _aim.z - _muzzle.z) - car.yaw - center) * A.assist;
    wantPitch = Math.atan2(_aim.y - _muzzle.y, Math.hypot(_aim.x - _muzzle.x, _aim.z - _muzzle.z));
  }
  const rel = wrapPi(g.yaw - car.yaw - center);
  g.yaw = wrapPi(car.yaw + center + damp(rel, clamp(wantRel, -TURRETS.hood.arc, TURRETS.hood.arc), LEAN, dt));
  g.pitch = damp(g.pitch, wantPitch, LEAN, dt);
  clampGunToArc(car, 1);
  // the balls go where the turret points, lofted to come down at the target's distance
  aimDir(g.yaw, g.pitch, _dir);
  g.aimPoint.copy(_muzzle).addScaledVector(_dir, Math.max(dist, 8));
  g.firing = !!target && !g.jam;
}
