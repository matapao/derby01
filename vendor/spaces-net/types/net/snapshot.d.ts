/**
 * snapshot and predict: the leader steps the app and sends each member what changed, entity by entity, since the last
 * state that member confirmed (and everything when it has confirmed none, or every so often). The others send their
 * input and draw the leader's states a little in the past. predict also moves this screen's own member at once, and
 * replays the inputs the leader hasn't applied yet on top of each state it sends. The leader applies each member's
 * inputs one a tick, two while more than DEPTH wait; with none waiting, the member keeps its last input. Observers
 * get the states and send only their confirmations.
 *
 *   STATE  leader to member   u8 flags (1 changes since a base, 2 inputs applied), u16 seq, [u16 base], f64 time,
 *                             [u16 last input applied], varint n, n x (str key, bytes entity), varint m, m x str key gone
 *   INPUT  member to leader   u8 flags (1 ack), [u16 newest state in], u16 first input's seq, u8 n, n inputs
 */
import { Reader } from './codec.ts';
import { type Ctx, type Mode } from './hooks.ts';
export declare class Snapshots implements Mode {
    #private;
    constructor(c: Ctx, predicting: boolean);
    online(prev: number): void;
    role(): void;
    peer(id: number): void;
    leave(id: number): void;
    message(from: number, type: number, r: Reader): void;
    frame(_now: number, dt: number): void;
    offline(gone: number[]): void;
}
