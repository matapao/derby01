type Listener = (...args: never[]) => void;
/**
 * Typed events: on(name, fn) and off(name, fn). The listener list is replaced on every change,
 * so emitting never allocates and a listener may remove itself while it runs. A listener that
 * throws is reported, and the others still run.
 */
export declare class Emitter<E extends {
    [K in keyof E]: Listener;
}> {
    private handlers;
    on<K extends keyof E>(name: K, fn: E[K]): this;
    off<K extends keyof E>(name: K, fn: E[K]): this;
    protected listeners<K extends keyof E>(name: K): readonly E[K][];
    protected emit<K extends keyof E>(name: K, ...args: Parameters<E[K]>): void;
}
export {};
