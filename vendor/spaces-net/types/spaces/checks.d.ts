import type { BinaryTo, Json, Role, To } from './types.ts';
/** A member's n: 1 to 253. */
export declare function isMemberNumber(n: unknown): n is number;
export declare function checkTo(to: unknown): To;
export declare function checkBinaryTo(to: unknown): BinaryTo;
/** The peer byte for a destination. */
export declare function peerOf(to: BinaryTo): number;
export declare function checkChannel(channel: unknown): number;
export declare function checkName(name: unknown): string;
export declare function checkRole(role: unknown): Role;
/** value as compact JSON text; throws for what JSON can't carry. */
export declare function jsonText(value: unknown): string;
/** value as JSON: a copy, the way it arrives on the other side. */
export declare function asJson(value: unknown): Json;
export declare function utf8Length(text: string): number;
/** The bytes of a payload, as a view (no copy). */
export declare function toBytes(bytes: unknown): Uint8Array;
