import type { BinaryTo } from './types.ts';
/** A JSON-RPC message (an act has its seq and action text), or a reliable binary message. */
export type Waiting = {
    readonly text: string;
    readonly size: number;
    readonly seq?: number;
    readonly action?: string;
} | {
    readonly to: BinaryTo;
    readonly channel: number;
    readonly bytes: Uint8Array;
    readonly size: number;
};
/** The SDK's name for a peer byte. */
export declare const toOf: (peer: number) => BinaryTo;
export declare class Outbox {
    #private;
    /** An act went on the live link: it is kept until Skalet acks it. */
    sent(seq: number, text: string, size: number, action: string): void;
    /** While the link is down: keeps what was sent, or says there is no room. */
    hold(w: Waiting): boolean;
    /** Skalet has every act up to ack. */
    settle(ack: number): void;
    /** A rejected act: its action's text, no longer waited for. */
    take(seq: number): string | undefined;
    /** The link dropped: acts Skalet may not have had wait again, before anything sent from now on. */
    lost(): void;
    /** The link is back: what waited, in order, without the acts Skalet already has. */
    drain(ack: number): Waiting[];
    clear(): void;
}
