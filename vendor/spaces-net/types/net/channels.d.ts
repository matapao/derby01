import type { Connection } from './connection.ts';
import { type Codec } from './pack.ts';
export type ChannelListener = (value: unknown, from: number, reliable: boolean) => void;
export interface Channels<N extends string = string> {
    /** Each name's channel. */
    readonly types: Readonly<Record<N, number>>;
    /** Reliable and ordered. to: ALL (the default), LEADER or a member. */
    send(name: N, value?: unknown, to?: number): void;
    /** Unreliable, latest wins. */
    stream(name: N, value?: unknown, to?: number): void;
    on(name: N, fn: ChannelListener): this;
    off(name: N, fn: ChannelListener): this;
    /** Stops listening on the connection. */
    close(): void;
}
export interface ChannelOptions {
    /** The first name's channel; the others follow it. Default 0 (sync() gives its apps 16 and up). */
    readonly first?: number;
    /** How values are written. Default pack (binary); json for JSON text. */
    readonly codec?: Codec;
}
export declare function channels<N extends string>(net: Connection, names: readonly N[], options?: ChannelOptions): Channels<N>;
