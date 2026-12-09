import type { ControlReader } from './input.ts';

/** Gameplay/session fields shared by local and remote participants; no HUD or camera dependency. */
export interface ParticipantState<C> extends ControlReader {
  id: number;
  name: string;
  tag: string;
  car: C;
  dead: boolean;
  hintT?: number;
  localIndex?: number;
  devSeq?: number;
}
export function participantState<C>(id: number, device: string, car: C, seat: number): ParticipantState<C> {
  return {
    id,
    name: `P${id + 1}`,
    tag: `P${id + 1}`,
    device,
    car,
    seat,
    dead: false,
  };
}
/** A player moved to another car: their steering starts afresh there. */
export function resetSeatState<C>(human: ParticipantState<C>, car: C, seat: number): void {
  human.car = car;
  human.seat = seat;
  human.mouseSteer = 0;
  human.hintT = 6;
}
