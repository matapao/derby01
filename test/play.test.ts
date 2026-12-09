// The play adapter, fed the messages a real host sent (recorded by test/live/play-live.ts): what it
// sees, what it sends back, and how fast it is allowed to do things. Its controls are decoded with
// src/net's own readControls, and every recorded effect batch must read to its last byte.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Reader, Writer } from '../vendor/spaces-net/net.js';
import { MSG, PROTOCOL } from '../src/net/protocol.ts';
import {
  NO_CONTROLS,
  readControls,
  readSnapshot,
  writeControls,
  writeSnapshot,
} from '../src/net/snapshot.ts';
import { readEffects } from '../src/agent/fx.ts';
import adapter, { PlaySession, type Blocks } from '../src/agent/play.ts';

const FIX = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures/messages.json'), 'utf8')) as {
  seat: number;
  messages: { t: number; from: number; type: number; reliable: boolean; b64: string }[];
};
const bytes = (b64: string): Uint8Array => new Uint8Array(Buffer.from(b64, 'base64'));
const HOST_SEAT = FIX.messages[0]!.from;

/** Just enough of a net module connection: listeners, a clock, and a log of what is sent. */
class FakeNet {
  id = FIX.seat;
  leaderId = HOST_SEAT;
  name = 'Player';
  local = false;
  connected = true;
  rtt = 0;
  jitter = 0;
  peers = new Map<number, string>([[HOST_SEAT, 'Player One']]);
  clock = 0;
  sent: { to: number; type: number; bytes: Uint8Array; unreliable: boolean }[] = [];
  private fns = new Map<string, Set<(...a: unknown[]) => void>>();
  private w = new Writer(256);
  isLeader(): boolean {
    return this.leaderId === this.id;
  }
  now(): number {
    return this.clock;
  }
  begin(): Writer {
    return this.w.reset();
  }
  send(to: number, type: number, data: Writer | string): void {
    this.out(to, type, data, false);
  }
  stream(to: number, type: number, data: Writer | string): void {
    this.out(to, type, data, true);
  }
  private out(to: number, type: number, data: Writer | string, unreliable: boolean): void {
    this.sent.push({
      to,
      type,
      unreliable,
      bytes: typeof data === 'string' ? new TextEncoder().encode(data) : data.view().slice(),
    });
  }
  on(name: string, fn: (...a: unknown[]) => void): this {
    (this.fns.get(name) ?? this.fns.set(name, new Set()).get(name)!).add(fn);
    return this;
  }
  off(name: string, fn: (...a: unknown[]) => void): this {
    this.fns.get(name)?.delete(fn);
    return this;
  }
  deliver(from: number, type: number, b: Uint8Array): void {
    for (const fn of this.fns.get('message') ?? []) fn(from, type, new Reader().set(b, 0, b.length), true);
  }
  asks(): Record<string, unknown>[] {
    return this.sent
      .filter((m) => m.type === MSG.ask)
      .map((m) => JSON.parse(new TextDecoder().decode(m.bytes)));
  }
}

/**
 * The recording comes from a host that still had gun seats: after this time it moved the agent out of the driver's seat
 * into one of those, which a car no longer has (the crew's first entry is the driver; the rest are ignored).
 */
const DRIVING = 6800;

/** Plays the recording into a session: each snapshot's own time becomes the clock. */
function replay(net: FakeNet, upTo = Infinity): void {
  for (const m of FIX.messages) {
    if (m.t > upTo) break;
    const b = bytes(m.b64);
    if (m.type === MSG.snap) net.clock = new DataView(b.buffer, b.byteOffset + 1, 8).getFloat64(0, true);
    net.deliver(m.from, m.type, b);
  }
}

// a clock the test moves, for the adapter's own pacing; every session is stopped after its test
let now = 0;
const real = performance.now.bind(performance);
const running: { stop(): void }[] = [];
const session = (net: FakeNet, data?: Partial<Blocks>): PlaySession => {
  const s = new PlaySession(net as never, data);
  running.push(s);
  return s;
};
beforeEach(() => {
  now = 1e6;
  (performance as { now: () => number }).now = () => now;
});
afterEach(() => {
  (performance as { now: () => number }).now = real;
  for (const s of running.splice(0)) s.stop();
});
const tick = (s: PlaySession, ms: number): void => {
  for (let t = 0; t < ms; t += 33) {
    now += 33;
    (s as unknown as { tick(): void }).tick();
  }
};

test('the recording has a whole round in it', () => {
  const types = new Set(FIX.messages.map((m) => m.type));
  for (const t of [MSG.hello, MSG.round, MSG.crew, MSG.flow, MSG.detail, MSG.fx, MSG.snap])
    assert.ok(types.has(t), `message ${t}`);
});

test("the wire keeps its reserved slots: a real host's snapshots read and write back the same size", () => {
  let snaps = 0;
  for (const m of FIX.messages) {
    if (m.type !== MSG.snap) continue;
    const b = bytes(m.b64),
      read = readSnapshot(new Reader().set(b, 0, b.length));
    assert.ok(read, 'a recorded snapshot reads');
    const again = writeSnapshot(new Writer(256), read).view().slice();
    assert.equal(again.length, b.length, 'the same layout: the hood gun, then the reserved gun slot');
    const back = readSnapshot(new Reader().set(again, 0, again.length))!;
    for (const [i, c] of back.cars.entries()) {
      assert.ok(Math.abs(c.gun.heat - read.cars[i]!.gun.heat) < 0.01);
      assert.equal(c.gun.firing, read.cars[i]!.gun.firing);
    }
    snaps++;
  }
  assert.ok(snaps > 0);
  // a player's controls: the driving, then the flags' reserved bits and five reserved 16-bit fields, all zero
  const w = writeControls(new Writer(64), [[0, { ...NO_CONTROLS, throttle: 1, handbrake: true }]]),
    b = w.view().slice();
  assert.equal(b.length, 1 + 1 + 2 + 1 + 10);
  assert.equal(b[4], 1, 'only the handbrake bit is set');
  assert.deepEqual([...b.slice(5)], new Array(10).fill(0));
  const list = readControls(new Reader().set(b, 0, b.length))!;
  assert.deepEqual(list, [[0, { throttle: 1, steer: 0, handbrake: true, boost: false }]]);
});

test('every effect batch the host sent reads to its last byte', () => {
  let batches = 0,
    effects = 0;
  for (const m of FIX.messages.filter((x) => x.type === MSG.fx)) {
    const b = bytes(m.b64),
      r = new Reader().set(b, 0, b.length);
    effects += readEffects(r, 4096).length;
    assert.equal(r.overrun, false);
    assert.equal(
      r.left(),
      0,
      `a batch of ${b.length} bytes was not read to its end: src/agent/fx.ts and src/net/codecs.ts disagree`,
    );
    batches++;
  }
  assert.ok(batches > 0 && effects > 0, `${batches} batches, ${effects} effects worth keeping`);
});

test('it sees its car, every car, the score and its own car', () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net, DRIVING);
  const o = s.observe() as any;
  assert.ok(['countdown', 'playing', 'over'].includes(o.state), o.state);
  assert.equal(typeof o.you.car, 'number');
  assert.equal(typeof o.you.team, 'string');
  assert.ok(o.cars.length >= 2 && o.cars.length <= 8);
  for (const c of o.cars) {
    assert.ok(
      Math.abs(c.x) <= 400 &&
        Math.abs(c.z) <= 400 &&
        c.heading >= 0 &&
        c.heading < 360 &&
        c.hp >= 0 &&
        c.hp <= 100,
      JSON.stringify(c),
    );
    assert.deepEqual(Object.keys(c.gun).sort(), ['firing', 'heading', 'heat', 'jam']);
    assert.ok(c.driver === null || typeof c.driver === 'string', JSON.stringify(c.driver));
  }
  assert.deepEqual(
    o.cars.flatMap((c: any) => (c.driver === 'you' ? [c.car] : [])),
    [o.you.car],
    'you drive one car: yours',
  );
  assert.equal(typeof o.driver.gun.heat, 'number');
  assert.ok(Object.keys(o.score).length === o.cars.length);
  assert.equal(typeof o.car.fuel, 'number');
  assert.ok(JSON.stringify(o).length < 6000, 'compact');
});

test("an older host's gun seats are not driving: the crew's first entry is", () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net); // the recording ends with the agent in an old gun seat
  const o = s.observe() as any;
  assert.equal(o.you, null);
  assert.match(o.note, /watching/);
  assert.equal(o.cars.filter((c: any) => c.driver === 'you').length, 0);
  assert.equal(o.driver, undefined);
  assert.match((s.act({ throttle: 1 }) as any).error, /no car to drive yet/);
});

test('events say what happened, and are given once', () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net, DRIVING);
  const ev = s.takeEvents() as any[];
  assert.ok(ev.some((e) => e.type === 'round'));
  assert.ok(ev.some((e) => e.type === 'seat'));
  assert.equal((s.takeEvents() as unknown[]).length, 0);
});

test("a driver's action becomes the controls the host reads", () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net, DRIVING);
  assert.equal(typeof (s.observe() as any).you.car, 'number');
  assert.deepEqual(s.act({ throttle: 1, steer: -0.5, boost: true }), { ok: true });
  net.sent = [];
  tick(s, 100);
  const frames = net.sent.filter((m) => m.type === MSG.ctrl);
  assert.ok(frames.length >= 2 && frames.every((m) => m.unreliable && m.to === 255));
  const r = new Reader().set(frames[0]!.bytes, 0, frames[0]!.bytes.length),
    list = readControls(r)!;
  assert.equal(list.length, 1);
  assert.equal(list[0]![0], 0);
  assert.equal(list[0]![1].throttle, 1);
  assert.ok(Math.abs(list[0]![1].steer + 0.5) < 0.01);
  assert.equal(list[0]![1].boost, true);
  // for_ms lets go
  s.act({ throttle: 1, for_ms: 200 });
  tick(s, 300);
  const last = net.sent.filter((m) => m.type === MSG.ctrl).at(-1)!;
  assert.equal(readControls(new Reader().set(last.bytes, 0, last.bytes.length))![0]![1].throttle, 0);
});

test("actions that don't fit are refused with a reason", () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net, DRIVING);
  assert.match((s.act({ jump: true }) as any).error, /no such field/);
  assert.match((s.act({ throttle: 'fast' }) as any).error, /numbers/);
  assert.match((s.act({ fire: true }) as any).error, /no such field: fire/);
  assert.match((s.act({ seat: 'hood' }) as any).error, /no such field: seat/);
  assert.match((s.act({ toward: { car: 'x' } }) as any).error, /a target is/);
  (s as any).mine = null; // no car yet
  assert.match((s.act({ throttle: 1 }) as any).error, /no car to drive yet/);
});

test('it never asks the host for a seat or to unjam: the gun fires by itself', () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net, DRIVING);
  net.sent = [];
  s.act({ throttle: 1, steer: 0.3 });
  tick(s, 2000);
  assert.deepEqual(
    net.asks().filter((a) => a['a'] !== 'sync'),
    [],
  );
});

test('a host of another version, and messages too big, are ignored', () => {
  // the same round from a host one version on: its hello says so, and nothing after it is read
  const net = new FakeNet(),
    s = session(net);
  for (const m of FIX.messages) {
    let b = bytes(m.b64);
    if (m.type === MSG.hello)
      b = new TextEncoder().encode(
        JSON.stringify({ ...JSON.parse(new TextDecoder().decode(b)), protocol: PROTOCOL + 1 }),
      );
    net.deliver(m.from, m.type, b);
  }
  assert.equal((s.observe() as any).state, 'unavailable');
  assert.match((s.observe() as any).note, /another version/);
  assert.equal((s.observe() as any).cars, undefined, 'nothing of its round is shown');
  const t = new FakeNet(),
    u = session(t);
  t.deliver(HOST_SEAT, MSG.crew, new Uint8Array(5000));
  assert.equal((u.observe() as any).state, 'connecting');
});

test('the adapter describes itself as the contract asks', () => {
  assert.ok(adapter.about.split(/\s+/).length <= 150);
  assert.equal((adapter.action as any).type, 'object');
  assert.equal((adapter.observation as any).type, 'object');
  const net = new FakeNet(),
    play = adapter.start(net as never, { name: 'test' });
  running.push(play);
  replay(net);
  assert.equal(typeof play.observe(), 'object');
  assert.ok(Array.isArray(play.events()));
});
