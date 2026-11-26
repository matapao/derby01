/**
 * Codecs for plain values: pack, compact binary and exact (the default everywhere sync() and channels() send
 * values); pack32, the same with 32-bit floats; and json, JSON text for apps that prefer it. A codec's read must
 * stop where its write ended, so several values can follow each other in one message.
 */
import type { Reader, Writer } from './codec.ts';
export interface Codec<T = unknown> {
    write(w: Writer, value: T): void;
    read(r: Reader): T;
}
/** Binary and exact: numbers keep every bit, small whole numbers take one byte, keys and strings are UTF-8. */
export declare const pack: Codec;
/**
 * pack with 32-bit floats: a number that isn't whole keeps about 7 digits, in 5 bytes instead of 9. Whole numbers
 * stay exact. For states that only draw, such as a physics simulation's.
 */
export declare const pack32: Codec;
/** JSON text, for apps that prefer it: what JSON.stringify keeps, and nothing else. */
export declare const json: Codec;
