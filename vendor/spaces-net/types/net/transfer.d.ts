/**
 * A whole state for a newcomer, in reliable chunks within the space's message limit: each chunk is its transfer's
 * number, its index and the count, then its bytes. Reliable messages from one member arrive in order, so the
 * receiver only appends.
 */
import { type Reader } from './codec.ts';
import type { Connection } from './connection.ts';
export declare function sendChunks(net: Connection, type: number, to: number, id: number, bytes: Uint8Array): void;
export declare class Assembler {
    #private;
    /** Adds a chunk; returns the whole once its last chunk is in. A newer transfer replaces one in progress. */
    add(r: Reader): Uint8Array | null;
}
