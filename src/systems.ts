import { requireValue } from './required-fields.ts';
import { gunAt } from './gameplay/guns.ts';
import type { Car } from './car.ts';
import * as THREE from 'three';
import { CARDIM, GUN_SEATS } from './core.ts';
import { bumperShare, dropWheel } from './car.ts';
import { G } from './state.ts';
import { smokePuff } from './fx.ts';
import { SFX } from './audio.ts';
import { RADAR } from './radar-model.ts';
import { jamGun } from './gun-state.ts';
import { carToWorld } from './gameplay/geometry.ts';
import { D } from './data.ts';

// =====================================================================
//  Car systems: engine, fuel, tyres, axles and fire, and how they wear and break (data/systems.json).
//  Nobody repairs them in a round: supply drops mend fuel, tyres, bumpers and glass (drops.ts), and a
//  fire burns itself out.
// =====================================================================
// Tyres wear from hits, hard landings and sliding; at zero they burst. Keep driving on the rim and the wheel comes off.
export function wearTire(car: Car, i: number, amount: number) {
  const s = car.sys;
  if (!s.tires[i] || amount <= 0) return;
  s.tireHp[i] = requireValue(s.tireHp[i]) - amount;
  if (requireValue(s.tireHp[i]) <= 0) breakTire(car, i);
}
export function loseWheel(car: Car, i: number) {
  if (car.sys.wheelOff[i]) return;
  car.sys.wheelOff[i] = true;
  dropWheel(car, i);
  SFX.crash(car.pos, 6);
}
export function breakTire(car: Car, i: number) {
  if (!car.sys.tires[i]) return;
  car.sys.tires[i] = 0;
  car.sys.tireHp[i] = 0;
  const w = requireValue(CARDIM.wheels[i]),
    p = carToWorld(car, w[0], 0.3, w[1], new THREE.Vector3());
  for (let k = 0; k < 6; k++) smokePuff(p.x, p.y, p.z, false, 0.6);
  SFX.crash(p, 5);
}

export function breakAxle(car: Car, i: number) {
  if (!car.sys.axles[i]) return;
  car.sys.axles[i] = 0;
  SFX.clank(car.pos);
}
export function startFire(car: Car, level = 1) {
  if (!car.alive) return;
  car.sys.fire = Math.max(car.sys.fire, level);
  car.sys.fireAge = 0;
  car.sys.fireT = 0; // a fresh spark: it burns its full time again
}

// What a hit does to the parts behind it.
export function systemsHit(
  car: Car,
  amount: number,
  zone: import('./gameplay/geometry.ts').DamageZone | null,
  cause: import('./gameplay/model.ts').DamageCause,
  local: import('./gameplay/geometry.ts').Vector | null,
  dv: number,
) {
  const s = car.sys;
  const P = D.damage.parts;
  if (zone === 'front') s.engine = Math.max(0, s.engine - amount * P.engine); // the engine sits behind the grille
  if (zone === 'rear' && !s.leak) {
    // fuel tank sits behind the rear ram
    const p = cause === 'gun' ? P.leakGun : dv > P.leakCrashAbove ? P.leakCrash : 0;
    if (Math.random() < p) s.leak = true;
  }
  if (local) {
    CARDIM.wheels.forEach(([wx, wz], i) => {
      const d = Math.hypot(local.x - wx, local.z - wz);
      if (cause === 'gun') {
        if (d < 0.6 && local.y < 0.75) wearTire(car, i, P.tyreGun);
      } else if (cause === 'crash' || cause === 'wall') {
        if (d < 1.1 && dv > P.tyreCrashAbove) wearTire(car, i, (dv - P.tyreCrashAbove) * P.tyreCrash);
      }
    });
  }
  if ((cause === 'crash' || cause === 'wall') && dv > P.axleAbove) {
    const end = zone === 'front' ? 0 : zone === 'rear' ? 1 : -1;
    if (end >= 0 && Math.random() < P.axleChance) breakAxle(car, end);
  }
  if (cause === 'crash' && dv > P.gunJamAbove) {
    const gs = zone === 'front' ? 1 : zone === 'rear' ? 2 : 0;
    if (gs && Math.random() < P.gunJamChance) jamGun(car, gs);
  }
  if (cause === 'gun' && zone === 'rear' && s.leak && Math.random() < P.fireLeakGun) startFire(car, 1);
}

// What a fire has burnt but not yet dealt. It is dealt a point at a time, so a fire does the same
// damage at any frame rate (damageCar drops amounts too small to count, as a frame's share would be).
const scorched = new WeakMap<Car, number>();

// Every frame: fuel use, fire, and how broken parts change the handling.
export function updateSystems(car: Car, dt: number, fireDamage: (car: Car, amount: number) => void) {
  const s = car.sys,
    M = car.mods;
  if (!car.alive) {
    M.power = 0;
    return;
  }
  const S = D.systems;
  if (G.state === 'playing') {
    const burn =
      S.fuel.idle + S.fuel.throttle * Math.abs(car.ctrl.throttle) + (car.boosting ? S.fuel.boost : 0);
    s.fuel = Math.max(0, s.fuel - (burn + (s.leak ? S.fuel.leak : 0)) * dt);
    const low = S.fire.fromEngineBelow;
    if (s.engine < low && !s.fire && Math.random() < dt * S.fire.fromEngine * (1 - s.engine / low))
      startFire(car, 1);
    if (s.fire && (s.fireT += dt) >= S.fire.out) {
      s.fire = 0; // it burns itself out
      s.fireAge = 0;
      s.fireT = 0;
      const rest = scorched.get(car) ?? 0;
      scorched.delete(car);
      if (rest > 0) fireDamage(car, rest);
    }
    if (s.fire) {
      s.fireAge += dt;
      if (s.fireAge > (s.leak ? S.fire.growLeaking : S.fire.grow) && s.fire < 3) {
        s.fire++;
        s.fireAge = 0;
      } // it spreads (faster from a leaking tank) until it burns out
      s.engine = Math.max(0, s.engine - S.fire.engine * s.fire * dt);
      const due = (scorched.get(car) ?? 0) + S.fire.chassis * s.fire * dt;
      scorched.set(car, due >= 1 ? 0 : due);
      if (due >= 1) fireDamage(car, due);
    }
  }
  // tyre wear from sliding, and rims grinding down on flats
  if (G.state === 'playing' && car.grounded) {
    const sy = Math.sin(car.yaw),
      cy = Math.cos(car.yaw);
    const vL = car.vel.x * cy - car.vel.z * sy,
      sp = Math.hypot(car.vel.x, car.vel.z);
    if (Math.abs(vL) > 3 || (car.ctrl.handbrake && sp > 5)) {
      wearTire(car, 2, S.tyres.slideRear * dt);
      wearTire(car, 3, S.tyres.slideRear * dt);
      wearTire(car, 0, S.tyres.slideFront * dt);
      wearTire(car, 1, S.tyres.slideFront * dt);
    }
    for (let i = 0; i < 4; i++) {
      if (s.tires[i] || s.wheelOff[i]) continue;
      s.rim[i] = requireValue(s.rim[i]) - sp * S.tyres.rim * dt;
      if (requireValue(s.rim[i]) <= 0) loseWheel(car, i);
    }
  }
  // smashed head- and taillights (they flicker before they go)
  const L = D.car.lights,
    lightsLeft = (dmg: number) => (dmg > L.out ? 0 : dmg > L.flicker ? (Math.random() < 0.85 ? 1 : 0.15) : 1);
  car.paint.userData['u'].lightsF.value = lightsLeft(car.zoneDmg.front);
  car.paint.userData['u'].lightsR.value = lightsLeft(car.zoneDmg.rear);
  const low = (i: number) => (s.wheelOff[i] ? 2 : s.tires[i] ? 0 : 1);
  const flats = low(0) + low(1) + low(2) + low(3);
  const K = S.broken;
  M.power =
    s.fuel <= 0 || s.engine <= 0
      ? 0
      : (K.lowPower + ((1 - K.lowPower) * s.engine) / 100) * (s.axles[1] ? 1 : K.rearAxle);
  M.vmax = Math.max(0.35, 1 - flats * K.flatSpeed);
  M.grip = Math.max(0.4, 1 - flats * K.flatGrip);
  M.steer = s.axles[0] ? 1 : K.frontAxle;
  M.bias = (low(1) + low(3) - low(0) - low(2)) * K.pull; // pulls towards the flat side
  M.wobble = s.axles[0] ? 0 : Math.sin(G.time * 9 + car.idx) * K.wobble;
}

// Short status chips for the driver: what broke, and what a supply drop would mend.
export function carAlerts(car: Car) {
  const s = car.sys;
  const out: [string, 'info' | 'warn' | 'bad'][] = [];
  if (!car.alive) return out;
  if (s.fire) out.push(['FIRE', 'bad']);
  if (s.engine <= 0) out.push(['ENGINE DEAD', 'bad']);
  else if (s.engine < 40) out.push([`ENGINE ${Math.round(s.engine)}%`, 'warn']);
  if (s.fuel <= 0) out.push(['NO FUEL', 'bad']);
  else if (s.fuel < 25) out.push([`FUEL ${Math.round(s.fuel)}%`, 'warn']);
  if (s.leak) out.push(['FUEL LEAK', 'warn']);
  const W = ['FL', 'FR', 'RL', 'RR'];
  const off = W.filter((_n, i) => s.wheelOff[i]),
    flats = W.filter((_n, i) => !s.tires[i] && !s.wheelOff[i]);
  if (off.length) out.push([`WHEEL OFF ${off.join(' ')}`, 'bad']);
  if (flats.length) out.push([`FLAT ${flats.join(' ')}`, 'warn']);
  if (s.tireHp.some((hp, i) => s.tires[i] && hp < 25)) out.push(['WORN TYRES', 'info']);
  if (!s.axles[0]) out.push(['FRONT AXLE', 'warn']);
  if (!s.axles[1]) out.push(['REAR AXLE', 'warn']);
  for (const gs of GUN_SEATS)
    if (gunAt(car, gs).jam) out.push([`${gs === 1 ? 'HOOD' : 'TRUNK'} GUN JAMMED`, 'warn']);
  const bumpers = bumperShare(car),
    ck = car.glass.shield.crack;
  if (bumpers < 1) out.push([`BUMPERS ${Math.round(bumpers * 100)}%`, bumpers < 0.4 ? 'warn' : 'info']);
  if (ck.shattered) out.push(['WINDSHIELD SHATTERED', 'bad']);
  else if (ck.level > 0.4) out.push(['WINDSHIELD CRACKED', 'warn']);
  if (car.radar.destroyed) out.push(['RADAR DOWN', 'bad']);
  else if (car.radar.hp < RADAR.hp * 0.5) out.push(['RADAR DAMAGED', 'warn']);
  return out;
}
