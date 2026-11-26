import { Lane } from './lane.ts';
import type { JoinOptions, Json, Limits, Member, MemberInfo, Snapshot, Space, SpaceEvents, SpaceTime, Status, To } from './types.ts';
export declare class LocalSpace implements Space {
    #private;
    readonly id: string;
    readonly local = true;
    readonly member: MemberInfo;
    readonly members: readonly Member[];
    state: Json;
    readonly leader = 1;
    readonly rules: {
        readonly id: string | null;
    };
    status: Status;
    readonly features: readonly string[];
    readonly limits: Limits;
    readonly binary: Lane;
    constructor(options: JoinOptions);
    on<K extends keyof SpaceEvents>(event: K, listener: SpaceEvents[K]): () => void;
    act(action: unknown): void;
    send(to: To, channel: number, data: unknown): void;
    resync(): Promise<Snapshot>;
    time(): Promise<SpaceTime>;
    leave(): Promise<void>;
}
