import type { Link } from './link.ts';
import type { JoinOptions } from './types.ts';
export type Credential = {
    readonly resume: string;
} | {
    readonly ticket: string;
} | {
    readonly invite: string;
    readonly name: string;
    readonly role: 'participant' | 'observer';
};
/** The link's own credential: its ticket, else its invite; null when it has neither. */
export declare function linkCredential(link: Link, o: JoinOptions): Credential | null;
/** space.hello's params. */
export declare function helloParams(space: string, credential: Credential, o: JoinOptions): Record<string, unknown>;
