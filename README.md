# Fun & Games

A portrait-first arcade with twenty-seven games. Search, pick a group, or choose **Surprise me**; games you played last sit at the top. Each game has its rules in the pause menu, and medals to earn. **My scores** tracks your bests and achievements. Everything is saved on this device, and most games pick up where you left off.

**New**

- **Solitaire** (`#/play/solitaire`): classic Klondike. Build the four suits from ace to king.
- **TriPeaks** (`#/play/peaks`): clear three peaks by playing cards one rank away from the waste.
- **Card Golf** (`#/play/golf`): clear seven columns by playing one rank up or down.
- **Blackjack** (`#/play/blackjack`): hit or stand to beat the dealer without going over 21.
- **Spider** (`#/play/spider`): build one-suit runs from king to ace, with one, two or four suits.
- **FreeCell** (`#/play/freecell`): sort an open deal using four free cells, with a solver behind the hints.
- **Video Poker** (`#/play/poker`): Jacks or Better, holding and drawing for the best hand.
- **Burrow Sweep** (`#/play/sweep`): uncover a moonlit meadow, flag the buried bombs and clear every safe tile.
- **Pantry Panic** (`#/play/pantry`): a maze chase. Gobble every crumb while four cats hunt you, and grab cheese to turn the tables.
- **Gem Drop** (`#/play/gems`): falling-block puzzle with hold, a ghost piece, T-spins and combos in a crystal cave.
- **Rumble Ridge** (`#/play/ridge`): an endless monster truck stunt drive. Control your speed, fly off ramps and chain flips for points, fuel and nitro.
- **Fox Trail** (`#/play/trail`): a run-and-jump platformer. Stomp critters, open golden blocks and reach the flag on course after course.
- **Nova Wing** (`#/play/nova`): a side-scrolling space shooter with wingmen, bombs and a mothership at the end of each stage.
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
- **Picture Snap** (`#/play/jigsaw`): swap picture cards until the jigsaw snaps together. 124 pictures, from photos and crowded old paintings to dragons and everyday rooms, with an album that keeps your best score on each.
- **Tile Slide** (`#/play/slide`): rebuild five pictures in as few moves as you can.
- **Lantern Match** (`#/play/match`): find every pair before the moves run out.
- **Echo Chime** (`#/play/echo`): echo tunes back to a band of six animal singers, with duets, swaps, backward songs and lights out.

The arcade and menus follow the device theme, or choose system, light or dark with the theme button. Games respect the reduced motion setting. Rampart Rush and Firefly Swarm have music, with its own switch in the pause menu.

The arcade keeps a copy of itself on the device so it works with little or no internet. The menu is saved first, then every game is saved in the background, one whole game at a time. Tap a game before its turn and it jumps the queue. A line under the game list shows how many are ready, and saving picks up where it left off after a dropped connection. Scores, progress and settings stay on the device too.

Players who are online get new versions without doing anything. The site checks when it is opened, when it comes back to the screen and between screens, downloads the new version's code first, then switches over while the player is on a menu or between games, never in the middle of one; a button offers the update right away. The menu footer shows the version you are running. Offline, the saved version keeps working until there is a connection.

Signing in with Google is optional and never blocks play. Players who sign in stay signed in on each device until they sign out, and their best scores, medals, album and saved games back up to their account and follow them to other devices. Without an account everything stays on the device, as before.

On iPhone and iPad, Safari can clear saved sites that haven't been opened for a while. Adding the arcade to the Home Screen avoids that; it starts with its own empty scores.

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

## Deployment (Firebase Hosting)

The arcade is hosted at [fun-and-games.web.app](https://fun-and-games.web.app/) as the `fun-and-games` site of the `ccavins-apps` Firebase project (`firebase.json`, `.firebaserc`). Edit the sources in `src/`, including `src/index.html`. Every merge to `main` runs the tests and deploys automatically from GitHub Actions (`.github/workflows/firebase.yml`, keyless Workload Identity Federation — no stored secrets). Pull requests are checked by `.github/workflows/ci.yml`.

To deploy by hand:

```bash
npm ci
npm test
npm run build
firebase deploy --only hosting,firestore
```

`npm run build` writes the release to `dist/`; `dist/sw.js` is built from `scripts/sw.js`, which saves the release on players' devices. Firestore rules live in `firestore.rules` and apply to the separate `fun-and-games` database, where each signed-in player can read and write only their own saves under `users/{uid}/saves`.

The old GitHub Pages address shows a "we've moved" page (`index.html` at the repo root — do not regenerate it) whose script carries the visitor's scores to the new address. The root `sw.js` is a migration worker that clears old offline copies so returning devices reach that page.

## Adding a game

Each game has a folder in `src/`, named after its id, except Siege Run, which lives in `src/game/`.

- `game.ts` holds the rules, with no drawing and an injectable `random`, so tests and the daily challenge can replay a run.
- `storage.ts` loads and saves through `readSlot` and `writeSlot` in `src/slot.ts`, and rejects damaged saves.
- `play.ts` draws the game. `mountShell` in `src/shell.ts` supplies the header, pause menu, countdown, results and cleanup.

Then add the game to `library()` in `src/games.ts`, its medal scores to `src/medals.ts`, its name to `src/profile.ts`, a cover to `src/covers.ts` and a test to `scripts/`.

## Credits

Word Vine's list has about 248,000 words of 3 to 15 letters. It combines ENABLE, which is in the public domain, SCOWL (see `src/words/SCOWL-license.txt`) and some newer everyday words, with slurs and vulgar words removed. Picture Snap's first 42 pictures come from Wikimedia Commons and are all CC0 or in the public domain; `src/jigsaw/pictures.ts` lists the maker and source of each. The other 82 were generated with Higgsfield and prepared with `scripts/jigsaw-pictures.py`. Most covers, game sprites and backdrops and the two music loops were generated with Higgsfield, including the art for Rumble Ridge, Fox Trail, Nova Wing, Pantry Panic and Gem Drop.
