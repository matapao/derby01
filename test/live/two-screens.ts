import { skipFirstRunGuide } from './onboarding.ts';
import { memberLinks, withQuery } from './links.ts';
import { playerTag } from '../../src/net/protocol.ts';
import { launchChrome, type Page } from '@zirbel/engineering/browser';
/**
 * derby01 on two screens in one space. Host A and replica B play a round on the built data; B
 * drives; effects reach the replica; the next round is built the same on both screens; when A
 * leaves, B takes over.
 *
 *   node tools/build.ts --zirbel && node test/live/two-screens.ts <link A> <link B>
 *
 * Each link is a member's: the game's page on a host that serves dist/zirbel/derby01 with the net
 * module, with that member's ticket in its fragment (see links.ts). Needs Chrome. Not run by npm test.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [LINK_A, LINK_B] = memberLinks(
  2,
  "node test/live/two-screens.ts <link A> <link B>: two members of one space, on the game's page",
) as [string, string];
const flags = [
  ...(process.platform === 'darwin'
    ? ['--use-angle=metal']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  '--autoplay-policy=no-user-gesture-required',
];
const ca = await launchChrome({
  profile: mkdtempSync(join(tmpdir(), 'derby-a-')),
  headless: true,
  width: 320,
  height: 200,
  args: flags,
});
const cb = await launchChrome({
  profile: mkdtempSync(join(tmpdir(), 'derby-b-')),
  headless: true,
  width: 320,
  height: 200,
  args: flags,
});
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errors = (p: Page) =>
  p.console.filter((l) => /^error|exception|TypeError|ReferenceError|derby01:/i.test(l));
const state = async (p: Page) =>
  JSON.parse(
    await p.evaluate<string>(
      `JSON.stringify({ role: document.body.classList.contains('replica') ? 'replica' : 'host', state: derby.G.state, round: derby.G.round, cars: derby.G.cars.length, rev: derby.rev, hp: derby.data.car.hp, maxHp: derby.G.cars[0] && derby.G.cars[0].sys.maxHp, team0: derby.data.teams.teams[0].name, countdown: derby.data.rounds.countdown, fx: derby.net.fx, snaps: derby.net.snaps, humans: derby.G.humans.map(h => h.name + '@' + h.car.idx + '/' + h.seat) })`,
    ),
  );
const t0 = Date.now(),
  at = () => `${Math.round((Date.now() - t0) / 1000)} s`;
let failed = 0;
const check = (what: string, ok: boolean, note = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? ': ' + note : ''}`);
  if (!ok) failed++;
};
try {
  const A = await ca.open('about:blank');
  await A.send('Page.bringToFront');
  await A.send('Page.navigate', { url: withQuery(LINK_A, 'debug') });
  await A.waitFor("window.derby && derby.G.state === 'menu'", 900000);
  await skipFirstRunGuide(A);
  console.log(at(), 'A', JSON.stringify(await state(A)));
  const B = await cb.open('about:blank');
  await B.send('Page.bringToFront');
  await B.send('Page.navigate', { url: withQuery(LINK_B, 'debug') });
  await B.waitFor("window.derby && ['host', 'replica'].includes(derby.net.role)", 900000);
  await skipFirstRunGuide(B);
  console.log(at(), 'B', JSON.stringify(await state(B)));
  await sleep(1500);
  // on a busy machine the first screen can stall long enough for the space to hand the host's role to
  // the second: so which is which is read, not assumed
  const host0 = (await state(A)).role === 'host' ? A : B;
  if ((await state(host0)).state === 'menu') await host0.click('#startBtn').catch(() => {});
  await A.waitFor(
    "derby.G.state === 'playing' && derby.G.cars.length > 0 && derby.G.humans.length > 0",
    300000,
  );
  await B.waitFor(
    "derby.G.state === 'playing' && derby.G.cars.length > 0 && derby.G.humans.length > 0",
    300000,
  );
  const sa = await state(A),
    sb = await state(B);
  const [H, R, hostChrome] = sa.role === 'host' ? [A, B, ca] : [B, A, cb];
  const h1 = sa.role === 'host' ? sa : sb,
    r1 = sa.role === 'host' ? sb : sa;
  console.log(at(), 'round 1\n  host', JSON.stringify(h1), '\n  replica', JSON.stringify(r1));
  check(
    'one screen hosts, the other draws',
    h1.role === 'host' && r1.role === 'replica',
    `${H === A ? 'A' : 'B'} hosts`,
  );
  check(
    'round 1 is played with the built data on both screens',
    h1.rev === '' && r1.rev === '' && h1.hp === 100 && r1.hp === 100,
  );
  // the replica's driver: W for three seconds of the host's game (with software GL on a busy machine a
  // screen may draw only a frame or two a second, so the time is the game's, not the wall clock's)
  const mine = Number(String(r1.humans[0]).split('@')[1]?.split('/')[0] ?? 1);
  // nobody chooses a name: a seat is called after its member's number, and both screens show each player the same
  const nameOf = (s: { humans: string[] }) => String(s.humans[0]).split('@')[0];
  const crewOf = (p: Page, car: number) =>
    p.evaluate<string>(
      `JSON.stringify(derby.G.cars[${car}].occ.filter(o => o && o.kind === 'human').map(o => [o.h.name, o.h.tag]))`,
    );
  const carOf = (s: { humans: string[] }) => Number(String(s.humans[0]).split('@')[1]?.split('/')[0] ?? 0);
  check(
    "the two screens' seats are counted, Player and a number in words, each its own",
    /^Player [A-Z]/.test(nameOf(h1) ?? '') &&
      /^Player [A-Z]/.test(nameOf(r1) ?? '') &&
      nameOf(h1) !== nameOf(r1),
    `${nameOf(h1)} hosts, ${nameOf(r1)} draws`,
  );
  const tag = (n: string | undefined) => {
    if (n === undefined) throw new Error('A player has no name');
    return playerTag(n, 0);
  };
  const seenOnHost = await crewOf(H, carOf(r1)),
    seenOnReplica = await crewOf(R, carOf(h1));
  check(
    "each screen shows the other player by the seat's name, and the tag over the car short",
    seenOnHost.includes(JSON.stringify([nameOf(r1), tag(nameOf(r1))])) &&
      seenOnReplica.includes(JSON.stringify([nameOf(h1), tag(nameOf(h1))])),
    `host sees ${seenOnHost}, replica sees ${seenOnReplica}`,
  );
  const where = () => H.evaluate<number[]>(`[derby.G.cars[${mine}].pos.x, derby.G.cars[${mine}].pos.z]`);
  const gameTime = () => H.evaluate<number>('derby.G.time');
  await R.send('Page.bringToFront');
  await R.waitFor('document.hasFocus() && !document.hidden && !derby.G.menuOpen', 30000);
  const p0 = await where();
  await R.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    code: 'KeyW',
    key: 'w',
    windowsVirtualKeyCode: 87,
  });
  await R.waitFor("derby.Input.keys.has('KeyW')", 30000);
  // Focus and protocol acknowledgements can take time; measure the actual held-input interval.
  const s0 = (await state(R)).snaps,
    g0 = await gameTime(),
    w0 = Date.now();
  while ((await gameTime()) - g0 < 3 && Date.now() - w0 < 180000) await sleep(500);
  await R.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    code: 'KeyW',
    key: 'w',
    windowsVirtualKeyCode: 87,
  });
  const p1 = await where(),
    s1 = (await state(R)).snaps,
    g1 = await gameTime();
  console.log(`  (3 s of the host's game took ${((Date.now() - w0) / 1000).toFixed(0)} s here)`);
  check(
    'the replica drives its car on the host',
    Math.hypot(p1[0]! - p0[0]!, p1[1]! - p0[1]!) > 3,
    `${Math.hypot(p1[0]! - p0[0]!, p1[1]! - p0[1]!).toFixed(1)} m`,
  );
  check(
    'snapshots keep coming',
    (s1 - s0) / Math.max(0.1, g1 - g0) > 10,
    `${s1 - s0} in ${(g1 - g0).toFixed(1)} s of the game`,
  );
  await sleep(4000);
  const h2 = await state(H),
    r2 = await state(R);
  check('the round goes on', h2.round === h1.round && r2.round === h1.round);
  check('effects reach the replica', r2.fx > 0, `${r2.fx} batches`);
  // the next round, with the data every screen was built with
  await H.evaluate('derby.startRound()');
  await R.waitFor(`derby.G.round > ${h1.round} && ['countdown', 'playing'].includes(derby.G.state)`, 120000);
  await sleep(1000);
  const h3 = await state(H),
    r3 = await state(R);
  console.log(at(), 'round 2\n  host', JSON.stringify(h3), '\n  replica', JSON.stringify(r3));
  check(
    'the replica builds round 2 as the host does',
    r3.round === h3.round && r3.cars === h3.cars && h3.rev === '' && r3.rev === '' && r3.hp === h3.hp,
  );
  // the host leaves: the other screen takes over
  const hostErrors = errors(H);
  await hostChrome.close();
  await R.waitFor(
    "!document.body.classList.contains('replica') && ['countdown','playing'].includes(derby.G.state)",
    120000,
  ).catch((e) => console.log('takeover:', String(e)));
  await sleep(2000);
  const r4 = await state(R);
  console.log(at(), 'after the takeover', JSON.stringify(r4));
  check('the other screen takes over', r4.role === 'host' && ['countdown', 'playing'].includes(r4.state));
  check('no errors on the host', hostErrors.length === 0, hostErrors.slice(0, 4).join(' | '));
  check('no errors on the replica', errors(R).length === 0, errors(R).slice(0, 4).join(' | '));
} finally {
  await ca.close().catch(() => {});
  await cb.close().catch(() => {});
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
