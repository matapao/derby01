import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { carParts, showDetail } from '../src/car-detail.ts';

/** A car: a body, a wheel, a lamp that casts a shadow, a bolt that doesn't, and a cabin with a seat. */
function car(x: number) {
  const root = new THREE.Group();
  const mesh = (size: number, cast: boolean) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size));
    m.castShadow = cast;
    return m;
  };
  const body = mesh(3, true),
    wheel = mesh(0.5, true),
    lamp = mesh(0.2, true),
    bolt = mesh(0.05, false),
    seat = mesh(0.8, false);
  const cabin = new THREE.Group();
  cabin.name = 'car-interior';
  cabin.add(seat);
  body.add(lamp, bolt);
  root.add(body, wheel, cabin);
  root.position.x = x;
  return { root, pos: root.position, body, wheel, lamp, bolt, seat };
}
const drawn = (o: THREE.Object3D) => o.layers.test(new THREE.Camera().layers);

test("a car's small parts and its cabin are found, its body and wheels are not", () => {
  const one = car(0);
  const parts = carParts(one.root);
  assert.deepEqual(new Set(parts.near), new Set([one.lamp, one.bolt, one.seat]));
  assert.deepEqual(parts.casters, [one.lamp]);
  assert.equal(carParts(one.root), parts, 'once per car');
});

test("another car shows its small parts near a camera only; a player's own car always", () => {
  const [near, far, own] = [car(10), car(200), car(400)];
  const eye = new THREE.Vector3(0, 1, 0);
  showDetail([near, far, own], [eye], new Set([own]), 45, false);
  for (const o of [near.lamp, near.bolt, near.seat, own.lamp, own.seat]) assert.ok(drawn(o));
  for (const o of [far.lamp, far.bolt, far.seat]) assert.ok(!drawn(o));
  for (const o of [far.body, far.wheel]) assert.ok(drawn(o), 'the car itself always');
  assert.equal(near.lamp.castShadow, false, 'small parts cast no shadow where the tier says so');
  assert.equal(near.body.castShadow, true);
  // nearer, and a tier that has them all
  eye.set(195, 1, 0);
  showDetail([near, far, own], [eye], new Set([own]), Infinity, true);
  for (const o of [near.lamp, far.lamp, far.seat]) assert.ok(drawn(o));
  assert.equal(far.lamp.castShadow, true);
  assert.equal(far.bolt.castShadow, false, 'what never cast a shadow still does not');
  // the game's own hiding stays the game's
  far.lamp.visible = false;
  showDetail([far], [eye], new Set(), Infinity, true);
  assert.equal(far.lamp.visible, false);
});
