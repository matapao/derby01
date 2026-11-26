/**
 * actions and events: an ordered log the leader keeps. A member sends its action to the leader, the leader checks it
 * (validate), numbers it and sends it to everyone, and every member applies it in that order (apply), the leader too.
 * Members joining and leaving are entries as well; observers are never members of the log, and their actions are
 * never taken. A newcomer asks for the state and gets it in chunks, with the number of the last entry in it, and
 * applies the entries after that one. events: the leader also runs the app (simulate), and what its app changes, it
 * changes through actions too.
 *
 *   ACT     member to leader   varint n (the member's own count), action
 *   LOG     leader to all      varint seq, u8 kind (0 action, 1 join, 2 leave), u8 member, [varint n, action]
 *   REJECT  leader to member   varint n: the member's actions up to n are settled
 *   WANT    member to leader   send me the state
 *   CHUNK   leader to member   pack { s: seq, m: members, l: [member, n] pairs, w: state, b: 1 when the state is bytes }
 */
import { Reader } from './codec.ts';
import { type Ctx, type Mode } from './hooks.ts';
export declare class Log implements Mode {
    #private;
    constructor(c: Ctx, sim: boolean);
    act(a: unknown): void;
    online(prev: number): void;
    role(): void;
    peer(): void;
    leave(id: number): void;
    message(from: number, type: number, r: Reader): void;
    frame(): void;
    offline(): void;
}
