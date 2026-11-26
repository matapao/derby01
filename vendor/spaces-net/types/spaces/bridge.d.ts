import { type WindowLike } from './env.ts';
import type { Space } from './types.ts';
/** The tag of the bridge's window messages, and its version. */
export declare const BRIDGE: {
    readonly key: 'skalet.spaces';
    readonly version: 1;
};
/** An iframe element, as the bridge sees one. */
export interface FrameLike {
    readonly contentWindow: WindowLike | null;
    readonly src?: string;
    getAttribute?(name: string): string | null;
}
export declare function bridge(frame: FrameLike, space: Space): () => void;
