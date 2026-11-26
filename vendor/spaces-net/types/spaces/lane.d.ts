import type { BinaryLane, BinaryListener, BinaryStats, BinaryTo, Bytes } from './types.ts';
/** Where a lane's frames go: a socket, a loopback, a parent page. */
export interface LaneSink {
    online(): boolean;
    /** Bytes the socket has not sent yet. */
    buffered(): number;
    maxPayload(): number;
    frame(bytes: Uint8Array): void;
    /** While offline: keeps a reliable message for when the link is back; false when there is no room. */
    hold(peer: number, channel: number, bytes: Uint8Array): boolean;
}
export interface Message {
    readonly channel: number;
    readonly peer: number;
    readonly unreliable: boolean;
    readonly start: number;
    readonly end: number;
}
/** Each message in b from start to end; stops where the bytes are cut short or malformed. */
export declare function messages(b: Uint8Array, start: number, end: number): Generator<Message>;
export declare class Lane implements BinaryLane {
    #private;
    readonly stats: BinaryStats;
    constructor(sink: LaneSink);
    send(to: BinaryTo, channel: number, bytes: Bytes): void;
    stream(to: BinaryTo, channel: number, bytes: Bytes): void;
    on(event: 'message', listener: BinaryListener): () => void;
    flush(): void;
    /** A frame from Skalet. */
    receive(frame: Uint8Array): void;
    /** The space is over: nothing more is sent or heard. */
    end(): void;
}
