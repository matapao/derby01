/**
 * derby01's play adapter: an agent drives a car in a room the way a player on another screen does.
 * It runs on the host in a worker (no DOM, no three.js), reads the host's own messages (hello,
 * setup, round, crew, flow, detail, fx, snap) into a compact view of its car, and sends the same
 * controls (ctrl, 30 a second) a player's screen sends, so the host's game needs no changes and
 * checks the agent exactly as it checks people.
 *
 * Fair play: the agent only drives, as a person does; its hood gun fires by itself on the host
 * (autogun.ts), as everyone's does. Actions hold until replaced or until their for_ms runs out.
 */
import type { Connection, Reader } from '/.skalet/net.js';
import {
  CONTROLS_PER_SECOND,
  MSG,
  PROTOCOL,
  asInt,
  asNumber,
  asObject,
  asSeatTaker,
  parseJson,
  playerName,
  seatLabel,
  type SeatTaker,
} from '../net/protocol.ts';
import {
  NO_CONTROLS,
  readSnapshot,
  writeControls,
  type CarSnap,
  type Controls,
  type Snapshot,
} from '../net/snapshot.ts';
import { NOTES, readEffects, type Effect } from './fx.ts';
import { RECIPE, generateLayout, type Recipe } from '../layout.ts';
import { colliders, expand, type Obstacle } from '../town/colliders.ts';
import { fromPlan } from '../town/from-plan.ts';
import { bearing, insidePoly, rayBox, rayCircle, rayEdge } from '../town/geometry.ts';
import type { Layout, Piece, Prefab } from '../town/types.ts';
import car from '../../data/car.json' with { type: 'json' };
import generator from '../../data/generator.json' with { type: 'json' };
import guns from '../../data/guns.json' with { type: 'json' };
import kits from '../../data/kits.json' with { type: 'json' };
import pieces from '../../data/pieces.json' with { type: 'json' };
import prefabs from '../../data/prefabs.json' with { type: 'json' };
import rounds from '../../data/rounds.json' with { type: 'json' };
import teams from '../../data/teams.json' with { type: 'json' };
import town from '../../data/town.json' with { type: 'json' };

const LEADER = 255; // the net module's LEADER: whoever runs the game for the space now
const SEATS = ['driver', 'hood', 'trunk'] as const;
const RUNNING = new Set(['countdown', 'playing', 'over']);
const FEELERS: [string, number][] = [
  ['ahead', 0],
  ['aheadRight', 45],
  ['right', 90],
  ['backRight', 135],
  ['back', 180],
  ['backLeft', -135],
  ['left', -90],
  ['aheadLeft', -45],
];
const FEEL_MAX = 40;
/** Bumper pieces, as car.ts builds them. */
const BUMPER_PIECES = { front: 3, rear: 3, left: 2, right: 2 } as const;
/** The most a host's message of each kind can sensibly be, as the replica has it; anything bigger is dropped unread. */
const MAX_BYTES: Readonly<Record<number, number>> = {
  [MSG.hello]: 16384,
  [MSG.setup]: 16384,
  [MSG.round]: 65536,
  [MSG.crew]: 4096,
  [MSG.flow]: 2048,
  [MSG.detail]: 4096,
  [MSG.fx]: 16384,
  [MSG.snap]: 4096,
};
/** Snapshots stamped further than this from the space's clock are not the host's real ones. */
const SNAP_SKEW_MS = 5000;

/** The blocks the adapter reads: the revision's own when the host gives them, else the ones it was built with. */
export interface Blocks {
  car: typeof car;
  guns: typeof guns;
  kits: typeof kits;
  teams: typeof teams;
  rounds: typeof rounds;
  town: Layout;
  pieces: { pieces: Piece[] };
  prefabs: { prefabs: Prefab[] };
  generator: Recipe;
}
const BUNDLED: Blocks = {
  car,
  guns,
  kits,
  teams,
  rounds,
  generator,
  town: town as unknown as Layout,
  pieces: pieces as unknown as { pieces: Piece[] },
  prefabs: prefabs as unknown as { prefabs: Prefab[] },
};

// ---- what agents read ----

export const about =
  "derby01, a paintball demolition derby: two to eight cars, one per team. You drive one; the computer drives cars nobody takes. A round ends when one team is left; points add up. Score by damaging other teams' cars (paintballs, rams, walls), wrecking them (+250), shooting their roof radar (+5 a hit, +150 to knock it off), slides (burns) and being last (+200). You drive: throttle, steer or toward, handbrake, boost; around gives the free metres in eight directions. Your hood gun fires by itself at a car within about 13 degrees of your nose and 45 m, with nothing between: aim by driving at it. Held too long, it overheats and waits to cool. Supply drops mend your car (fuel, tyre, bumper, glass); fires burn out. Metres: x east, z south. Headings are compass degrees; bearings are degrees off your car's nose, + to the right.";

const num = (description: string, minimum: number, maximum: number): object => ({
  type: 'number',
  minimum,
  maximum,
  description,
});
const int = (description: string, minimum: number, maximum: number): object => ({
  type: 'integer',
  minimum,
  maximum,
  description,
});
const bool = (description: string): object => ({ type: 'boolean', description });
const target = (who: string): object => ({
  description: `${who}: a car (by number) or a point on the map.`,
  oneOf: [
    {
      type: 'object',
      required: ['car'],
      additionalProperties: false,
      description: 'A car.',
      properties: { car: int('Its number, as in cars.', 0, 7) },
    },
    {
      type: 'object',
      required: ['x', 'z'],
      additionalProperties: false,
      description: 'A point.',
      properties: {
        x: num('Metres east.', -400, 400),
        z: num('Metres south.', -400, 400),
      },
    },
  ],
});

export const action = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'derby01: what an agent does',
  description:
    'One action, holding until the next one (or until for_ms); an empty action lets go of everything. You only drive: the gun fires by itself.',
  type: 'object',
  additionalProperties: false,
  properties: {
    throttle: num('Driver: 1 full gas, 0 coast, -1 brake and then reverse.', -1, 1),
    steer: num('Driver: -1 full left, 1 full right.', -1, 1),
    toward: target('Driver: steer toward this instead of steer, every control tick'),
    handbrake: bool(
      'Driver: the handbrake. Yank it at speed to throw the car into a slide (a burn scores while you hold the slide).',
    ),
    boost: bool('Driver: nitro while held (it refills when you let go).'),
    for_ms: int('Let go of what is held (pedals, steering) after this many milliseconds.', 0, 10000),
  },
};

const carView = {
  type: 'object',
  description: 'A car.',
  properties: {
    car: int("Its number (car 0 is the first team's).", 0, 7),
    team: { type: 'string', description: 'Its team.' },
    kit: { type: 'string', description: 'Its kit.' },
    x: num('Metres east.', -400, 400),
    z: num('Metres south.', -400, 400),
    heading: int('Where its nose points: compass degrees.', 0, 359),
    speed: num('m/s.', 0, 90),
    hp: int('Chassis health.', 0, 100),
    alive: bool('Still in the round.'),
    nitro: num('Nitro left, 0 to 1.', 0, 1),
    guns: {
      type: 'array',
      description:
        'Hood gun, trunk gun: where each points (compass), its heat (1 = overheated), whether jammed and firing.',
    },
    crew: {
      type: 'array',
      description:
        "Who sits in each seat (driver, hood, trunk): you, another player or agent (by name), the game's CPU (cpu), or nobody.",
    },
    dist: num('Metres from your car.', 0, 1200),
    bearing: int("Degrees from your car's nose, + to the right.", -180, 180),
  },
};
export const observation = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'derby01: what an agent sees',
  description: "Your seat's view of the round right now. Numbers are rounded.",
  type: 'object',
  properties: {
    state: {
      enum: ['connecting', 'menu', 'countdown', 'playing', 'over', 'unavailable'],
      description:
        'connecting: waiting for the host; menu: the host is setting up; countdown, playing, over: the round; unavailable: see note.',
    },
    note: { type: 'string', description: "Why the game can't be played, or what you are waiting for." },
    t: num('Seconds into the round.', 0, 100000),
    timer: num('Countdown: seconds to go. Over: seconds to the next round.', 0, 60),
    round: int('Round number in this match.', 0, 1000000),
    you: {
      type: ['object', 'null'],
      description: 'Your car (its number), your seat (driver) and team, and whether your car is still in.',
    },
    score: { type: 'object', description: 'Points and rounds won, by team.' },
    cars: { type: 'array', items: carView, description: 'Every car.' },
    drops: {
      type: 'array',
      description:
        'Supply drops on the ground: their id, kind (fuel, tyre, bumper, glass), where, how far and which way.',
    },
    car: {
      type: 'object',
      description: "Your car's systems: fuel, engine, fire, leak, tyres, axles, bumpers, radar, windshield.",
    },
    driver: {
      type: 'object',
      description:
        "Speed in km/h, nitro, the ground under you, around: free metres to the nearest wall or post in eight directions (up to 40), and gun: your hood gun's heat (1 = overheated), whether it is cooling down and whether it fires.",
    },
    town: {
      type: ['object', 'null'],
      description: 'Once per town: its edge, streets and named regions, any start slots and ramps.',
    },
  },
};

// ---- the session ----

interface Detail {
  [k: string]: unknown;
}
type Target = { car: number } | { x: number; z: number };
interface Act {
  throttle: number;
  steer: number;
  toward: Target | null;
  handbrake: boolean;
  boost: boolean;
}
const IDLE: Act = {
  throttle: 0,
  steer: 0,
  toward: null,
  handbrake: false,
  boost: false,
};

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;
const deg = (a: number): number => Math.round((a * 180) / Math.PI);
const compass = (yaw: number): number => ((Math.round(180 - (yaw * 180) / Math.PI) % 360) + 360) % 360;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export class PlaySession {
  private readonly net: Connection;
  private blocks: Blocks;
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly onMessage: (from: number, type: number, r: Reader) => void;
  private readonly onLeader: () => void;
  private error = '';
  private stopped = false;
  private hello = false;
  private hostOk = true;
  private state = 'connecting';
  private mapSeed = 0;
  private roundNo = 0;
  private cars: { team: number; kit: string }[] = [];
  private crew: SeatTaker[][] = [];
  private snap: Snapshot | null = null;
  private snapAt = 0;
  private readonly details = new Map<number, Detail>();
  private points: number[] = [];
  private wins: number[] = [];
  private winner = -1;
  private readonly drops = new Map<number, { type: string; x: number; z: number }>();
  private readonly down = new Set<number>();
  private mine: { car: number; seat: number } | null = null;
  private held: Act = { ...IDLE };
  private holdUntil = 0;
  private roundStart = 0;
  private rev = '';
  private loaded = '';
  private townKey = '';
  private townData: { layout: Layout; obstacles: Obstacle[] } | null = null;
  private townSent = '';
  private events: Record<string, unknown>[] = [];

  constructor(net: Connection, data?: Partial<Blocks>) {
    this.net = net;
    this.blocks = { ...BUNDLED, ...data };
    this.onMessage = (from, type, r) => {
      if (from === this.net.leaderId) this.message(type, r);
    };
    this.onLeader = () => this.ask({ a: 'sync' });
    net.on('message', this.onMessage).on('leader', this.onLeader).on('open', this.onLeader);
    this.timer = setInterval(() => this.tick(), 1000 / CONTROLS_PER_SECOND);
    if (net.connected) this.ask({ a: 'sync' }); // the host sends everything again
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.timer);
    this.net.off('message', this.onMessage).off('leader', this.onLeader).off('open', this.onLeader);
  }

  /** What a seat is called ("P3"), as every screen calls it, so the crews agree with join, observe and watch: counted, never by a name the platform knows it by. */
  private seatName(p: number): string {
    return seatLabel(p) || 'P?';
  }

  private ask(what: Record<string, unknown>): void {
    if (!this.stopped && this.net.connected && this.net.leaderId && this.net.leaderId !== this.net.id)
      this.net.send(LEADER, MSG.ask, JSON.stringify({ i: 0, ...what }));
  }

  private event(e: Record<string, unknown>): void {
    this.events.push({ t: this.clock(), ...e });
    if (this.events.length > 200) this.events.splice(0, this.events.length - 200);
  }

  private clock(): number {
    return this.roundStart ? r1(Math.max(0, (this.net.now() - this.roundStart) / 1000)) : 0;
  }

  // ---- the host's messages ----

  private message(type: number, r: Reader): void {
    if (r.left() > (MAX_BYTES[type] ?? 0)) return;
    if (!this.hostOk && type !== MSG.hello) return; // a host of another version is ignored until it says hello in this one
    switch (type) {
      case MSG.snap: {
        const s = readSnapshot(r);
        if (!s || !Number.isFinite(s.time) || Math.abs(s.time - this.net.now()) > SNAP_SKEW_MS) return;
        if (s.state !== this.snap?.state && RUNNING.has(s.state)) {
          if (s.state === 'playing') this.roundStart = s.time;
          this.event({ type: 'state', state: s.state });
        }
        this.snap = s;
        this.snapAt = performance.now();
        if (RUNNING.has(s.state)) this.state = s.state;
        return;
      }
      case MSG.fx:
        for (const e of readEffects(r)) this.effect(e);
        return;
      case MSG.detail: {
        const d = asObject(parseJson(r.text()));
        const i = asInt(d['i'], 0, 7, -1);
        if (i >= 0) {
          this.details.set(i, d);
        }
        return;
      }
      case MSG.crew:
        this.setCrew(parseJson(r.text()));
        return;
      case MSG.flow: {
        const o = asObject(parseJson(r.text()));
        this.points = (Array.isArray(o['points']) ? o['points'] : []).map((v) => asNumber(v, 0, 1e7, 0));
        this.wins = (Array.isArray(o['teamScores']) ? o['teamScores'] : []).map((v) => asInt(v, 0, 1e4, 0));
        const w = asInt(o['winnerTeam'], -1, 7, -1);
        if (w !== this.winner && w >= 0) this.event({ type: 'won', team: this.teamName(w) });
        this.winner = w;
        if (o['state'] === 'menu') this.toMenu();
        return;
      }
      case MSG.round: {
        const o = asObject(parseJson(r.text()));
        this.roundNo = asInt(o['round'], 0, 1e6, 0);
        this.mapSeed = asInt(o['mapSeed'], 1, 99999, 1);
        this.rev = typeof o['rev'] === 'string' ? o['rev'].slice(0, 64) : '';
        this.loadRevision(this.rev);
        this.cars = (Array.isArray(o['cars']) ? o['cars'] : [])
          .slice(0, 8)
          .map(asObject)
          .map((c) => ({
            team: asInt(c['team'], 0, 7, 0),
            kit: typeof c['kit'] === 'string' ? c['kit'] : 'stock',
          }));
        this.drops.clear();
        this.down.clear();
        for (const e of Array.isArray(o['down']) ? o['down'].slice(0, 4096) : [])
          if (Array.isArray(e)) this.down.add(asInt(e[0], 0, 65535, 0));
        // supply drops already on the ground: [id, kind, x, z]
        for (const e of Array.isArray(o['drops']) ? o['drops'].slice(0, 12) : []) {
          const [id, kind, x, z] = Array.isArray(e) ? e : [];
          if (
            Number.isInteger(id) &&
            (kind === 'fuel' || kind === 'tyre' || kind === 'bumper' || kind === 'glass')
          )
            this.drops.set(id as number, {
              type: kind,
              x: asNumber(x, -400, 400, 0),
              z: asNumber(z, -400, 400, 0),
            });
        }
        this.details.clear();
        this.snap = null;
        this.state = 'countdown';
        this.roundStart = 0;
        this.event({ type: 'round', round: this.roundNo, cars: this.cars.length });
        this.setCrew(o['crew']);
        return;
      }
      case MSG.hello:
      case MSG.setup: {
        const o = asObject(parseJson(r.text()));
        if (type === MSG.hello) {
          this.hello = true;
          this.hostOk = asInt(o['protocol'], 0, 999, 0) === PROTOCOL;
          if (!this.hostOk) {
            this.error = 'The host runs another version of derby01.';
            return;
          }
          this.error = '';
          if (o['state'] === 'menu') this.toMenu();
        }
        const setup = type === MSG.hello ? asObject(o['setup']) : o;
        this.mapSeed = asInt(setup['mapSeed'], 1, 99999, this.mapSeed || 1);
        if (this.state === 'connecting') this.state = 'menu';
        return;
      }
    }
  }

  private toMenu(): void {
    this.state = 'menu';
    this.snap = null;
    this.mine = null;
  }

  private setCrew(raw: unknown): void {
    const rows = Array.isArray(raw) ? raw : [];
    this.crew = this.cars.map((_, ci) =>
      [0, 1, 2].map((si) => asSeatTaker((Array.isArray(rows[ci]) ? rows[ci] : [])[si])),
    );
    let found: { car: number; seat: number } | null = null;
    for (const [ci, row] of this.crew.entries())
      for (const [si, t] of row.entries())
        if (typeof t === 'object' && t.p === this.net.id && t.i === 0) found = { car: ci, seat: si };
    const was = this.mine;
    this.mine = found;
    if (found && (!was || was.car !== found.car || was.seat !== found.seat)) {
      this.event({ type: 'seat', car: found.car, seat: SEATS[found.seat] });
    }
  }

  private effect(e: Effect): void {
    const me = this.mine?.car;
    switch (e.fx) {
      case 'crash':
        if (me !== undefined && (e.a === me || e.b === me) && e.strength > 3)
          this.event({ type: 'crash', with: e.a === me ? e.b : e.a, strength: r1(e.strength) });
        return;
      case 'wreck':
        this.event({ type: 'wreck', car: e.car, by: e.by, cause: e.cause });
        return;
      case 'hitMark':
        if (me === e.car && this.mine?.seat === e.seat) this.event({ type: 'hit' });
        return;
      case 'award':
        this.event({
          type: 'points',
          car: e.car,
          team: this.teamName(this.cars[e.car]?.team ?? -1),
          points: Math.round(e.points),
          why: e.label,
        });
        return;
      case 'feedRadar':
        this.event({ type: 'radar', by: e.by, car: e.car, points: Math.round(e.points) });
        return;
      case 'feedBurn':
        this.event({ type: 'burn', car: e.car, seconds: r1(e.seconds), points: Math.round(e.points) });
        return;
      case 'note':
        if (me === e.car && NOTES[e.note]) this.event({ type: 'note', text: NOTES[e.note] });
        return;
      case 'breakProp':
        this.down.add(e.index);
        if (e.car !== null) this.event({ type: 'knocked', by: e.car });
        return;
      case 'placeDrop':
        this.drops.set(e.id, { type: e.type, x: e.x, z: e.z });
        this.event({ type: 'drop', id: e.id, kind: e.type, x: r1(e.x), z: r1(e.z) });
        return;
      case 'takeDrop':
        if (this.drops.delete(e.id)) this.event({ type: 'taken', id: e.id });
        return;
      case 'radarMark':
        if (me === e.by) this.event({ type: 'radar', by: e.by });
        return;
      case 'burnEnd':
        if (me === e.car) this.event({ type: e.kept ? 'burn banked' : 'burn lost' });
        return;
      case 'radarHit':
        if (me === e.car) this.event({ type: 'radar hit' });
        return;
      default:
        return;
    }
  }

  private teamName(t: number): string | null {
    return this.blocks.teams.teams[t]?.name ?? null;
  }

  // ---- where things are now ----

  /** A car from the latest snapshot, moved on by how old the snapshot is. */
  private carNow(i: number): (CarSnap & { yawNow: number }) | null {
    const c = this.snap?.cars[i];
    if (!c) return null;
    const age = Math.min(0.25, (performance.now() - this.snapAt) / 1000);
    return { ...c, x: c.x + c.vx * age, z: c.z + c.vz * age, yawNow: c.yaw + c.yawRate * age };
  }

  private targetPoint(t: Target): [number, number] | null {
    if ('car' in t) {
      const c = this.carNow(t.car);
      return c ? [c.x, c.z] : null;
    }
    return [t.x, t.z];
  }

  /** The town this round is played in, built as every screen builds it: data/town.json, or the generator's for the map number and cars. */
  private townNow(): { layout: Layout; obstacles: Obstacle[] } | null {
    if (!this.cars.length) return null;
    const own = this.blocks.rounds.map === 'town',
      key = `${this.rev}:${own ? 'town' : `${this.mapSeed}:${this.cars.length}`}`;
    if (key !== this.townKey) {
      this.townKey = key;
      const r = { ...RECIPE, ...this.blocks.generator };
      const raw = own
        ? this.blocks.town
        : fromPlan(generateLayout(this.mapSeed, this.cars.length, r), this.cars.length, r.pieces);
      const layout = expand(raw, this.blocks.prefabs.prefabs);
      this.townData = { layout, obstacles: colliders(layout, this.blocks.pieces.pieces) };
    }
    return this.townData;
  }

  /** Loads the blocks of the revision a round names, through the connection, the way every screen does. */
  private loadRevision(rev: string): void {
    const net = this.net as Connection & { data?: (file: string, rev?: string) => Promise<unknown> };
    if (rev === this.loaded) return;
    if (!rev) {
      this.loaded = '';
      this.blocks = { ...BUNDLED };
      this.townKey = '';
      return;
    } // the game's own data, as built
    if (typeof net.data !== 'function') return;
    this.loaded = rev;
    const ids = ['town', 'pieces', 'prefabs', 'kits', 'car', 'guns', 'teams', 'rounds', 'generator'] as const;
    Promise.all(ids.map((id) => net.data!(`${id}.json`, rev)))
      .then((list) => {
        if (this.loaded !== rev) return;
        this.blocks = { ...this.blocks, ...Object.fromEntries(ids.map((id, k) => [id, list[k]])) } as Blocks;
        this.townKey = '';
      })
      .catch(() => {
        if (this.loaded === rev) this.loaded = '';
      });
  }

  // ---- the control loop: 30 times a second, like a player's screen ----

  private tick(): void {
    if (this.stopped) return;
    const now = performance.now();
    if (this.holdUntil && now > this.holdUntil) {
      this.held = {
        ...this.held,
        throttle: 0,
        steer: 0,
        toward: null,
        handbrake: false,
        boost: false,
      };
      this.holdUntil = 0;
    }
    const mine = this.mine;
    if (!mine || !RUNNING.has(this.state) || this.error) return;
    const me = this.carNow(mine.car);
    const c: Controls = { ...NO_CONTROLS };
    if (mine.seat === 0) {
      c.throttle = this.held.throttle;
      c.steer = this.held.steer;
      if (this.held.toward && me) {
        const p = this.targetPoint(this.held.toward);
        if (p) {
          const b = bearing(me.x, me.z, me.yawNow, p[0], p[1]);
          c.steer = clamp(b / 0.5, -1, 1) * (this.held.throttle < 0 ? -1 : 1);
        }
      }
      c.handbrake = this.held.handbrake;
      c.boost = this.held.boost;
    }
    this.net.stream(LEADER, MSG.ctrl, writeControls(this.net.begin(), [[0, c]]));
  }

  // ---- what the agent does ----

  act(raw: unknown): { ok: true } | { ok: false; error: string } {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      return { ok: false, error: 'an action is an object, like {"throttle": 1}' };
    const a = raw as Record<string, unknown>;
    const known = Object.keys(action.properties);
    const unknown = Object.keys(a).filter((k) => !known.includes(k));
    if (unknown.length) return { ok: false, error: `no such field: ${unknown.join(', ')}` };
    const n = (k: string, lo: number, hi: number): number | undefined => {
      const v = a[k];
      return v === undefined
        ? undefined
        : typeof v === 'number' && Number.isFinite(v)
          ? clamp(v, lo, hi)
          : NaN;
    };
    const b = (k: string): boolean | undefined => (a[k] === undefined ? undefined : a[k] === true);
    const target = (k: string): Target | null | undefined | 'bad' => {
      const v = a[k];
      if (v === undefined) return undefined;
      if (v === null) return null;
      const o = asObject(v);
      if (typeof o['car'] === 'number')
        return Number.isInteger(o['car']) && o['car'] >= 0 && o['car'] < 8 ? { car: o['car'] } : 'bad';
      if (typeof o['x'] === 'number' && typeof o['z'] === 'number')
        return { x: clamp(o['x'], -400, 400), z: clamp(o['z'], -400, 400) };
      return 'bad';
    };
    const throttle = n('throttle', -1, 1),
      steer = n('steer', -1, 1),
      forMs = n('for_ms', 0, 10000);
    if (Number.isNaN(throttle) || Number.isNaN(steer) || Number.isNaN(forMs))
      return { ok: false, error: 'throttle, steer and for_ms are numbers' };
    const toward = target('toward');
    if (toward === 'bad') return { ok: false, error: 'a target is {"car": n} or {"x": …, "z": …}' };
    // well formed: now, is there a car to drive?
    const driving = Object.keys(a).find((k) => k !== 'for_ms');
    if (driving && this.mine?.seat !== 0)
      return { ok: false, error: `you have no car to drive yet: ${driving} can wait` };
    // an action replaces what was held; fields not given let go
    this.held = {
      throttle: throttle ?? 0,
      steer: steer ?? 0,
      toward: toward ?? null,
      handbrake: b('handbrake') ?? false,
      boost: b('boost') ?? false,
    };
    this.holdUntil = forMs !== undefined ? performance.now() + forMs : 0;
    return { ok: true };
  }

  // ---- what the agent sees ----

  observe(): Record<string, unknown> {
    if (this.net.isLeader())
      return {
        state: 'unavailable',
        note: 'No screen hosts this room: a person must open derby01 in the room first.',
      };
    if (this.error) return { state: 'unavailable', note: this.error };
    if (!this.hello && this.state === 'connecting')
      return { state: 'connecting', note: 'Waiting for the host.' };
    const view: Record<string, unknown> = { state: this.state };
    if (this.state === 'menu') {
      view['note'] = 'The host is on the setup screen: the round starts when they press Start.';
      return view;
    }
    const s = this.snap,
      mine = this.mine,
      me = mine ? this.carNow(mine.car) : null;
    view['t'] = this.clock();
    view['timer'] = r1(s?.timer ?? 0);
    view['round'] = this.roundNo;
    view['you'] = mine
      ? {
          car: mine.car,
          seat: SEATS[mine.seat],
          team: this.teamName(this.cars[mine.car]?.team ?? -1),
          alive: me?.alive ?? true,
        }
      : null;
    if (!mine) view['note'] = 'Every seat is taken by a person: you are watching.';
    const teamsInPlay = [...new Set(this.cars.map((c) => c.team))];
    view['score'] = Object.fromEntries(
      teamsInPlay.map((t) => [
        this.teamName(t) ?? String(t),
        { points: Math.round(this.points[t] ?? 0), wins: this.wins[t] ?? 0 },
      ]),
    );
    const kitName = (id: string): string => this.blocks.kits.kits.find((k) => k.id === id)?.name ?? id;
    view['cars'] = this.cars.map((cfg, i) => {
      const c = this.carNow(i);
      if (!c) return { car: i, team: this.teamName(cfg.team), kit: kitName(cfg.kit) };
      return {
        car: i,
        team: this.teamName(cfg.team),
        kit: kitName(cfg.kit),
        x: r1(c.x),
        z: r1(c.z),
        heading: compass(c.yawNow),
        speed: r1(Math.hypot(c.vx, c.vz)),
        hp: Math.round(c.hp),
        alive: c.alive,
        nitro: r2(c.boostFuel),
        guns: c.guns.map((g) => ({
          heading: compass(g.yaw),
          heat: r2(g.heat),
          jam: g.jam,
          firing: g.firing,
        })),
        crew: (this.crew[i] ?? []).map((t) =>
          t === 'bot'
            ? 'cpu'
            : t === 'empty'
              ? null
              : t.p === this.net.id
                ? 'you'
                : playerName(this.seatName(t.p), t.i),
        ),
        ...(me && i !== mine?.car
          ? {
              dist: r1(Math.hypot(c.x - me.x, c.z - me.z)),
              bearing: deg(bearing(me.x, me.z, me.yawNow, c.x, c.z)),
            }
          : {}),
      };
    });
    view['drops'] = [...this.drops].map(([id, d]) => ({
      id,
      kind: d.type,
      x: r1(d.x),
      z: r1(d.z),
      ...(me
        ? {
            dist: r1(Math.hypot(d.x - me.x, d.z - me.z)),
            bearing: deg(bearing(me.x, me.z, me.yawNow, d.x, d.z)),
          }
        : {}),
    }));
    if (mine && me) {
      view['car'] = this.systems(mine.car);
      if (mine.seat === 0) view['driver'] = this.driverView(me);
    }
    const t = this.townNow();
    if (t && this.townSent !== this.townKey) {
      this.townSent = this.townKey;
      view['town'] = this.townView(t.layout);
    }
    return view;
  }

  private systems(i: number): Record<string, unknown> | null {
    const d = this.details.get(i);
    if (!d) return null;
    const s = asObject(d['sys']),
      bumpers = Array.isArray(d['bumpers']) ? d['bumpers'] : [];
    const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
    const tires = list(s['tires']),
      hp = list(s['tireHp']),
      off = list(s['wheelOff']);
    const radar = asObject(d['radar']),
      crack = asObject(d['crack']);
    return {
      fuel: Math.round(Number(s['fuel']) || 0),
      engine: Math.round(Number(s['engine']) || 0),
      fire: Number(s['fire']) || 0,
      leak: s['leak'] === true,
      tyres: tires.map((ok, k) => (off[k] === true ? 'off' : ok ? Math.round(Number(hp[k]) || 0) : 'flat')),
      axles: list(s['axles']).map((ok) => (ok ? 'ok' : 'broken')),
      bumpers: Object.fromEntries(
        (['front', 'rear', 'left', 'right'] as const).map((n, k) => {
          let on = 0;
          const mask = Number(asObject(bumpers[k])['on']) || 0;
          for (let b = 0; b < BUMPER_PIECES[n]; b++) if (mask & (1 << b)) on++;
          return [n, `${on}/${BUMPER_PIECES[n]}`];
        }),
      ),
      radar:
        radar['off'] === true
          ? 'off'
          : Math.round(((Number(radar['hp']) || 0) / this.blocks.car.radar.hp) * 100),
      windshield: Math.round(Math.min(1, Number(crack['level']) || 0) * 100),
      maxHp: Math.round(Number(s['maxHp']) || 0),
    };
  }

  private driverView(me: CarSnap & { yawNow: number }): Record<string, unknown> {
    const t = this.townNow();
    const out: Record<string, unknown> = {
      kmh: Math.round(Math.hypot(me.vx, me.vz) * 3.6),
      nitro: r2(me.boostFuel),
      boosting: me.boosting,
      handbrake: me.handbrake,
      burn: me.burnOn ? r1(me.burnT) : 0,
      gun: me.guns[0]
        ? { heat: r2(me.guns[0].heat), overheated: me.guns[0].overheat, firing: me.guns[0].firing }
        : null,
    };
    if (!t) {
      out['around'] = null;
      return out;
    }
    const ground = [...(t.layout.ground ?? [])].reverse().find((g) => insidePoly(me.x, me.z, g.poly));
    out['ground'] = ground?.surface ?? 'grass';
    const around: Record<string, number> = {};
    for (const [name, a] of FEELERS) {
      const yaw = me.yawNow - (a * Math.PI) / 180; // positive bearings are to the right, which is a smaller yaw
      const dx = Math.sin(yaw),
        dz = Math.cos(yaw);
      let d = rayEdge(me.x, me.z, dx, dz, t.layout.bounds.poly);
      t.obstacles.forEach((o, i) => {
        if (o.index >= 0 && this.down.has(i)) return;
        if (Math.abs(o.x - me.x) > FEEL_MAX + 40 || Math.abs(o.z - me.z) > FEEL_MAX + 40) return;
        d = Math.min(
          d,
          o.kind === 'circle'
            ? rayCircle(me.x, me.z, dx, dz, o.x, o.z, o.r)
            : rayBox(me.x, me.z, dx, dz, o.x, o.z, o.yaw, o.hw, o.hl),
        );
      });
      // from the car's own skin, not its middle
      const r = (a * Math.PI) / 180,
        skin = Math.abs(2.5 * Math.cos(r)) + Math.abs(0.97 * Math.sin(r));
      around[name] = r1(clamp(d - skin, 0, FEEL_MAX));
    }
    out['around'] = around;
    return out;
  }

  private townView(t: Layout): Record<string, unknown> {
    const p = (q: [number, number]): [number, number] => [Math.round(q[0]), Math.round(q[1])];
    const ramps = new Set(
      this.blocks.pieces.pieces.filter((q) => q.components.some((c) => c.type === 'ramp')).map((q) => q.id),
    );
    return {
      id: t.id,
      edge: t.bounds.poly.map(p),
      streets: (t.roads ?? []).map((r) => ({ line: r.line.map(p), ...(r.ring ? { ring: true } : {}) })),
      regions: (t.regions ?? []).map((r) => ({
        name: r.name,
        kind: r.kind,
        middle: p([
          r.poly.reduce((s, q) => s + q[0], 0) / r.poly.length,
          r.poly.reduce((s, q) => s + q[1], 0) / r.poly.length,
        ]),
      })),
      ...(t.spawns
        ? { grid: t.spawns.map((s) => ({ x: Math.round(s.x), z: Math.round(s.z), heading: compass(s.yaw) })) }
        : {}),
      ramps: (t.pieces ?? [])
        .filter((q) => ramps.has(q.piece))
        .map((q) => ({ x: Math.round(q.x), z: Math.round(q.z), heading: compass(q.yaw ?? 0) })),
    };
  }

  takeEvents(): Record<string, unknown>[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}

/** The agent's seat, from the platform. Players are counted by their seats: the adapter reads no names. */
interface Me {
  name: string;
  seat?: number;
}

export interface PlayAdapter {
  about: string;
  observation: object;
  action: object;
  start(
    net: Connection,
    me: Me,
    data?: Partial<Blocks>,
  ): {
    observe(): unknown;
    act(action: unknown): { ok: true } | { ok: false; error: string };
    events(): unknown[];
    stop(): void;
  };
}

const adapter: PlayAdapter = {
  about,
  observation,
  action,
  start(net, _me, data) {
    const s = new PlaySession(net, data);
    return {
      observe: () => s.observe(),
      act: (a) => s.act(a),
      events: () => s.takeEvents(),
      stop: () => s.stop(),
    };
  },
};
export default adapter;
