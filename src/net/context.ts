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

/** Zirbel's controls in the game's frame (zirbel.controls): its places, and word of when they change. */
interface ZirbelPlaces {
  places?: unknown;
  on?: (event: 'places', listener: () => void) => unknown;
}
const zirbelControls = (): ZirbelPlaces | undefined =>
  (globalThis as { zirbel?: { controls?: ZirbelPlaces } }).zirbel?.controls;

/**
 * What Zirbel calls this screen's place i: one numbering across the screens of a room, so Screen 2 split in two
 * plays P2 and P3. '' where Zirbel names none (a screen played by its keyboard, or outside Zirbel).
 */
export function placeName(i: number): string {
  const places = zirbelControls()?.places;
  if (!Array.isArray(places)) return '';
  for (const p of places as unknown[]) {
    if (!p || typeof p !== 'object') continue;
    const { place, name } = p as { place?: unknown; name?: unknown };
    // only ever a count, P1 to P8: nothing else of a player's reaches the game
    if (place === i && typeof name === 'string' && /^P[1-8]$/.test(name)) return name;
  }
  return '';
}

/** This screen's player i: by its place in the room where Zirbel names it, else as nameOf calls it. */
export function localNameOf(i: number): { name: string; tag: string } {
  const place = placeName(i);
  return place ? { name: place, tag: place } : nameOf(mySeat(), i);
}

/** Calls back when Zirbel's places change (a phone or a gamepad takes or leaves one); nothing outside Zirbel. */
export function onPlaces(listener: () => void): void {
  const controls = zirbelControls();
  if (typeof controls?.on === 'function') controls.on('places', listener);
}

export function setSession(value: Session | null): void {
  session = value;
}
export let lastSetup: Record<string, unknown> | null = null;
export function setLastSetup(value: Record<string, unknown> | null): void {
  lastSetup = value;
}
