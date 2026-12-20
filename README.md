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

`npm run balance` checks pad placement and runs a simple scripted defense so early waves stay clearable and later waves still demand upgrades.

## GitHub Pages

The site is a static Vite build. Pushes to `main` run `.github/workflows/pages.yml` and publish `dist`.

In the repository settings, set Pages to **GitHub Actions**. The project URL is:

`https://ccavins.github.io/fun-and-games/`

Asset paths are relative, so the game works from that project path.

## Adding a game

Add a card on the lobby in `src/main.ts`, a detail route in `src/router.ts`, and a play route. Siege Run lives under `src/game/`. Styles live in `src/styles/`.
