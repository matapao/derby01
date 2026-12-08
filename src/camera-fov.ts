// How wide a camera sees, fitted to the shape of its view: a pure module, tested on its own (test/camera-fov.test.ts).

/** The vertical field of view that spans `across` degrees across a view of this aspect. */
export const verticalFov = (across: number, aspect: number): number =>
  (2 * Math.atan(Math.tan((across * Math.PI) / 360) / aspect) * 180) / Math.PI;
/**
 * A camera's vertical field of view, `fov` as it is at 72°, fitted to its view: wide enough across in narrow
 * split-screen tiles (78° at least), and no wider than 110° across in wide ones (a screen split in two, one
 * pane over the other), where 72° up and down would stretch the edges like a fisheye: there it shows less sky
 * and dashboard instead.
 */
export function fitFov(fov: number, aspect: number): number {
  const scale = fov / 72;
  const wide = verticalFov(110, aspect);
  if (wide < 72) return wide * scale;
  return Math.max(fov, Math.min(verticalFov(78, aspect), 100) * scale);
}
