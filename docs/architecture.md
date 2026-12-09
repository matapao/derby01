# Architecture

`src/main.ts` binds lifecycle and score presentation before `flow.boot()`.
The runtime import graph is acyclic; dependency tests permit no exceptions.
Portable `src/gameplay/` rules receive state, tuning and effects explicitly, with no DOM, renderer or singleton imports.

## Owners

| Concern                                         | Owner under `src/`                                                                       |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Setup validation and session state              | `setup.ts`, `state.ts` (`G`)                                                             |
| Boot, menus, rounds and fixed-step coordination | `flow.ts`                                                                                |
| Reverse lifecycle calls                         | `lifecycle.ts`, `gameplay/binding.ts`; bound once by `main.ts`                           |
| Cars and participants                           | `car-types.ts`, `human-types.ts`, `gameplay/model.ts`, `gameplay/participants.ts`        |
| Construction and visual geometry                | `car.ts`, `car-interior.ts`, `car-panel-motion.ts`, `mesh-geometry.ts`, `radar-model.ts` |
| Data/schema validation and revision hooks       | `data.ts`, `blocks/validate.ts`, `kit-data.ts`                                           |
| Seeded maps and colliders                       | `layout.ts`, `town/`, `arena.ts`, `ground-paint.ts`, `world.ts`                          |
| Scoring, damage, rounds and systems             | `gameplay/`; `score.ts` and `round.ts` are adapters                                      |
| Geometry and input state                        | `gameplay/geometry.ts`, `gameplay/input.ts`                                              |
| HUD and required DOM/context binding            | `hud.ts`, `hud-types.ts`, `browser-dom.ts`                                               |
| Car systems and supply drops                    | `systems.ts`, `drops.ts`                                                                 |
| Canvas and effects                              | `views.ts`, `paint.ts`, `fx.ts`, `sharedfx.ts`, `radar.ts`                               |
| Audio and devices                               | `audio.ts`, `control.ts`, `touch.ts`                                                     |
| The hood gun firing by itself                   | `autogun.ts`, `gameplay/guns.ts`                                                         |
| Session, commands, crew and authority           | `net/context.ts`, `commands.ts`, `crew.ts`, `router.ts`, `session.ts`                    |
| Agent contracts                                 | `agent/`                                                                                 |
| Build and loopback file serving                 | `../tools/build.ts`, `../tools/server.ts`                                                |

## State and lifecycle

- Only `main.ts` imports `flow.ts`; lower modules use its bound lifecycle port.
- Setup data and live cars are distinct. `CarAssembly` stays private; `requireFields` checks attachments before publication.
- Local humans own cameras, viewports and HUDs. Remote occupants retain peer identity/control timing without those resources.
- Stop the old network role before publishing/starting another. Replicas accept host state only; stale callbacks cannot revive replaced sessions.
- `main.ts` binds `ScoreEvent` to `sharedfx.playScoreEvent` before boot. Delivery is synchronous for recording; popups belong in `points-ui.ts`.
- `D` holds validated tuning. Preserve retained object references; refresh derived values through `onData()`.
- Fixed-step rules own outcomes. Rendering/audio interpolate without changing them. Shared effects use seeded randomness; audio uses independent randomness.
- `gameplay/body-damage.ts` owns collision wear and the loose-before-detached transition. Optional bounded car detail replicates all six panel states. `car-panel-motion.ts` caches hinges and moves existing meshes; dents use canonical rest positions and the hood turret remains chassis-mounted.
- A panel repair names the loosening generation it is for, so it cannot tighten a panel that came loose again since. The host tightens loose attached panels when a car drives over a bumper drop; that resets their wear without restoring chassis health.
- Keep `core.ts` world/car axes consistent across cameras, physics and codecs. A car holds one person, the driver: seat indices stay 0. Geometry results never share mutable scratch state.
- Focus/control loss clears held and one-shot input. Dispose owned resources; preserve shared geometry/materials.
- Relative asset URLs support versioned mounts. Build before play. Visible front-cover credits describe installed assets; candidates stay separate.
- `index.html`'s policy limits scripts, plugins, `<base>` and forms only. Where the game connects and loads from is the page server's: in a host's sandboxed frame Safari matches `'self'` to nothing.

## Compiler and wire boundaries

The root compiler profile extends the complete shared strict baseline for every browser module;
Node tools and maintained tests inherit every supplemental flag through their own environment profile.
`tsconfig.boundaries.json` retains explicit independent coverage, and `tsconfig.gameplay.json` checks
portable rules without DOM/Node types. Indexed table selections either retain an optional result or
reject a missing required value before it can become an invalid render or simulation value.
Explicit car/HUD contracts cannot become arbitrary property bags; `test/types/` guards widening.

`net/effect-types.ts` derives effect argument tuples. Append-only wire IDs must match codecs;
the registry rejects duplicate IDs and recording through the wrong function. Invalid/truncated reads never reach presentation.
Rate accounting settles on unknown IDs and exceptions. The reserved explosion cause stays reserved and is rejected.
The binary layouts keep slots from the old gun seats: each car's second gun in a snapshot, the aim fields and fire/zoom
bits of the controls, and the seat byte of a shot are written as fixed values and read past, so recordings still read.
The local HTTP server confines reads to its real build root and binds loopback only.

## Sound and browser services

`game-soundtrack.ts` plays the bundled soundtrack after a player's gesture. Every sound ships with the game, which
requests nothing from other sites.

`onboarding.ts` persists its versioned guide only on Skip/Finish.
`render-quality.ts` owns the quality tiers (pixel budget, shadow map cadence or none, small car parts' shadows, detail
range, radar cadence) and steps between them from measured frame times alone, never from the user agent or the GPU's
name; `world.ts` applies them without Retina supersampling or post-processing, sharing the pixel budget among the games
on one screen (a split screen's panes), `car-detail.ts` keeps other cars' small parts and cabins to the tier's range,
and `camera-fov.ts` fits a camera to its view's shape.

## Competition and statistics

`gameplay/competition*` owns rules and report validation. `competition.ts` observes authoritative events and retains the last report, in memory for the match; shots are credited to the driver.
`competition-ui.ts` shows that report. `flow.ts` owns round sampling and bounded report delivery to replicas. Precision includes only observable supported actions.

Derby collects nothing: no metrics, no high scores, no records of rounds, scores or players are kept on the device or sent anywhere.
The round's report goes to the other screens of the match as game state, and players in it are counted (P1, P2…), never named.

## Verify

Run `npm run verify`: formatting, compiler profiles, Node regressions and both builds.
For browser changes, exercise setup → start → pause/resume → setup and the affected seat/device; audio needs a gesture. Repeat rounds for lifecycle changes. Use `?debug` or `?autostart` as needed.
Run affected `test/live/` multiplayer scenarios against a host that serves the game with the net module (`test/live/links.ts`). Dependency changes also need `npm audit --omit=dev`.
Passing checks cover their scenarios, not complete gameplay correctness.
