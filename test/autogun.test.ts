// Which car the hood gun fires at by itself: one in front, in range and in sight; never one behind or a teammate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pickAutoTarget, type AutoAim } from '../src/gameplay/guns.ts';

const AUTO = (
  JSON.parse(readFileSync(join(import.meta.dirname, '../data/guns.json'), 'utf8')) as { auto: AutoAim }
).auto;
const car = (team: number, x: number, z: number) => ({ team, alive: true, pos: { x, z } });
const open = () => true;

test('the hood gun picks a car in front, never one behind, aside, out of range or on its team', () => {
  const me = car(0, 0, 0); // a yaw of 0 looks along +z
  const ahead = car(1, 0, 20),
    behind = car(2, 0, -10),
    aside = car(3, 15, 5),
    far = car(4, 0, AUTO.range + 5),
    mate = car(0, 0, 5);
  assert.equal(pickAutoTarget(me, 0, [me, behind, aside, far, mate], AUTO, open), null);
  const all = [me, behind, aside, far, mate, ahead];
  assert.equal(pickAutoTarget(me, 0, all, AUTO, open), ahead);
  assert.equal(
    pickAutoTarget(me, Math.PI, all, AUTO, open),
    behind,
    'turned round, the one behind is in front',
  );
  assert.equal(
    pickAutoTarget(me, 0, all, AUTO, () => false),
    null,
    'not through a building',
  );
  ahead.alive = false;
  assert.equal(pickAutoTarget(me, 0, all, AUTO, open), null);
});

test('of two cars in front it picks the one nearer its nose and nearer', () => {
  const me = car(0, 0, 0),
    near = car(1, 0, 10),
    edge = car(2, 12 * Math.tan(AUTO.cone * 0.9), 12);
  assert.equal(pickAutoTarget(me, 0, [me, edge, near], AUTO, open), near);
});
