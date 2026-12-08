import type * as ZN from '/.skalet/net.js';
import { localName, playerName, playerTag, seatLabel } from './protocol.ts';

type NetModule = typeof ZN;

export interface Session {
  readonly zn: NetModule;
  readonly net: ZN.Connection;
}
export let session: Session | null = null;

export const getSession = (): Session | null => session;
/** This screen's seat in the room (its member's number in the space), or 0 offline. */
export const mySeat = (): number => session?.net.id ?? 0;
/** The other players' seats: the other members of the space. */
export function peerSeats(): number[] {
  return session ? [...session.net.peers.keys()].filter((id) => id !== session!.zn.RULES) : [];
}

/** What a seat in this room is called ("P3"), counted from its number, so every screen shows the same. */
export function seatName(seat: number): string {
  return session ? seatLabel(seat) : '';
}

/**
 * A player's name, for the lists, the HUD, the tags and the kill feed alike (name and tag are the same): online
 * after their screen's seat (P3, and P3b for that screen's second player), offline after their place on this
 * screen (P1, P2). Players are counted, never named.
 */
export function nameOf(p: number, i: number): { name: string; tag: string } {
  const seat = session ? seatName(p) : localName(i),
    k = session ? i : 0;
  return { name: playerName(seat, k), tag: playerTag(seat, k) };
}

export function setSession(value: Session | null): void {
  session = value;
}
export let lastSetup: Record<string, unknown> | null = null;
export function setLastSetup(value: Record<string, unknown> | null): void {
  lastSetup = value;
}
