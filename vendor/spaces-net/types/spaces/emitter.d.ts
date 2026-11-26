type Listener = (...args: never[]) => void;
export declare class Emitter<E extends {
    [K in keyof E]: Listener;
}> {
    #private;
    on<K extends keyof E>(name: K, listener: E[K]): () => void;
    emit<K extends keyof E>(name: K, ...args: Parameters<E[K]>): void;
    /** Forgets every listener: the space has ended. */
    clear(): void;
}
export {};
