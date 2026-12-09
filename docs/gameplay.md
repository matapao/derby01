# derby01

A paintball demolition derby for the browser, in TypeScript and three.js, with clear stylized
graphics. Two to eight cars, one person per car: the driver, who also fires the paintball gun on the
hood. The gun points where the car points, so you aim by steering, tilt it for range with the mouse
or the right stick, and fire with a left click or `RT`. The windshield stays in its frame however
cracked, so paint keeps landing on it and blocks the view until the wipers sweep it away (paint
beyond their reach stays until a new windscreen goes in); only a smashed rear window falls off. Rubber bumpers cushion impacts like Tivoli bumper cars while panels
still loosen and fly off. The computer drives the cars nobody takes. In a host's space, other screens
join online.

- **The town** is laid out from a map number (_New map_ rolls another; `?map=123` opens one): three
  blocks each way with a ring road and two-lane streets, round an open square with the office and its
  concrete deck. It is sized to the number of cars.
- **The cars** each drive their own way: stock, rally, drift, sport, muscle. Pick one per car on the setup screen.
- **Nitro** gives a burst of speed, with a flame out of the exhaust.
- **Points**: damage you do, wrecks (+250), knocking off the roof radar (+150), held drifts and
  donuts, last car standing (+200).
- **The hood gun** heats up as it fires: a hot gun sprays wider, and an overheated one stops until it
  cools, so fire in bursts.
- **Supply drops** mend the car as you drive over them: F refuels, T refits a lost wheel or replaces a
  flat (or the most worn tyre), B refits the bumpers and tightens loose panels, W fits a new windscreen. A
  car a drop would mend nothing on leaves it lying. A fire burns for a few seconds and goes out by itself;
  other damage (engine, axles, the roof radar, chassis) stays until the next round.
- **Data for everything you tune** (`data/`, listed in `zirbel.build.json`): the town as a layout of
  pieces, the piece catalogue and prefabs, the kits, the car, guns, damage, points, the car's systems
  and repairs, supply drops, bots, physics, rounds, controls, team colours and the town generator's recipe.
  Each block has a JSON Schema. Every screen in a space plays the data it was built with; a connection
  that can read a newer revision of it has every screen load that before the next round.
- **For agents** (`src/agent`): `play.ts` lets an agent drive a car as an ordinary player, `look.ts`
  draws the town as a plan, `check.ts` checks a data change before it is played.

## Controls

Everyone drives. The gun on the hood points where the car points; these fire it and tilt it.

| Device           | Drive                                                                  | Hood gun                             |
| ---------------- | ---------------------------------------------------------------------- | ------------------------------------ |
| Keyboard + mouse | WASD, Space handbrake, Shift nitro, V camera                           | left click fires, the mouse tilts it |
| Keys: WASD       | WASD, Space handbrake, Shift nitro, V camera                           | Space fires too, W/S tilt it         |
| Keys: arrows     | arrows, Enter handbrake, right Shift nitro, comma camera               | Enter fires too, ↑/↓ tilt it         |
| Mouse only       | move steers, left gas, right brake                                     | left fires too, the mouse tilts it   |
| Gamepad          | left stick, RT gas, LT brake, A handbrake, X nitro, B camera           | RT fires too, right stick tilts it   |
| Touch            | left thumb steers, gas / brake / nitro / handbrake under the right one | no fire button yet                   |

Esc (Start, ❚❚) pauses. The setup screen lists every binding. Phones and tablets play by touch (picked
by themselves; the last device used wins) and go full screen where the browser lets them.

## First visit and picture

The first visit shows a short guide in two pages, driving and the hood gun, each with device controls and
point scoring.
Skip or finish remembers the current guide version; **How to play** opens it again. **Sound & picture**
offers Auto (adaptive detail), Older laptop (650,000-pixel budget) and Sharp (1.5-million-pixel budget).
All modes cap device pixel ratio at one. Auto starts at one million pixels, reduces sustained GPU load,
and restores detail after sustained headroom; it does not permanently blur the rest of a session.

## Breakaway bodywork

The car's windshield retains its damage, paint and working wipers for the driver inside.

Substantial crashes loosen the struck doors, hood or trunk before the car is wrecked. Loose doors
hang and swing on their hinges; the hood and trunk flap while the car moves. A later substantial
impact can tear them off after a short loose stage. Light bumps and paintballs keep the panels attached.
A hard corner impact can pull off an already
damaged wheel. Detached panels reveal seats, floor, engine and chassis, while the gun stays on the hood.

The interior uses three shared low-polygon meshes per car. Loose panels move their existing meshes
without separate physics bodies. Each collision releases at most one panel
and one wheel; wrecks release up to four remaining panels and two wheels. Debris expires, and Older
laptop mode retains its 650,000-pixel budget.

After `npm run zirbel`, run `node test/live/body-damage.ts <link A> <link B>` for the actual Chrome/WebGL host and
replica scenario. It needs a host that serves `dist/zirbel/derby01` with the net module, and two
members' links of one space on its command line (`test/live/links.ts`). It checks
all six loose panels, visible door/hood motion, progressive detachment, turret anchoring, wheel/detail agreement,
actual replica keyboard tightening, cancelled jobs and championship accounting,
seat/pause/menu controls, and fresh intact cars after host takeover and restart. Proof images go
to the reported temporary folder, or `ARTIFACT_DIR` when set. This checks resource bounds and
cleanup; it does not benchmark frame rate on an older laptop.

## Sound

Real paintball-marker audio replaces the shot effect; the engine retains RPM/gear response with a deeper pulse
and exhaust sound. The soundtrack, Action Rock Instrumental, starts with Start. Every sound ships with the game,
which requests nothing from other sites. Recording credits and licences remain visible under the title and
alongside their asset files.

## Round reports and championships

**Standings** shows the last completed round, team results and each car's measured contributions.
Constructors collect place points (25/18/15/12/10/8/6/4) and wins across rounds in a match; starting a new
match resets championship standings.

The report measures hits/shots, accuracy, peak speed, travel distance, survival and the longest continuous
burn. Accuracy needs ten shots. Players in it are counted (P1, P2…), never named.

Derby tracks nothing. The report is held in memory for the match and goes to the other screens as the
round's state; there are no high scores, and nothing about rounds, scores or players is kept on the device,
counted or sent anywhere.
