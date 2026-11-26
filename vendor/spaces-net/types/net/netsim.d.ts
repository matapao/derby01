/**
 * A network simulator for trying an app on a bad link: a WebSocket that adds delay, jitter, loss and a bandwidth cap.
 * Pass it to connect() or spaces.join() as WebSocket, or turn it on in sync() from the page's address:
 * ?net=lag:120,jitter:30,loss:5,kbps:256. Frames keep their order, as on a real WebSocket. Loss drops only unreliable
 * binary messages (stream()), never reliable ones, nor JSON-RPC text frames such as the clock's. Closing is not
 * delayed.
 */
import type { WebSocketConstructor } from '../spaces/index.ts';
export interface NetSim {
    /** Added round trip in ms, half each way. */
    readonly lag?: number;
    /** Up to this many ms more each way, at random. */
    readonly jitter?: number;
    /** Percent of unreliable binary messages dropped, each way. */
    readonly loss?: number;
    /** Kilobits per second each way; frames queue behind each other. */
    readonly kbps?: number;
}
export interface NetOptions extends NetSim {
    /** Shows the stats overlay. */
    readonly stats?: boolean;
}
/** A simulated WebSocket class; lost counts the messages it dropped. */
export type SimSocket = WebSocketConstructor & {
    lost: number;
};
export declare function netsim(o: NetSim, WebSocket?: WebSocketConstructor): SimSocket;
/**
 * What ?net= in a page's address asks for: lag, jitter, loss and kbps as name:number, and stats, separated by
 * commas. null when the address has none.
 */
export declare function netParams(search?: string): NetOptions | null;
/** Whether o asks for any simulated trouble. */
export declare function troubled(o: NetSim | null | undefined): o is NetSim;
