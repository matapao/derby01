import { type Link } from './link.ts';
import type { BinaryLane, Json, JoinOptions, Limits, Member, MemberInfo, Snapshot, Space, SpaceEvents, SpaceTime, Status, To } from './types.ts';
export declare class RemoteSpace implements Space {
    #private;
    readonly id: string;
    readonly local = false;
    member: MemberInfo;
    members: readonly Member[];
    state: Json;
    leader: number | null;
    rules: {
        readonly id: string | null;
    };
    status: Status;
    features: readonly string[];
    limits: Limits;
    readonly binary?: BinaryLane;
    private constructor();
    /** Joins the space a link names: with this page's resume token where it has one, else the link's credential. */
    static join(link: Link, options: JoinOptions): Promise<RemoteSpace>;
    on<K extends keyof SpaceEvents>(event: K, listener: SpaceEvents[K]): () => void;
    act(action: unknown): void;
    send(to: To, channel: number, data: unknown): void;
    resync(): Promise<Snapshot>;
    time(): Promise<SpaceTime>;
    /**
     * space.leave, then the socket closes at once with 1000: Skalet reads the request before the close, and a page that
     * is going away can't wait for the answer.
     */
    leave(): Promise<void>;
}
