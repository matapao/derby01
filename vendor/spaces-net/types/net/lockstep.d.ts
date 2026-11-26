/**
 * lockstep: every member steps the same app with everyone's input for each tick. A member sends its input for tick
 * t + delay when it steps t, so it is there by the time anyone needs it, and a tick waits until every member's input
 * for it is in. A member's first delay ticks have no input (null). The leader decides when members join and leave,
 * at a tick no member has reached, and gives a newcomer the state at its first tick with the inputs it holds from then
 * on; an observer gets the state at the next tick and steps along without input. Every check ticks, each member sends
 * the leader its checksum; one that differs is drift.
 *
 *   INPUT   member to all      varint tick, input
 *   MEMBER  leader to all      u8 kind (1 join, 2 leave), u8 member, varint tick it takes effect
 *   WANT    member to leader   send me the state
 *   CHUNK   leader to member   pack { t: tick, m: [member, first tick], c: [tick, member, kind] to come,
 *                                     i: [tick, member, input], w: state }
 *   CHECK   member to leader   varint tick, f64 checksum
 *   DRIFT   leader to member   varint tick
 */
import { Reader } from './codec.ts';
import { type Ctx, type Mode } from './hooks.ts';
export declare class Lockstep implements Mode {
    #private;
    constructor(c: Ctx);
    online(prev: number): void;
    role(): void;
    peer(): void;
    leave(id: number): void;
    message(from: number, type: number, r: Reader): void;
    frame(_now: number, dt: number): void;
    offline(): void;
}
