import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitFov, verticalFov } from '../src/camera-fov.ts';

/** How wide a vertical field of view sees across a view of this aspect, in degrees. */
const across = (fov: number, aspect: number) =>
  (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * aspect) * 180) / Math.PI;

test('a full screen and a quarter of one see as the game was made to', () => {
  for (const aspect of [16 / 9, 16 / 10, 4 / 3]) assert.equal(fitFov(72, aspect), 72);
});

test('a screen split in two, one pane over the other, sees no wider than 110° across', () => {
  for (const aspect of [1920 / 540, 1280 / 400, 2560 / 540]) {
    const fov = fitFov(72, aspect);
    assert.ok(fov < 72, 'less up and down');
    assert.ok(Math.abs(across(fov, aspect) - 110) < 1e-6);
  }
  // a wider lens (a boost, a look back) stays as much wider
  assert.ok(Math.abs(fitFov(90, 1920 / 540) / fitFov(72, 1920 / 540) - 90 / 72) < 1e-9);
});

test('a narrow pane, side by side, sees 78° across at least', () => {
  for (const aspect of [960 / 1080, 640 / 800, 0.5]) {
    const fov = fitFov(72, aspect);
    assert.ok(fov >= 72);
    assert.ok(across(fov, aspect) >= 78 - 1e-6 || fov === 100);
  }
  assert.ok(Math.abs(across(verticalFov(78, 0.8), 0.8) - 78) < 1e-9);
});
