/** What the SDK needs from a WebSocket: the browser's, or one passed in (a simulator, a test's). */
export interface WebSocketLike {
    binaryType: string;
    readonly readyState: number;
    readonly bufferedAmount: number;
    /** The subprotocol the server picked. */
    readonly protocol: string;
    onopen: ((event: unknown) => void) | null;
    onmessage: ((event: {
        readonly data: unknown;
    }) => void) | null;
    onclose: ((event: {
        readonly code?: number;
        readonly reason?: string;
    }) => void) | null;
    onerror: ((event: unknown) => void) | null;
    send(data: string | ArrayBuffer | Uint8Array): void;
    close(code?: number, reason?: string): void;
}
export type WebSocketConstructor = new (url: string, protocols?: string | string[]) => WebSocketLike;
export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
interface LocationLike {
    readonly href: string;
    readonly protocol: string;
    readonly host: string;
    readonly origin?: string;
    /** The origins of the frames above this one, nearest first, where the browser has them. */
    readonly ancestorOrigins?: {
        readonly length: number;
        readonly [index: number]: string;
    };
}
export interface PortLike {
    postMessage(message: unknown): void;
    onmessage: ((event: {
        readonly data: unknown;
    }) => void) | null;
    close(): void;
}
export interface MessageEventLike {
    readonly data: unknown;
    readonly origin: string;
    readonly source: unknown;
    readonly ports: readonly PortLike[];
}
type MessageListener = (event: MessageEventLike) => void;
/** A window, as the bridge sees one: this page's, its parent's, or a frame's. */
export interface WindowLike {
    postMessage(message: unknown, targetOrigin: string, transfer?: unknown[]): void;
    addEventListener?(type: 'message', listener: MessageListener): void;
    removeEventListener?(type: 'message', listener: MessageListener): void;
    readonly parent?: WindowLike | null;
}
type ChannelConstructor = new () => {
    readonly port1: PortLike;
    readonly port2: PortLike;
};
interface ResponseLike {
    readonly status: number;
    readonly ok: boolean;
    text(): Promise<string>;
}
export type FetchLike = (url: string, init: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    credentials?: 'same-origin';
}) => Promise<ResponseLike>;
export interface Environment {
    WebSocket(): WebSocketConstructor | undefined;
    fetch(): FetchLike | undefined;
    location(): LocationLike | undefined;
    /** Session storage where the page has a usable one, else null. */
    storage(): StorageLike | null;
    /** This page's window. */
    window(): WindowLike | undefined;
    MessageChannel(): ChannelConstructor | undefined;
    /** Calls fn when the page may have its network back (online, pageshow, visible again); returns the unsubscribe. */
    wake(fn: () => void): () => void;
    /** A monotonic clock, in ms. */
    clock(): number;
    /** The wall clock, in ms since the epoch. */
    now(): number;
}
/** The environment in use. Read its members when needed: tests may replace them. */
export declare const env: Environment;
/** Replaces parts of the environment, for tests; returns a function that puts the browser's back. */
export declare function setEnvironment(parts: Partial<Environment>): () => void;
/** Unreferences a timer where the platform can (Node), so a watchdog never keeps a process alive. */
export declare function unref(timer: unknown): void;
/** n random bytes, as hex. */
export declare function randomHex(n: number): string;
/** Reports a listener's error outside the caller's stack: it shows in the console and can't break the caller's loop. */
export declare function report(error: unknown): void;
export {};
