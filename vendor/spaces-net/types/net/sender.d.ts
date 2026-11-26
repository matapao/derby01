/**
 * The sending half of a connection. Messages go to the Spaces SDK's binary lane, which sends what one task sent as one
 * frame, reliable messages first. A message to yourself goes round through the loopback queue; before the space is
 * joined, and with autoFlush off, messages wait here until flush().
 */
import type { BinaryLane } from '../spaces/index.ts';
import { Writer, type Payload } from './codec.ts';
import type { ConnectionEvents } from './connection.ts';
import { Emitter } from './emitter.ts';
export declare abstract class Sender extends Emitter<ConnectionEvents> {
    #private;
    id: number;
    leaderId: number;
    connected: boolean;
    maxMsg: number;
    /** The SDK's binary lane, once in the space. */
    protected bin: BinaryLane | null;
    /** stream() messages this side dropped, offline. */
    protected dropped: number;
    constructor(loopback: boolean, autoFlush: boolean);
    begin(): Writer;
    send(to: number, channel: number, data?: Payload): void;
    stream(to: number, channel: number, data?: Payload): void;
    flush(): void;
    protected dispatch(from: number, channel: number, b: Uint8Array, s: number, e: number, reliable: boolean): void;
}
