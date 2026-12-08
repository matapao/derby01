import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createRenderQuality,
  isRenderMode,
  renderDimensions,
  QUALITY_TIERS,
  RENDER_BUDGETS,
  screenShare,
} from '../src/render-quality.ts';

function run(quality: ReturnType<typeof createRenderQuality>, fps: number, seconds: number): number {
  let changes = 0;
  for (let frame = 0; frame < fps * seconds; frame++) if (quality.observe(1 / fps, true)) changes++;
  return changes;
}

test('the default is crisp at CSS resolution without exceeding its GPU pixel budget', () => {
  const laptop = renderDimensions(1280, 720, RENDER_BUDGETS.auto);
  assert.equal(laptop.pixelRatio, 1);
  assert.equal(laptop.bufferWidth, 1280);
  assert.equal(laptop.bufferHeight, 720);
  for (const [width, height] of [
    [1920, 1080],
    [3840, 2160],
    [2560, 1080],
    [768, 1366],
  ]) {
    const size = renderDimensions(width ?? 1, height ?? 1, RENDER_BUDGETS.auto);
    assert.ok(size.pixelRatio <= 1);
    assert.ok(size.bufferWidth * size.bufferHeight <= RENDER_BUDGETS.auto);
    assert.ok(Math.abs(size.bufferWidth / size.bufferHeight - (width ?? 1) / (height ?? 1)) < 0.01);
  }
});

test('performance and sharp settings have explicit bounded costs', () => {
  const quality = createRenderQuality();
  assert.equal(quality.mode, 'auto');
  assert.equal(quality.budget, 1_000_000);
  quality.setMode('performance');
  assert.equal(quality.budget, 650_000);
  assert.equal(run(quality, 60, 30), 0);
  quality.setMode('sharp');
  assert.equal(quality.budget, 1_500_000);
  assert.equal(run(quality, 20, 30), 0);
  for (const value of ['auto', 'performance', 'sharp']) assert.equal(isRenderMode(value), true);
  for (const value of [null, 'constructor', 'high', '']) assert.equal(isRenderMode(value), false);
});

test('slow frames bring the tier down a step at a time, to the floor and no further', () => {
  const quality = createRenderQuality();
  assert.equal(quality.level, 0);
  assert.equal(run(quality, 30, 1.9), 0, 'not for a moment');
  assert.equal(run(quality, 30, 0.5), 1);
  assert.equal(quality.level, 1);
  assert.equal(quality.budget, 825_000);
  assert.equal(run(quality, 30, 2.5), 0, 'the frames just after a change do not count');
  run(quality, 30, 60);
  assert.equal(quality.level, QUALITY_TIERS.length - 1);
  assert.equal(quality.tier.shadowEvery, 0, 'the floor draws no shadows');
  assert.equal(run(quality, 20, 30), 0);
  // every tier draws less than the one before it
  for (let i = 1; i < QUALITY_TIERS.length; i++) {
    const [better, worse] = [QUALITY_TIERS[i - 1]!, QUALITY_TIERS[i]!];
    assert.ok(worse.budget < better.budget);
    assert.ok(worse.detailRange < better.detailRange);
    assert.ok(worse.radarEvery >= better.radarEvery);
  }
});

test('very slow frames bring it down two steps at once', () => {
  const quality = createRenderQuality();
  assert.equal(run(quality, 10, 1.6), 1);
  assert.equal(quality.level, 2);
});

test('quick frames bring tiers back, and more slowly after one brought back proved too much', () => {
  const quality = createRenderQuality(3);
  assert.equal(run(quality, 60, 7.5), 0);
  assert.equal(run(quality, 60, 1), 1, 'eight seconds of quick frames');
  assert.equal(quality.level, 2);
  // too much: slow again at once, down it goes
  assert.ok(run(quality, 30, 6) >= 1);
  assert.equal(quality.level, 3);
  assert.equal(run(quality, 60, 15), 0, 'it waits twice as long now');
  assert.equal(run(quality, 60, 6), 1);
  assert.equal(quality.level, 2);
});

test('middling frame rates hold the tier', () => {
  const quality = createRenderQuality(2);
  assert.equal(run(quality, 48, 60), 0);
  assert.equal(run(quality, 50, 60), 0);
  assert.equal(quality.level, 2);
});

test('pauses and invalid timing do not count; a mode starts again from the first tier', () => {
  const quality = createRenderQuality(1);
  assert.equal(quality.level, 1, 'the tier to try first');
  run(quality, 30, 1.5);
  quality.observe(1 / 30, false);
  assert.equal(run(quality, 30, 1.5), 0);
  for (const dt of [0, -1, NaN, Infinity, 2]) assert.equal(quality.observe(dt, true), false);
  assert.equal(quality.level, 1);
  run(quality, 30, 10);
  quality.setMode('performance');
  assert.equal(quality.level, 2);
  quality.setMode('auto');
  assert.equal(quality.level, 1);
});

test('minimized and malformed dimensions remain finite; invalid budgets fail explicitly', () => {
  for (const value of [0, -100, NaN, Infinity]) {
    const size = renderDimensions(value, value, RENDER_BUDGETS.auto);
    assert.ok(size.bufferWidth >= 1 && size.bufferHeight >= 1);
    assert.ok(Number.isFinite(size.pixelRatio));
  }
  for (const budget of [0, -1, NaN, Infinity])
    assert.throws(() => renderDimensions(1280, 720, budget), RangeError);
});

test('games that share a screen share its pixel budget, as the panes of a split screen do', () => {
  assert.equal(screenShare(1_000_000, 1), 1_000_000);
  assert.equal(screenShare(1_000_000, 2), 500_000);
  assert.equal(screenShare(1_000_000, 4), 250_000);
  assert.equal(screenShare(1_000_000, 0), 1_000_000, 'never more than the whole');
  assert.equal(screenShare(1_000_000, 40), 125_000, 'eight at most');
  // a quarter of 1920 × 1080 renders at the scale the whole screen does: four panes cost the GPU what one screen does
  const whole = renderDimensions(1920, 1080, RENDER_BUDGETS.auto);
  const pane = renderDimensions(960, 540, screenShare(RENDER_BUDGETS.auto, 4));
  assert.ok(Math.abs(pane.bufferWidth / 960 - whole.bufferWidth / 1920) < 0.01);
  assert.ok(4 * pane.bufferWidth * pane.bufferHeight <= RENDER_BUDGETS.auto);
  // a quarter of 1280 × 800 about as it is
  assert.ok(renderDimensions(640, 400, screenShare(RENDER_BUDGETS.auto, 4)).bufferWidth >= 630);
});
