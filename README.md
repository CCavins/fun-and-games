# Fun & Games

A portrait-first arcade with sixteen games. Pick one, use the info button for instructions, or choose **Surprise me**. The arcade also has a daily challenge that deals everyone the same setup, three daily goals, a streak and medals. **My scores** tracks your bests and achievements. Everything is saved on this device, and most games pick up where you left off.

**New**

- **Rampart Rush** (`#/play/rampart`): a side-scrolling castle defense. Lead a hero, send troops, hold outposts and choose upgrades between waves.
- **Firefly Swarm** (`#/play/swarm`): walk while your powers fire on their own. Collect light, combine powers and outlast the bugs.
- **Comet Golf** (`#/play/comet`): sling a comet around planets and into the cup. Every run is a new nine-hole course.
- **Word Vine** (`#/play/words`): trace touching letters into words. Fill the vine before you run out of words, and use thorns before they bite.

**Arcade and strategy**

- **Siege Run** (`#/play/siege`): build towers on three maps, choose upgrades and defend the keep against endless waves and bosses.
- **Lane Dash** (`#/play/dash`): switch lanes, jump logs and collect coins.
- **Brick Bounce** (`#/play/bounce`): break walls of bricks, catch pickups and bring down boss walls.
- **Garden Snake** (`#/play/snake`): eat berries in a chain through a series of gardens.
- **Star Catch** (`#/play/catch`): catch falling stars and dodge meteors. Only meteors cost lives.

**Puzzle, casual and memory**

- **Cloud Hop** (`#/play/hop`): hop when the cloud lines up and climb through six skies, from the meadow to deep space.
- **Moon Stack** (`#/play/stack`): drop moon blocks. Centered drops grow the block back.
- **Berry Merge** (`#/play/merge`): slide matching fruit together and fill orders for powers.
- **Pond Pop** (`#/play/pop`): pop groups of lily pads to hit each level's target.
- **Tile Slide** (`#/play/slide`): rebuild five pictures in as few moves as you can.
- **Lantern Match** (`#/play/match`): find every pair before the moves run out.
- **Echo Chime** (`#/play/echo`): echo tunes back to a band of six animal singers, with duets, swaps, backward songs and lights out.

The arcade and menus follow the device theme, or choose system, light or dark with the theme button. Games respect the reduced motion setting. Rampart Rush and Firefly Swarm have music, with its own switch in the pause menu.

After the first full load, the site keeps a local copy of the arcade and every game. Scores, progress and settings already stay on this device, so later visits work with little or no internet.

## Play locally

```bash
npm install
npm run dev
```

Open the local URL, then choose a game.

## Build

```bash
npm run build
npm run preview
```

`npm test` (Node 22.18 or newer) checks each game's rules, saves from older versions and damaged saves. Scripted players also play most games from start to finish to check that skill pays off and every run ends. `npm run balance` runs only the Siege Run defenses.

## GitHub Pages

Pages publishes **Deploy from a branch → main → / (root)**. Edit the sources in `src/`, including `src/index.html`. Before committing a game update, regenerate the root release:

```bash
npm ci
npm test
npm run pages
git add index.html site-assets sw.js
```

The `site-assets/` directory and `sw.js` are generated; don't store hand-written files there. The verification workflow rebuilds and checks the committed release. GitHub's built-in Pages deployment publishes it when the change lands on `main`. This avoids serving TypeScript to browsers or racing two deployments. The service worker stores that release on the device after the first successful visit.

Play at [ccavins.github.io/fun-and-games/](https://ccavins.github.io/fun-and-games/). Asset paths are relative to support the project subdirectory.

## Adding a game

Each game has a folder in `src/`, named after its id, except Siege Run, which lives in `src/game/`.

- `game.ts` holds the rules, with no drawing and an injectable `random`, so tests and the daily challenge can replay a run.
- `storage.ts` loads and saves through `readSlot` and `writeSlot` in `src/slot.ts`, and rejects damaged saves.
- `play.ts` draws the game. `mountShell` in `src/shell.ts` supplies the header, pause menu, countdown, results and cleanup.

Then add the game to `library()` in `src/games.ts`, its medal scores to `src/medals.ts`, its name to `src/profile.ts`, a cover to `src/covers.ts` and a test to `scripts/`.

## Credits

Word Vine's list has about 248,000 words of 3 to 15 letters. It combines ENABLE, which is in the public domain, SCOWL (see `src/words/SCOWL-license.txt`) and some newer everyday words, with slurs and vulgar words removed. The covers, most of the game art and the two music loops were generated with Higgsfield.
