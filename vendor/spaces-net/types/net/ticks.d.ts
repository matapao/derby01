/**
 * Fixed ticks from frames: each frame adds the time since the one before (from the frames' own timestamps), and
 * the ticks due are taken from it. What is left over says how far the frame is between the last tick and the next
 * (alpha), for drawing between the two.
 */
export declare class Ticks {
    #private;
    /** ms a tick. */
    readonly ms: number;
    constructor(perSecond: number);
    /** Starts again from no time owed. */
    reset(): void;
    /** A frame, dt ms after the one before. */
    add(dt: number): void;
    /** Whether a tick is due. */
    get due(): boolean;
    take(): void;
    /** How far this frame is from the last tick to the next, 0 to 1. */
    get alpha(): number;
}
