// The play adapter, fed the messages a real host sent (recorded by test/live/play-live.ts): what it
// sees, what it sends back, and how fast it is allowed to do things. Its controls are decoded with
// src/net's own readControls, and every recorded effect batch must read to its last byte.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Reader, Writer } from '../vendor/spaces-net/net.js';
import { MSG, PROTOCOL } from '../src/net/protocol.ts';
import { readControls } from '../src/net/snapshot.ts';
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

test('it sees its seat, every car, the score and its own car', () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net);
  const o = s.observe() as any;
  assert.ok(['countdown', 'playing', 'over'].includes(o.state), o.state);
  assert.equal(typeof o.you.car, 'number');
  assert.ok(['driver', 'hood', 'trunk'].includes(o.you.seat));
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
    assert.equal(c.guns.length, 2);
    assert.equal(c.crew.length, 3);
  }
  assert.ok(o.cars.filter((c: any) => c.crew.includes('you')).length === 1, 'you sit in one car');
  assert.ok(Object.keys(o.score).length === o.cars.length);
  assert.equal(typeof o.car.fuel, 'number');
  assert.ok(JSON.stringify(o).length < 6000, 'compact');
});

test('events say what happened, and are given once', () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net);
  const ev = s.takeEvents() as any[];
  assert.ok(ev.some((e) => e.type === 'round'));
  assert.ok(ev.some((e) => e.type === 'seat'));
  assert.equal((s.takeEvents() as unknown[]).length, 0);
});

test("a driver's action becomes the controls the host reads", () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net);
  const seat = (s.observe() as any).you.seat;
  if (seat !== 'driver') return; // the recording sat it elsewhere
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

test("actions that don't fit the seat are refused with a reason", () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net);
  const seat = (s.observe() as any).you.seat;
  assert.match((s.act({ jump: true }) as any).error, /no such field/);
  assert.match((s.act({ throttle: 'fast' }) as any).error, /numbers/);
  assert.match((s.act({ seat: 'roof' }) as any).error, /driver, hood or trunk/);
  if (seat === 'driver') assert.match((s.act({ fire: true }) as any).error, /gunners/);
  else assert.match((s.act({ throttle: 1 }) as any).error, /driver/);
});

test('a jam takes the time its directions take to press', () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net);
  const me = (s.observe() as any).you.car as number;
  (s as any).mine = { car: me, seat: 1 };
  const snap = (s as any).snap;
  snap.cars[me].guns[0].jam = true;
  (s as any).snapAt = now;
  assert.deepEqual(s.act({ unjam: true }), { ok: true });
  net.sent = [];
  tick(s, 1000);
  assert.equal(net.asks().filter((a) => a['a'] === 'unjam').length, 0);
  tick(s, 600);
  assert.equal(net.asks().filter((a) => a['a'] === 'unjam').length, 1);
});

test('changing seat asks the host, never quicker than it takes them', () => {
  const net = new FakeNet(),
    s = session(net);
  replay(net);
  const o = s.observe() as any,
    target = o.you.seat === 'hood' ? 'driver' : 'hood';
  net.sent = [];
  assert.deepEqual(s.act({ seat: target }), { ok: true });
  tick(s, 2000);
  const times: number[] = [];
  let t = 0;
  for (const m of net.sent) {
    if (m.type === MSG.ask && JSON.parse(new TextDecoder().decode(m.bytes))['a'] === 'switch') times.push(t);
    if (m.type === MSG.ctrl) t += 33;
  }
  assert.ok(times.length >= 1 && times.length <= 3);
  for (let i = 1; i < times.length; i++)
    assert.ok(times[i]! - times[i - 1]! >= 600, `${times[i]! - times[i - 1]!} ms apart`);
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
