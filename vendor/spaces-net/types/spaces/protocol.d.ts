/** The protocol's major version, in the hello and its result. */
export declare const PROTOCOL = 1;
/** On the page's own front, for the WebSocket and the HTTP calls. */
export declare const PATH = "/.skalet/spaces";
export declare const SUBPROTOCOL: {
    readonly bin: 'skalet.spaces.v1.bin';
    readonly json: 'skalet.spaces.v1.json';
};
export declare const CLIENT: {
    readonly name: 'skalet-spaces';
    readonly version: '0.1.0';
};
export declare const FEATURE: {
    readonly members: 'members.v1';
    readonly state: 'state.v1';
    readonly delta: 'state.delta.v1';
    readonly bin: 'bin.v1';
    readonly leader: 'leader.v1';
    readonly time: 'time.v1';
};
/**
 * The binary lane's peer byte. To Skalet: everyone else, the leader, the rules, or a member's n. From Skalet: the
 * sender's n, the rules, or Skalet itself.
 */
export declare const PEER: {
    readonly all: 0;
    readonly skalet: 0;
    readonly rules: 254;
    readonly leader: 255;
    readonly maxMember: 253;
};
/** WebSocket close codes from Skalet. */
export declare const CLOSE: {
    readonly left: 1000;
    readonly stopping: 1001;
    readonly binaryOnJson: 1003;
    readonly invalidJson: 1007;
    readonly policy: 1008;
    readonly tooBig: 1009;
    readonly replaced: 4001;
    readonly closed: 4002;
    readonly expired: 4003;
};
/** The JSON-RPC error codes, by the word Skalet puts in their data.code. */
export declare const ERROR: {
    readonly parse: -32700;
    readonly 'invalid-request': -32600;
    readonly 'method-not-found': -32601;
    readonly 'invalid-params': -32602;
    readonly protocol: -32010;
    readonly expired: -32011;
    readonly full: -32012;
    readonly forbidden: -32013;
    readonly closed: -32014;
    readonly rate: -32015;
    readonly unavailable: -32016;
};
/** What a client assumes until the hello's result gives the space's own limits: the values Zirbel declares. */
export declare const DEFAULT_LIMITS: {
    readonly jsonBytes: 16384;
    readonly binaryBytes: 1048576;
    readonly messagesPerSecond: 60;
};
/** After a lost link: 450 ms × the attempt, at most 5 s apart, at most 8 attempts. */
export declare const RECONNECT: {
    readonly stepMs: 450;
    readonly maxMs: 5000;
    readonly attempts: 8;
};
/** A member's name: 1 to 24 characters (code points). */
export declare const NAME_MAX = 24;
/** The name an invite joins with when the page gives none, and a local space's member's. */
export declare const DEFAULT_NAME = "Guest";
/** A space's id: 12 lowercase hex digits. */
export declare const SPACE_ID: RegExp;
/** space.rejected's codes, and space.closed's reasons. */
export declare const REJECT_CODES: readonly string[];
export declare const CLOSED_REASONS: readonly string[];
/** shared-state-v1's id, the one rules a local space can run. */
export declare const SHARED_STATE = "shared-state-v1";
