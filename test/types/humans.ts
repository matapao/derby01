import type { LocalHuman, RemoteHuman } from '../../src/human-types.ts';
import type { HumanHud } from '../../src/hud-types.ts';

export function humanContracts(local: LocalHuman, remote: RemoteHuman, hud: HumanHud): void {
  // @ts-expect-error remote participants cannot own local HUDs
  remote.hud = hud;
  // @ts-expect-error local participants require a real camera
  local.cam = 'camera';
  // @ts-expect-error HUD selectors have explicit names
  hud.pointz = hud.pts;
  // @ts-expect-error HUD values cannot be silently widened
  hud.last.hp = 10;
}
