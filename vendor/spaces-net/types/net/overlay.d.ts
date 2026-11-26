/**
 * A small stats overlay in a corner of the page: round trip, jitter, bytes each way and drops, twice a second.
 * Its style is set on the element itself, so it needs nothing from a sandboxed frame but a document.
 */
import type { Connection } from './connection.ts';
/** Shows net's stats until the returned function is called. line adds a first line, such as the mode and role. */
export declare function overlay(net: Connection, line?: () => string): () => void;
