# derby01

A browser paintball demolition derby. One person drives each car, and its hood gun fires by itself when a car is
in front; the computer drives the cars nobody takes.
Play locally or join a Zirbel host.

## Run

Use Node.js 24 or newer and npm.

```sh
npm ci --ignore-scripts
npm run dev                # http://localhost:8411; PORT changes the port
```

`npm run build` creates `dist/web`; `npm run zirbel` creates `dist/zirbel/derby01`.
Serve either build over HTTP. The root HTML is a build source.

## Develop

```sh
npm run verify             # formatting, types, tests and both builds
npm run format             # format maintained files
```

Tune rules in `data/` and update schemas alongside changes. Read [AGENTS.md](AGENTS.md) first.
Browser and network scenarios under `test/live/` need a running game; the network ones a space's links.

## Docs

- [Architecture](docs/architecture.md): ownership and compatibility contracts.
- [Gameplay](docs/gameplay.md): controls, sound and round reports.
- [Shared standard](docs/engineering/STANDARD.md): language and tooling.
- [Contributing](CONTRIBUTING.md) and [security reports](SECURITY.md).

## License

Code: [MIT](LICENSE). Third-party work keeps its own license and visible front-cover credits.
Car: Bricchi Games, CC BY 4.0 ([source, changes and license](assets/car/LICENSE.txt)).
Fonts: Bungee and Barlow Condensed, SIL OFL 1.1 (`assets/fonts`).
Audio: fabianofa, CC0; Action Rock Instrumental by Sub_Clair, Pixabay Content License (`assets/audio`).
Code bundled in `main.js`: three.js, MIT (`assets/three-LICENSE.txt`); fflate in three.js's FBX loader, MIT
(`assets/fflate-LICENSE.txt`). The net module comes from the host at `/.skalet/net.js` and is not bundled. The game
requests nothing from other sites.

Derby tracks nothing: no metrics, no high scores, nothing about rounds, scores, players or devices kept or sent.
Players are counted, P1, P2…, never named; on Zirbel a screen's players are called by their places in the room.
