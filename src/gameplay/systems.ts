import type { CarSystems, HandlingModifiers } from './model.ts';

/** Each car owns all its mutable arrays. No renderer is needed to create it. */
export function createSystems(maxHp: number): { sys: CarSystems; mods: HandlingModifiers } {
  return {
    sys: {
      engine: 100,
      fuel: 100,
      leak: false,
      fire: 0,
      fireAge: 0,
      fireT: 0,
      maxHp,
      tires: [1, 1, 1, 1],
      tireHp: [100, 100, 100, 100],
      rim: [100, 100, 100, 100],
      wheelOff: [false, false, false, false],
      axles: [1, 1],
    },
    mods: { power: 1, vmax: 1, grip: 1, steer: 1, bias: 0, wobble: 0 },
  };
}
