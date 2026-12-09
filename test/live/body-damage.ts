/** Actual WebGL damage, replica detail and fresh-round takeover. Build with npm run zirbel first. */
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchChrome, type Chrome, type Page } from '@zirbel/engineering/browser';
import { memberLinks, withQuery } from './links.ts';
import { skipFirstRunGuide } from './onboarding.ts';
import { BODY_PANELS, type BodyworkState } from '../../src/gameplay/body-damage.ts';

// node test/live/body-damage.ts <link A> <link B>: two members of one space on a host that serves
// dist/zirbel/derby01 with the net module (see links.ts).
const [LINK_A, LINK_B] = memberLinks(
  2,
  "node test/live/body-damage.ts <link A> <link B>: two members of one space, on the game's page",
) as [string, string];
const WORK = mkdtempSync(join(tmpdir(), 'derby-body-'));
const OUTPUT = process.env['ARTIFACT_DIR'] ?? WORK;
mkdirSync(OUTPUT, { recursive: true });
const flags = [
  ...(process.platform === 'darwin'
    ? ['--use-angle=metal']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  '--autoplay-policy=no-user-gesture-required',
];
const browsers: Chrome[] = [];
const wait = (page: Page, expression: string) => page.waitFor(expression, 120000);
const freeze = (page: Page) =>
  page.evaluate(`(() => {
    for (const c of derby.G.cars) {
      for (const occupant of c.occ) if (occupant && occupant.kind === 'bot') delete occupant.bot;
      c.ctrl.throttle = 0; c.ctrl.steer = 0; c.ctrl.handbrake = true; c.ctrl.boost = false;
      c.vel.set(0, 0, 0);
    }
  })()`);

async function press(page: Page, code: string, key: string, number: number, observed: string): Promise<void> {
  await page.send('Page.bringToFront');
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: number });
  try {
    await wait(page, observed);
  } finally {
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: number });
  }
}

async function picture(page: Page, car: number, path: string): Promise<void> {
  await wait(page, 'derby.G.goT <= 0');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  });
  // The debug camera is intentionally spectator-only. Temporarily borrow that view without changing seats.
  await page.evaluate(`(() => {
    const c = derby.G.cars[${car}], T = derby.THREE;
    const position = new T.Vector3(4.5, 2.7, 4.2).applyAxisAngle(new T.Vector3(0, 1, 0), c.yaw).add(c.pos);
    const look = c.pos.clone().add(new T.Vector3(0, 0.8, 0.3));
    const riders = [];
    for (const rider of c.riders) if (rider) rider.traverse(object => {
      riders.push([object, object.layers.mask]); object.layers.enable(0);
    });
    window.bodyProof = { humans: derby.G.humans, camera: derby.debugCam, riders };
    derby.G.humans = [];
    derby.debugCam = { pos: position.toArray(), look: look.toArray() };
    document.querySelectorAll('.vp, #topbar').forEach(el => el.style.visibility = 'hidden');
  })()`);
  try {
    await page.evaluate(
      'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
    );
    await page.screenshot(path);
  } finally {
    await page.evaluate(`(() => {
      derby.G.humans = window.bodyProof.humans;
      for (const [object, mask] of window.bodyProof.riders) object.layers.mask = mask;
      if (window.bodyProof.camera) derby.debugCam = window.bodyProof.camera; else delete derby.debugCam;
      delete window.bodyProof;
      document.querySelectorAll('.vp, #topbar').forEach(el => el.style.removeProperty('visibility'));
    })()`);
  }
}

const inventory = (car: number) => `(() => {
  const c = derby.G.cars[${car}], interior = c.body.getObjectByName('car-interior');
  return { alive: c.alive, panels: Object.keys(c.parts).sort(),
    attached: c.wheels.map(w => w.attached), wheelOff: c.sys.wheelOff, bodywork: c.bodywork,
    interior: !!interior && interior.parent === c.body && interior.children.length === 3,
    triangles: interior ? interior.children.reduce((n,m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0) : 0,
    anchored: c.turrets.hood.base.parent === c.body };
})()`;
interface Inventory {
  alive: boolean;
  panels: string[];
  attached: boolean[];
  wheelOff: boolean[];
  bodywork: BodyworkState;
  interior: boolean;
  triangles: number;
  anchored: boolean;
}

/** Local mesh transforms exclude suspension/chassis motion from the visual assertion. */
async function panelMotion(page: Page, car: number): Promise<number[][]> {
  return page.evaluate<number[][]>(`(() => {
    const c = derby.G.cars[${car}];
    return ['L_Door_Front', 'car_hood'].map(name => {
      const panel = c.parts[name]; panel.updateMatrix(); return panel.matrix.toArray();
    });
  })()`);
}

async function assertPanelMotion(page: Page, car: number, label: string): Promise<void> {
  const first = await panelMotion(page, car);
  const time = await page.evaluate<number>('derby.G.time');
  await wait(page, `derby.G.time >= ${time + 0.25}`);
  const second = await panelMotion(page, car);
  for (const [index, name] of ['door', 'hood'].entries()) {
    const start = first[index],
      end = second[index];
    assert(start && end);
    assert(
      end.some((value, component) => Math.abs(value - (start[component] ?? value)) > 0.0001),
      `${label} loose ${name} visibly moves`,
    );
  }
}

try {
  for (const [width, height] of [
    [1280, 720],
    [640, 360],
  ] as const) {
    browsers.push(
      await launchChrome({
        profile: mkdtempSync(join(WORK, 'profile-')),
        headless: true,
        width,
        height,
        startMs: 60000,
        args: flags,
      }),
    );
  }
  const first = browsers[0],
    second = browsers[1];
  assert(first && second);
  const A = await first.open(withQuery(LINK_A, 'debug&test'));
  await wait(A, "window.derby && derby.G.state === 'menu' && derby.net.role === 'host'");
  await skipFirstRunGuide(A);
  const B = await second.open(withQuery(LINK_B, 'debug&test'));
  await wait(B, "window.derby && derby.net.role === 'replica'");
  await skipFirstRunGuide(B);
  await A.click('#startBtn');
  for (const page of [A, B])
    await wait(page, "derby.G.state === 'playing' && derby.G.humans.length > 0 && derby.G.cars.length > 0");
  await freeze(A);
  const car = await A.evaluate<number>('derby.G.humans[0].car.idx');
  const seat = await A.evaluate<number>('derby.G.humans[0].seat');
  await press(A, 'KeyC', 'c', 67, `derby.G.humans[0].seat !== ${seat}`);
  await freeze(A);
  await press(A, 'Escape', 'Escape', 27, 'derby.G.menuOpen');
  await A.click('#resumeBtn');
  await wait(A, '!derby.G.menuOpen');
  await A.click('#soundBtn');
  await A.evaluate(
    `(() => { const s = document.querySelector('[data-picture]'); s.value = 'performance'; s.dispatchEvent(new Event('change')); })()`,
  );
  await A.click('[aria-label="Close sound controls"]');
  await A.click('#resumeBtn');
  await wait(
    A,
    "!derby.G.menuOpen && document.querySelector('#gl').width * document.querySelector('#gl').height <= 650000",
  );
  const before = await A.evaluate<Inventory>(inventory(car));
  assert(before.interior && before.triangles <= 400, 'interior stays within three shared low-polygon meshes');
  await picture(A, car, join(OUTPUT, 'derby-body-damage-before.png'));
  await A.evaluate(`(() => {
    const c = derby.G.cars[${car}];
    derby.hitCar(c, 1, null, 'lf', 'crash', {x:.95,y:.5,z:.5}, 2);
    derby.hitCar(c, 1, null, 'front', 'gun', {x:0,y:.5,z:2}, 20);
  })()`);
  assert.deepEqual(
    (await A.evaluate<Inventory>(inventory(car))).panels,
    before.panels,
    'light knocks and paintballs retain bodywork',
  );
  const looseTime = await A.evaluate<number>(`(() => {
    const c = derby.G.cars[${car}];
    for (const [zone, x, z] of [['front',0,2], ['rear',0,-2], ['lf',.95,.5], ['rf',-.95,.5], ['lr',.95,-.5], ['rr',-.95,-.5]])
      derby.hitCar(c,20,null,zone,'crash',{x,y:.5,z},8);
    return derby.G.time;
  })()`);
  const loose = await A.evaluate<Inventory>(inventory(car));
  assert(
    loose.alive && loose.anchored,
    'first qualifying impacts retain a living car and body-anchored turret',
  );
  assert.deepEqual(loose.panels, before.panels, 'even a strong first impact leaves each panel attached');
  for (const name of BODY_PANELS) {
    assert(loose.bodywork[name].wear >= 6);
    assert.equal(loose.bodywork[name].looseSince, looseTime);
  }
  await wait(B, `Object.values(derby.G.cars[${car}].bodywork).every(panel => panel.looseSince !== null)`);
  const replicaLoose = await B.evaluate<Inventory>(inventory(car));
  assert.deepEqual(replicaLoose.panels, loose.panels);
  for (const name of BODY_PANELS) {
    assert(
      Math.abs(replicaLoose.bodywork[name].wear - loose.bodywork[name].wear) < 0.01,
      `${name} replica wear matches`,
    );
    assert(
      Math.abs((replicaLoose.bodywork[name].looseSince ?? -1) - looseTime) < 0.01,
      `${name} replica loose age matches`,
    );
  }
  await assertPanelMotion(A, car, 'host');
  await assertPanelMotion(B, car, 'replica');
  await picture(A, car, join(OUTPUT, 'derby-body-damage-loose.png'));
  await wait(A, `derby.G.time >= ${looseTime + 0.8}`);
  const anchoredDistance = await A.evaluate<number>(`(() => {
    const c = derby.G.cars[${car}], T = derby.THREE;
    c.body.updateWorldMatrix(true, true);
    const position = c.turrets.hood.base.getWorldPosition(new T.Vector3());
    derby.hitCar(c,20,null,'lf','crash',{x:.95,y:.5,z:.5},8);
    derby.hitCar(c,20,null,'front','crash',{x:0,y:.5,z:2},8);
    c.body.updateWorldMatrix(true, true);
    const distance = position.distanceTo(c.turrets.hood.base.getWorldPosition(new T.Vector3()));
    c.sys.tireHp[0]=40;
    derby.hitCar(c,10,null,'lf','crash',{x:.71,y:.5,z:1.281},9);
    return distance;
  })()`);
  const damaged = await A.evaluate<Inventory>(inventory(car));
  assert(damaged.alive, 'progressive damage is exercised before a wreck');
  assert(!damaged.panels.includes('L_Door_Front') && !damaged.panels.includes('car_hood'));
  assert(
    damaged.interior && damaged.anchored && anchoredDistance < 0.000001,
    'cabin and functional turret remain on chassis',
  );
  assert.equal(damaged.attached[0], false);
  assert.equal(damaged.wheelOff[0], true);
  await wait(
    B,
    `!derby.G.cars[${car}].parts.L_Door_Front && !derby.G.cars[${car}].parts.car_hood && derby.G.cars[${car}].sys.wheelOff[0]`,
  );
  const replica = await B.evaluate<Inventory>(inventory(car));
  assert.deepEqual(replica.panels, damaged.panels, 'replica detail matches host panel inventory');
  assert.deepEqual(replica.attached, damaged.attached);
  assert.deepEqual(replica.wheelOff, damaged.wheelOff);
  assert(replica.interior && replica.anchored);
  const damageTime = await A.evaluate<number>('derby.G.time');
  await wait(A, `derby.G.time >= ${damageTime + 2}`);
  await picture(A, car, join(OUTPUT, 'derby-body-damage-after.png'));
  console.log(
    'PASS: setup, seat, pause/resume, Older laptop budget, six loose panels, host/replica hinge motion, later detachment, anchored turret and wheel detail',
  );
  await A.flushConsole();
  assert.deepEqual(
    A.console.filter((line) => /^error|exception|TypeError|ReferenceError|derby01:/i.test(line)),
    [],
  );
  await first.close();
  await wait(
    B,
    "derby.net.role === 'host' && ['countdown','playing'].includes(derby.G.state) && derby.G.humans.length > 0",
  );
  await freeze(B);
  const fresh = await B.evaluate<Inventory>(inventory(car));
  assert.deepEqual(fresh.panels, before.panels, 'takeover intentionally starts a fresh intact round');
  assert(fresh.interior && fresh.attached.every(Boolean) && fresh.wheelOff.every((value) => !value));
  for (const name of BODY_PANELS)
    assert.deepEqual(fresh.bodywork[name], { wear: 0, looseSince: null, generation: 0 });
  await press(B, 'Escape', 'Escape', 27, 'derby.G.menuOpen');
  await B.click('#setupBtn');
  await wait(B, "derby.G.state === 'menu'");
  await B.click('#startBtn');
  await wait(B, "derby.G.state === 'playing' && derby.G.humans.length > 0");
  assert(
    (await B.evaluate<Inventory>(inventory(car))).interior,
    'interior shared geometry survives cleanup and restart',
  );
  await B.flushConsole();
  assert.deepEqual(
    B.console.filter((line) => /^error|exception|TypeError|ReferenceError|derby01:/i.test(line)),
    [],
  );
  console.log(`PASS: fresh-round takeover, menu/restart, no browser errors. Proof images: ${OUTPUT}`);
} finally {
  await Promise.allSettled(browsers.map((browser) => browser.close()));
}
process.exit(0);
