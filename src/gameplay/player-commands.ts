export interface AskingPlayer {
  localIndex?: number;
}
export type PlayerRequest = { a: 'switch'; to?: 1 | 2 } | { a: 'unjam' | 'sync' };
export type IndexedRequest = PlayerRequest & { i: number };

/** A player's asks to the host, by their index on this screen. */
export function createPlayerCommands(send: (request: IndexedRequest) => void) {
  const ask = (human: AskingPlayer, request: PlayerRequest): void =>
    send({ i: human.localIndex ?? 0, ...request });
  return { ask };
}
