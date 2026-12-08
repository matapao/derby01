import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { twoRuns } from '../src/mesh-geometry.ts';

/** A strip of triangles, each its own three vertices, in runs of the given slots (one triangle a run). */
function strip(slots: number[], indexed: boolean): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const position = new Float32Array(slots.length * 9);
  slots.forEach((_, t) => position.set([t, 0, 0, t, 1, 0, t + 1, 0, 0], t * 9));
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  if (indexed) geo.setIndex(slots.flatMap((_, t) => [t * 3, t * 3 + 1, t * 3 + 2]));
  slots.forEach((slot, t) => geo.addGroup(t * 3, 3, slot));
  return geo;
}
/** The triangles each material slot draws, by their first vertex's x. */
function drawn(geo: THREE.BufferGeometry, slots: boolean[]): Record<string, number[]> {
  const index = geo.getIndex(),
    position = geo.getAttribute('position');
  const out: Record<string, number[]> = { first: [], second: [] };
  for (const g of geo.groups)
    for (let i = g.start; i < g.start + g.count; i += 3) {
      const v = index ? index.getX(i) : i;
      out[slots[g.materialIndex ?? 0] ? 'second' : 'first']!.push(position.getX(v));
    }
  return out;
}

for (const indexed of [true, false])
  test(`a model's alternating slots become two runs, every triangle drawn as it was (${indexed ? 'indexed' : 'no index'})`, () => {
    const slots = [0, 1, 0, 1, 1, 0, 2];
    const glass = [false, true, false];
    const before = strip(slots, indexed);
    const { geo, slots: after } = twoRuns(before, glass);
    assert.equal(geo.groups.length, 2, 'two draw calls');
    assert.deepEqual(after, [false, true]);
    assert.deepEqual(drawn(geo, after), { first: [0, 2, 5, 6], second: [1, 3, 4] });
    assert.deepEqual(drawn(before, glass), drawn(geo, after));
  });

test('a geometry of one kind of slot is one run', () => {
  const { geo, slots } = twoRuns(strip([0, 2, 0], true), [false, true, false]);
  assert.equal(geo.groups.length, 1);
  assert.deepEqual(slots, [false]);
  const glass = twoRuns(strip([1, 1], false), [false, true]);
  assert.deepEqual(glass.slots, [true]);
  assert.deepEqual(drawn(glass.geo, glass.slots), { first: [], second: [0, 1] });
});

test("what it can't take apart stays as it is", () => {
  const one = strip([0], true);
  assert.equal(twoRuns(one, [false]).geo, one);
  const open = strip([0, 1], true);
  open.groups[1]!.count = Infinity;
  assert.equal(twoRuns(open, [false, true]).geo, open);
  const morph = strip([0, 1], false);
  morph.morphAttributes['position'] = [new THREE.Float32BufferAttribute(18, 3)];
  assert.equal(twoRuns(morph, [false, true]).geo, morph);
});
