/**
 * The binary lane as @skalet/net uses it (bin.v1, through the Spaces SDK). Every WebSocket binary message is a frame:
 *
 *   frame    = kind:u8 (0)  message+
 *   message  = channel:u8  peer:u8  lenflags:varint  payload[len]
 *   lenflags = len * 2 + (unreliable ? 1 : 0)              varint: unsigned LEB128; numbers little-endian
 *   peer     to Skalet:   0 everyone else · 255 the leader · 254 the rules · 1–253 a member
 *            from Skalet: the sender's n · 254 the rules · 0 Skalet
 *
 * What zirbel-net's protocol v2 sent as system messages (HELLO, WELCOME, JOIN, LEAVE, AWAY, BACK, HOST, PING, PONG,
 * ERROR) now comes over the SDK's JSON-RPC lane: the hello, space.members, space.leader and space.time.
 */
/** Destination: every other member of the space. */
export declare const ALL = 0;
/** Destination: whoever leads right now. */
export declare const LEADER = 255;
/** Destination, and sender: the space's rules. */
export declare const RULES = 254;
/** The highest member number. */
export declare const MAX_MEMBER = 253;
/** The highest channel. sync() keeps 0 to 15. */
export declare const MAX_CHANNEL = 255;
export declare const LIMITS: {
    /** stream() payloads larger than this are sent reliably instead. */
    readonly unreliablePayload: 1000;
    /** The largest message, until the space's limits say otherwise. */
    readonly message: number;
};
/** a is the same as or newer than b, for 16-bit sequence numbers that wrap around. */
export declare function seqOk(a: number, b: number): boolean;
/** a is newer than b, for 16-bit sequence numbers that wrap around. */
export declare function seqNewer(a: number, b: number): boolean;
/**
 * Steps through the messages of a frame without allocating. After next() returns true, channel, peer, start, end
 * and unreliable describe the current message.
 */
export declare class Cursor {
    buf: Uint8Array;
    pos: number;
    limit: number;
    channel: number;
    peer: number;
    start: number;
    end: number;
    unreliable: boolean;
    reset(buf: Uint8Array, pos: number, limit: number): this;
    /** Moves to the next message. False at the end of the frame, or where it is cut short or malformed. */
    next(): boolean;
}
