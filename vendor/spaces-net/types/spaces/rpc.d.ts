/**
 * Why something failed: code is the word Skalet put in an error's data.code (expired, full, forbidden, closed…), or
 * the SDK's own: connection (the socket closed or never answered), ended (the space is over), invalid (a bad link).
 */
export declare class SpaceError extends Error {
    readonly name = "SpaceError";
    readonly code: string;
    /** The JSON-RPC error code, for an error from Skalet. */
    readonly rpc: number | undefined;
    constructor(code: string, message: string, rpc?: number);
}
export type Incoming = {
    readonly kind: 'result';
    readonly id: number;
    readonly result: unknown;
} | {
    readonly kind: 'error';
    readonly id: number;
    readonly error: SpaceError;
} | {
    readonly kind: 'notification';
    readonly method: string;
    readonly params: Record<string, unknown>;
};
export declare function request(id: number, method: string, params?: unknown): string;
/** space.act, around an action already in JSON text. */
export declare function actMessage(seq: number, action: string): string;
/** space.send, around data already in JSON text. */
export declare function sendMessage(to: 'all' | 'leader' | number, channel: number, data: string): string;
export declare function record(value: unknown): Record<string, unknown> | null;
/** One message from Skalet, or null for anything else. */
export declare function parse(text: string): Incoming | null;
