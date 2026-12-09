import type { DropKind } from './gameplay/supplies.ts';
import { D, onData } from './data.ts';

export const DROP_TYPES = {
  fuel: { ui: '#ff8f3d', color: '#ff7a1a', letter: 'F', note: 'REFUELLED' },
  tyre: { ui: '#43dcef', color: '#2ec8f0', letter: 'T', note: 'NEW TYRE FITTED' },
  bumper: { ui: '#ff6fcf', color: '#ff4fc4', letter: 'B', note: 'BUMPERS FITTED' },
  glass: { ui: '#9fe3ff', color: '#8fdcff', letter: 'W', note: 'NEW WINDSCREEN' },
} satisfies Record<DropKind, { ui: string; color: string; letter: string; note: string }>;
onData(() => {
  for (const k of Object.keys(DROP_TYPES) as (keyof typeof DROP_TYPES)[])
    Object.assign(DROP_TYPES[k], {
      ui: D.drops.types[k].ui,
      color: D.drops.types[k].colour,
      letter: D.drops.types[k].letter,
    });
});
