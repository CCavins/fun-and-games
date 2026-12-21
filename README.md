# Fun & Games

A portrait-first game shelf. The first playable game is **Siege Run**, an endless tower defense. Waves keep coming and get harder. The run ends when the keep falls. The current run and the best score stay on this device, including across a refresh.

## Play locally

```bash
npm install
npm run dev
```

Open the local URL, then choose Siege Run.

## Build

```bash
npm run build
npm run preview
```

`npm test` (Node 22.18+ or newer) checks tower specialties, powers, save compatibility, pad placement and two scripted defenses. The focused build should unlock Lance after wave 40 and eventually fall.

## GitHub Pages

Pages publishes **Deploy from a branch → main → / (root)**. Edit the sources in `src/`, including `src/index.html`. Before committing a game update, regenerate the root release:

```bash
npm ci
npm test
npm run pages
git add index.html site-assets
```

The `site-assets/` directory is generated; don't store hand-written files there. The verification workflow rebuilds and checks the committed release. GitHub's built-in Pages deployment publishes it when the change lands on `main`. This avoids serving TypeScript to browsers or racing two deployments.

Play at [ccavins.github.io/fun-and-games/](https://ccavins.github.io/fun-and-games/). Asset paths are relative to support the project subdirectory.

## Adding a game

Add a card on the lobby in `src/main.ts`, a detail route in `src/router.ts`, and a play route. Siege Run lives under `src/game/`. Styles live in `src/styles/`.
