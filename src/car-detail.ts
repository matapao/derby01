// A car's detail by distance, for the quality tier the screen plays at (render-quality.ts): another car's small parts
// (lamps, bolts, crew, a bumper's pieces) and its cabin show only within the tier's range of a camera, where they can
// be made out, and its small parts cast shadows only where the tier says so. The game's own visibility (a part that came
// off, a crew member who left) is left alone: a part out of range is kept off every layer the cameras draw instead.
import * as THREE from 'three';

/** A part no bigger round than this (metres) is a small one; a wheel is bigger. */
export const SMALL_PART = 0.3;

interface Parts {
  /** The small parts and the cabin's meshes: shown near a camera only. */
  near: THREE.Mesh[];
  /** Small parts made to cast a shadow. */
  casters: THREE.Mesh[];
}
const found = new WeakMap<THREE.Object3D, Parts>();
const _scale = new THREE.Vector3();

/** A car's small parts and its cabin, found once per car (a round builds its cars anew). */
export function carParts(root: THREE.Object3D): Parts {
  const known = found.get(root);
  if (known) return known;
  const parts: Parts = { near: [], casters: [] };
  root.updateMatrixWorld(true);
  const walk = (o: THREE.Object3D): void => {
    if (o.name === 'car-interior') {
      // (a layer hides an object, not its children: each of the cabin's meshes)
      o.traverse((m) => {
        if (m instanceof THREE.Mesh) parts.near.push(m);
      });
      return;
    }
    if (o instanceof THREE.Mesh) {
      const geo = o.geometry as THREE.BufferGeometry;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      o.getWorldScale(_scale);
      const radius = (geo.boundingSphere?.radius ?? Infinity) * Math.max(_scale.x, _scale.y, _scale.z);
      if (radius < SMALL_PART) {
        parts.near.push(o);
        if (o.castShadow) parts.casters.push(o);
      }
    }
    for (const child of o.children) walk(child);
  };
  walk(root);
  found.set(root, parts);
  return parts;
}

/**
 * Each car's detail for this frame: full for `own` cars (the players' own, seen from inside), and for the others
 * within `range` metres of one of the `eyes`; `smallShadows` whether small parts cast shadows.
 */
export function showDetail(
  cars: readonly { root: THREE.Object3D; pos: THREE.Vector3 }[],
  eyes: readonly THREE.Vector3[],
  own: ReadonlySet<object>,
  range: number,
  smallShadows: boolean,
): void {
  const far = range * range;
  for (const car of cars) {
    const parts = carParts(car.root);
    const near = own.has(car) || eyes.some((eye) => eye.distanceToSquared(car.pos) < far);
    for (const o of parts.near) o.layers.mask = near ? 1 : 0;
    for (const m of parts.casters) m.castShadow = smallShadows;
  }
}
