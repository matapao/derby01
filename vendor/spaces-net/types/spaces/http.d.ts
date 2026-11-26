import type { OpenOptions, Opened, SpaceInfo } from './types.ts';
export declare function open(options: OpenOptions): Promise<Opened>;
export declare function info(options?: {
    readonly link?: string;
}): Promise<SpaceInfo>;
