/** Saved settings boundary. Pure: importing this module never starts the game or touches storage. */
export interface CarSetup {
  team: number;
  kit: string;
  /** Who drives: one seat per car, the driver's. (A list, as settings saved with more seats have it.) */
  seats: string[];
}
export interface Setup {
  botSkill: number;
  mapSeed: number;
  cars: CarSetup[];
}
interface SetupRules {
  devices: Readonly<Record<string, { readonly uses: readonly string[] }>>;
  defaultKits: readonly string[];
  isKit(value: unknown): boolean;
  maxCars: number;
  newMapSeed(): number;
}
const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Rebuild fields rather than trusting persisted objects; devices sharing a resource cannot overlap. */
export function decodeSetup(value: unknown, rules: SetupRules): Setup | null {
  if (!rules.defaultKits.length) throw new RangeError('Setup requires at least one default kit');
  const saved = object(value);
  if (!Array.isArray(saved['cars']) || saved['cars'].length < 2 || saved['cars'].length > rules.maxCars)
    return null;
  const used = new Set<string>();
  const seat = (value: unknown): string => {
    if (typeof value !== 'string' || !Object.hasOwn(rules.devices, value)) return 'bot';
    const device = rules.devices[value];
    if (!device) return 'bot';
    const resources = device.uses;
    if (resources.some((resource) => used.has(resource))) return 'bot';
    resources.forEach((resource) => used.add(resource));
    return value;
  };
  const cars = saved['cars'].map((value, team): CarSetup => {
    const car = object(value);
    return {
      team,
      kit:
        typeof car['kit'] === 'string' && rules.isKit(car['kit'])
          ? car['kit']
          : rules.defaultKits[team % rules.defaultKits.length]!,
      // one person per car, in the driver's seat (a setup saved with more seats keeps its driver)
      seats: [Array.isArray(car['seats']) ? seat(car['seats'][0]) : 'bot'],
    };
  });
  return {
    botSkill: saved['botSkill'] === 0 || saved['botSkill'] === 2 ? saved['botSkill'] : 1,
    mapSeed:
      typeof saved['mapSeed'] === 'number' &&
      Number.isInteger(saved['mapSeed']) &&
      saved['mapSeed'] >= 1 &&
      saved['mapSeed'] <= 99999
        ? saved['mapSeed']
        : rules.newMapSeed(),
    cars,
  };
}

/**
 * A gamepad joining on the start screen of a screen nobody has used yet takes the seat of the screen's own player (the
 * keys and mouse, or touch) where that is the only player: on a TV whose players hold gamepads, or phones playing as
 * gamepads, the first of them drives the first car rather than a second one beside nobody. Whether it did.
 */
export function padTakesScreenSeat(
  cars: CarSetup[],
  pad: string,
  isHuman: (slot: string) => boolean,
): boolean {
  const humans = cars.flatMap((car) => car.seats.filter(isHuman));
  const own = humans[0];
  if (humans.length !== 1 || (own !== 'kbm' && own !== 'touch')) return false;
  for (const car of cars) car.seats = car.seats.map((seat) => (seat === own ? pad : seat));
  return true;
}
