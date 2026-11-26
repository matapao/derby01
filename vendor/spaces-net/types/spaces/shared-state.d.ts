import type { Json } from './types.ts';
/** What a value over the bounds is rejected with, as invalid-action. */
export declare const STATE_REJECTED = "Send a compact JSON state.";
/**
 * Whether value is bounded JSON: plain objects and arrays without holes, finite numbers, at most 256 values in all
 * (the root and every container count), nested at most 8 below the root, strings up to 2048 and keys up to 128
 * UTF-16 units. Zirbel's boundedJson (packages/sdk/bounded.ts).
 */
export declare function boundedJson(value: unknown, depth?: number, budget?: {
    remaining: 256;
}): boolean;
/** A config's stateChars, or the default; throws for one out of range. */
export declare function stateChars(value: unknown): number;
export declare class SharedState {
    #private;
    constructor(chars?: number);
    /** A participant joined: its value, once it sets one, takes its place in the order. */
    join(member: string): void;
    /** A participant left for good: its value goes. */
    leave(member: string): void;
    /** member's new value: null when taken, else the rejection's message. */
    act(member: string, value: unknown): string | null;
    /** Whether the state changed since the last tick. */
    tick(): boolean;
    /** The state: a fresh object, keyed by member id in join order. */
    snapshot(): Json;
}
