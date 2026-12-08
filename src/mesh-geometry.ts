import * as THREE from 'three';

// box helper: size, position and rotation baked into the geometry.
// With `tile` the texture repeats every `tile` metres instead of stretching over each face.
export function boxGeo(
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  tile = 0,
) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile) {
    const uv = g.getAttribute('uv'),
      faceSize: readonly (readonly [number, number])[] = [
        [d, h],
        [d, h],
        [w, d],
        [w, d],
        [w, h],
        [w, h],
      ]; // px nx py ny pz nz
    if (!uv) throw new Error('Box geometry has no UV attribute');
    for (let i = 0; i < uv.count; i++) {
      const face = faceSize[i >> 2];
      if (!face) throw new RangeError('Box geometry has more than six faces');
      const [su, sv] = face;
      uv.setXY(i, (uv.getX(i) * su) / tile, (uv.getY(i) * sv) / tile);
    }
  }
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  return g;
}

/**
 * A geometry of several material slots as two runs of triangles, those of the slots `second` doesn't pick first and
 * then those it does, each run in the order the model had it. A mesh of it draws in at most two calls, in every view
 * and in the shadow map, rather than one for every run of a slot: a model's faces often alternate between slots
 * (a car's door between paint and window glass, eleven runs or more). `slots` says, for the result, whether each of
 * its runs is a second one. A geometry it can't take apart (one run, morphs, interleaved or open-ended runs) stays.
 */
export function twoRuns(
  geo: THREE.BufferGeometry,
  second: readonly boolean[],
): { geo: THREE.BufferGeometry; slots: boolean[] } {
  const groups = geo.groups;
  const attributes = Object.entries(geo.attributes);
  const plain = attributes.every(([, a]) => a instanceof THREE.BufferAttribute);
  if (
    groups.length < 2 ||
    !plain ||
    Object.keys(geo.morphAttributes).length > 0 ||
    groups.some((g) => !Number.isFinite(g.count))
  )
    return { geo, slots: [...second] };
  const isSecond = (g: THREE.GeometryGroup) => second[g.materialIndex ?? 0] === true;
  const order = [...groups.filter((g) => !isSecond(g)), ...groups.filter(isSecond)];
  const firstCount = order.filter((g) => !isSecond(g)).reduce((sum, g) => sum + g.count, 0);
  const total = order.reduce((sum, g) => sum + g.count, 0);
  const out = new THREE.BufferGeometry();
  // Runs of an index, or of the vertices themselves where there is none.
  const copy = (array: THREE.TypedArray, size: number): THREE.TypedArray => {
    const Type = array.constructor as new (length: number) => THREE.TypedArray;
    const result = new Type(total * size);
    let at = 0;
    for (const g of order) {
      result.set(array.subarray(g.start * size, (g.start + g.count) * size), at * size);
      at += g.count;
    }
    return result;
  };
  const index = geo.getIndex();
  if (index) {
    out.setIndex(new THREE.BufferAttribute(copy(index.array, 1), 1));
    for (const [name, a] of attributes) out.setAttribute(name, a);
  } else
    for (const [name, a] of attributes)
      if (a instanceof THREE.BufferAttribute)
        out.setAttribute(
          name,
          new THREE.BufferAttribute(copy(a.array, a.itemSize), a.itemSize, a.normalized),
        );
  const both = firstCount > 0 && total > firstCount;
  if (firstCount > 0) out.addGroup(0, firstCount, 0);
  if (total > firstCount) out.addGroup(firstCount, total - firstCount, both ? 1 : 0);
  const slots = both ? [false, true] : [total > firstCount];
  out.name = geo.name;
  return { geo: out, slots };
}
