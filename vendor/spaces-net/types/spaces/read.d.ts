import type { Limits, Member, MemberInfo } from './types.ts';
/** A whole number of 0 or more, or null. */
export declare function whole(value: unknown): number | null;
export declare function readMemberInfo(value: unknown): MemberInfo | null;
/** A members list, or null when it is not one. */
export declare function readMembers(value: unknown): readonly Member[] | null;
export declare function readLimits(value: unknown): Limits;
/** A space's rules: {id} as a hello's result has them, or the id alone as a space's summary does. */
export declare function readRules(value: unknown): {
    readonly id: string | null;
};
export interface Hello {
    readonly features: readonly string[];
    readonly member: MemberInfo;
    readonly resume: string;
    readonly ack: number;
    readonly leader: number | null;
    readonly rules: {
        readonly id: string | null;
    };
    readonly limits: Limits;
    readonly time: number;
}
/** The hello's result, or null when it isn't one this SDK can use. */
export declare function readHello(value: unknown): Hello | null;
