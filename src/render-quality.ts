export type RenderMode = 'auto' | 'performance' | 'sharp';
export const RENDER_BUDGETS = { auto: 1_000_000, performance: 650_000, sharp: 1_500_000 } as const;

/**
 * What a tier of quality draws. budget: pixels a frame (renderDimensions). shadowEvery: the shadow map drawn again
 * every frame (1), every other frame (2), or no shadows at all (0). smallShadows: a car's small parts (lamps, bolts,
 * crew) cast shadows too. detailRange: metres from the camera within which another car shows its small parts and its
 * cabin. radarEvery: the HUD's radar drawn every nth frame.
 */
export interface QualityTier {
  readonly budget: number;
  readonly shadowEvery: 0 | 1 | 2;
  readonly smallShadows: boolean;
  readonly detailRange: number;
  readonly radarEvery: number;
}
/**
 * Best first. The game starts high and steps down a tier while frames come too slowly, and back up while they come
 * quickly, so each screen (each pane of a split screen) finds its own: a desktop's 4 panes, an old phone's or a TV
 * browser's single view. The last is the floor: no shadows, small parts only up close.
 */
export const QUALITY_TIERS: readonly QualityTier[] = [
  { budget: RENDER_BUDGETS.auto, shadowEvery: 1, smallShadows: true, detailRange: Infinity, radarEvery: 1 },
  { budget: 825_000, shadowEvery: 1, smallShadows: false, detailRange: 70, radarEvery: 2 },
  { budget: RENDER_BUDGETS.performance, shadowEvery: 2, smallShadows: false, detailRange: 45, radarEvery: 2 },
  { budget: 450_000, shadowEvery: 2, smallShadows: false, detailRange: 30, radarEvery: 3 },
  { budget: 300_000, shadowEvery: 0, smallShadows: false, detailRange: 18, radarEvery: 4 },
];
const LAST = QUALITY_TIERS.length - 1;
/** Performance is a fixed tier; sharp the best, at more pixels. */
const PERFORMANCE_TIER = 2;
const SHARP: QualityTier = { ...QUALITY_TIERS[0]!, budget: RENDER_BUDGETS.sharp };

export function isRenderMode(value: unknown): value is RenderMode {
  return value === 'auto' || value === 'performance' || value === 'sharp';
}

/** CSS pixels are sufficient on Retina screens; bound GPU work by total pixels, not screen height. */
export function renderDimensions(width: number, height: number, budget: number) {
  if (!Number.isFinite(budget) || budget < 1) throw new RangeError('Invalid render pixel budget');
  const bounded = (size: number) =>
    Math.max(1, Math.min(16_384, Math.floor(Number.isFinite(size) ? size : 1)));
  const w = bounded(width);
  const h = bounded(height);
  const pixelRatio = Math.min(1, Math.sqrt(budget / (w * h)));
  return {
    width: w,
    height: h,
    pixelRatio,
    bufferWidth: Math.max(1, Math.floor(w * pixelRatio)),
    bufferHeight: Math.max(1, Math.floor(h * pixelRatio)),
  };
}

/**
 * One game's share of the budget where `games` draw on the screen at once, each in a pane of its own (a host's split
 * screen): together they draw no more than one game on the whole screen would.
 */
export function screenShare(budget: number, games: number): number {
  const n = Number.isFinite(games) ? Math.min(8, Math.max(1, Math.floor(games))) : 1;
  return budget / n;
}

/** Slower than this on average, a tier comes down; much slower, two. Quicker than FAST, one goes back up. */
const SLOW = 1 / 45,
  VERY_SLOW = 1 / 25,
  FAST = 1 / 56;

/**
 * The tier a screen plays at, from the frame times it measures: no guess from the browser or the device. Frames are
 * averaged over half a second. Two seconds of slow ones take a tier down (two at once when very slow), and a stretch of
 * quick ones brings one back: 8 s at first, twice as long each time a tier brought back proved too much (it came down
 * again within 15 s), up to a minute, so a screen on the edge doesn't keep changing. After each change the frames of
 * the next 3 s don't count: a change can stall a frame or two (shaders for shadows on or off).
 * `start` is the tier to try first.
 */
export function createRenderQuality(start = 0) {
  let mode: RenderMode = 'auto';
  const first = Math.min(LAST, Math.max(0, Math.floor(start) || 0));
  let level = first;
  let seconds = 0;
  let frames = 0;
  let slowSeconds = 0;
  let fastSeconds = 0;
  let cooldown = 0;
  let upWait = 8;
  let sinceUp = Infinity;
  function resetWindow(): void {
    seconds = frames = slowSeconds = fastSeconds = 0;
  }
  function setMode(next: RenderMode): void {
    if (!isRenderMode(next)) throw new RangeError('Unknown render mode');
    if (next === mode) return;
    mode = next;
    level = first;
    cooldown = 0;
    upWait = 8;
    resetWindow();
  }
  function step(by: number): boolean {
    const next = Math.min(LAST, Math.max(0, level + by));
    if (next === level) return false;
    if (by > 0 && sinceUp < 15) upWait = Math.min(60, upWait * 2);
    if (by < 0) sinceUp = 0;
    level = next;
    cooldown = 3;
    resetWindow();
    return true;
  }
  /** A frame of `dt` seconds; active while the game draws its scene (not paused, not hidden). Whether the tier changed. */
  function observe(dt: number, active: boolean): boolean {
    if (mode !== 'auto' || !active || !Number.isFinite(dt) || dt <= 0 || dt > 0.5) {
      resetWindow();
      return false;
    }
    sinceUp += dt;
    if (cooldown > 0) {
      cooldown = Math.max(0, cooldown - dt);
      return false;
    }
    seconds += dt;
    frames++;
    if (seconds < 0.5) return false;
    const average = seconds / frames,
      span = seconds;
    seconds = frames = 0;
    if (average > SLOW) {
      slowSeconds += span;
      fastSeconds = 0;
      if (average > VERY_SLOW && slowSeconds >= 1) return step(2);
      if (slowSeconds >= 2) return step(1);
    } else if (average < FAST) {
      fastSeconds += span;
      slowSeconds = 0;
      if (fastSeconds >= upWait) return step(-1);
    } else slowSeconds = fastSeconds = 0;
    return false;
  }
  return {
    setMode,
    observe,
    get mode(): RenderMode {
      return mode;
    },
    /** The tier's place in QUALITY_TIERS (0 the best); performance's, or 0 for sharp. */
    get level(): number {
      return mode === 'auto' ? level : mode === 'performance' ? PERFORMANCE_TIER : 0;
    },
    get tier(): QualityTier {
      if (mode === 'sharp') return SHARP;
      return QUALITY_TIERS[mode === 'performance' ? PERFORMANCE_TIER : level] ?? SHARP;
    },
    get budget(): number {
      return this.tier.budget;
    },
  };
}
