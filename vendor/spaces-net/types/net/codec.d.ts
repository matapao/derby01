/** UTF-8 byte length of s. A lone surrogate counts as U+FFFD, as TextEncoder writes it. */
export declare function utf8len(s: string): number;
/** Writes s as UTF-8 at b[p], which must have room for utf8len(s) bytes, and returns the end. */
export declare function utf8write(s: string, b: Uint8Array, p: number): number;
/** A growable byte writer. Every method chains. */
export declare class Writer {
    buf: Uint8Array;
    pos: number;
    constructor(size?: number);
    reset(): this;
    /** Makes room for n more bytes. */
    ensure(n: number): this;
    u8(v: number): this;
    i8(v: number): this;
    bool(v: boolean): this;
    u16(v: number): this;
    i16(v: number): this;
    u32(v: number): this;
    i32(v: number): this;
    f32(v: number): this;
    f64(v: number): this;
    /** Unsigned LEB128 for whole numbers 0 to 2^53 - 1: one byte below 128. */
    varint(v: number): this;
    /** Signed varint (zigzag): small negative numbers stay small. */
    svarint(v: number): this;
    /** A string: its UTF-8 byte length as a varint, then the bytes. */
    str(s: string): this;
    /** Bytes as they are, no length. */
    raw(bytes: Uint8Array): this;
    /** Bytes with their length as a varint. */
    bytes(bytes: Uint8Array): this;
    /** v in [min, max] as 16 bits: a position to about 1/65535 of the range. */
    q16(v: number, min: number, max: number): this;
    /** v in [min, max] as 8 bits. */
    q8(v: number, min: number, max: number): this;
    /** What has been written so far, as a view (no copy). */
    view(): Uint8Array;
}
/**
 * Reads buf from pos up to end. Reading past the end yields zeros (and empty strings) and makes
 * overrun true, so a malformed message can't throw in the middle of a frame loop: check overrun,
 * or left(), where it matters.
 */
export declare class Reader {
    buf: Uint8Array;
    pos: number;
    end: number;
    constructor(buf?: Uint8Array, pos?: number, end?: number);
    set(buf: Uint8Array, pos?: number, end?: number): this;
    /** Bytes not yet read. */
    left(): number;
    /** True once a read went past the end: everything read from then on was zeros. */
    get overrun(): boolean;
    skip(n: number): this;
    u8(): number;
    i8(): number;
    bool(): boolean;
    u16(): number;
    i16(): number;
    i32(): number;
    u32(): number;
    f32(): number;
    f64(): number;
    varint(): number;
    svarint(): number;
    str(): string;
    /** n bytes as a view (no copy). Copy them if you keep them after the message handler returns. */
    raw(n: number): Uint8Array;
    bytes(): Uint8Array;
    q16(min: number, max: number): number;
    q8(min: number, max: number): number;
    /** The bytes not yet read, as a view. */
    rest(): Uint8Array;
    /** The bytes not yet read, as UTF-8 text. */
    text(): string;
}
/** What send() and stream() take. */
export type Payload = Writer | Uint8Array | ArrayBuffer | ArrayBufferView | string;
/** The bytes of a non-string payload, as a view (no copy). */
export declare function toBytes(data: Exclude<Payload, string> | null | undefined): Uint8Array;
