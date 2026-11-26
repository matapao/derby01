/** A blend point between two snapshots: draw a + (b - a) * t. */
export interface Sample<T> {
    a: T;
    b: T;
    t: number;
    /** ms past the newest snapshot (then a and b are both the newest). */
    over: number;
}
/**
 * Snapshot interpolation: push states stamped with hub time as they arrive, then sample a little
 * in the past (net.now() minus about 1.5 snapshot intervals) to draw others smoothly.
 * The sample object is reused: read it before the next call.
 */
export declare class Interp<T> {
    private readonly size;
    private readonly times;
    private readonly values;
    private head;
    private count;
    private out;
    constructor(size?: number);
    /** Adds a state stamped with hub time t. States not newer than the newest are ignored. */
    push(t: number, v: T): boolean;
    /** Where to draw at hub time t, or null before the first state. */
    sample(t: number): Sample<T> | null;
    newest(): T | null;
    clear(): void;
}
export declare function lerp(a: number, b: number, t: number): number;
