import { type WebSocketConstructor, type WebSocketLike } from './env.ts';
import { SpaceError } from './rpc.ts';
/** The SDK's own close code for a link it gave up on. */
export declare const GAVE_UP = 4000;
export interface SocketHandlers {
    open(socket: Socket): void;
    notification(socket: Socket, method: string, params: Record<string, unknown>): void;
    binary(socket: Socket, frame: Uint8Array): void;
    closed(socket: Socket, code: number, reason: string): void;
}
/** How a request's answer is taken: at once, in the handler of the message that brought it. */
export type Answer = (error: SpaceError | null, result: unknown) => void;
export declare class Socket {
    #private;
    readonly ws: WebSocketLike;
    /** When the socket last heard anything, by env.clock(). */
    lastRx: number;
    constructor(url: string, binary: boolean, WS: WebSocketConstructor, on: SocketHandlers);
    /** The server picked the binary subprotocol. */
    get binary(): boolean;
    get closed(): boolean;
    send(data: string | Uint8Array): void;
    /** A request whose answer done takes at once, before any message after it is handled. */
    call(method: string, params: unknown, done: Answer): void;
    request(method: string, params?: unknown): Promise<unknown>;
    /** Closes the socket from this side, at once: the space hears it as closed with code. */
    close(code: number, reason: string): void;
}
