# Fun & Games

A portrait-first arcade with twelve games. Select artwork or **Play** to start, use the info button for instructions, or choose **Surprise me**. **My scores** tracks personal bests. Each game saves its own progress on this device, including across a refresh.

- **Cloud Hop** (`#/play/hop`): tap anywhere in the sky or press Space when the cloud lines up. Land in the center for bonus points and catch a star every fifth hop. There’s no timer. The run ends after three misses.
- **Berry Merge** (`#/play/merge`): swipe or use the arrow keys to slide fruit. Matching fruit merge and raise your score. The run ends when the board is full and nothing can merge.
- **Brick Bounce** (`#/play/bounce`): drag the paddle and launch the ball to clear each wall of bricks. You have three lives. Later levels add rows and speed.
- **Moon Stack** (`#/play/stack`): tap or press Space to drop the moving block. Lined-up drops keep the full width. The run ends when a block misses the tower.
- **Lantern Match** (`#/play/match`): flip two lanterns at a time and find every pair before the moves run out. Clearing a board opens a larger round.
- **Garden Snake** (`#/play/snake`): swipe, tap an arrow, or use the arrow keys to eat berries. The run ends if the snake hits a wall or its tail.
- **Pond Pop** (`#/play/pop`): tap a group of three or more matching lily pads. Bigger groups score more. The run ends when no group remains.
- **Echo Chime** (`#/play/echo`): watch the chimes, then repeat the pattern. Each round adds a step. Three misses end the run.
- **Star Catch** (`#/play/catch`): drag the basket and catch falling stars. Three misses end the run.
- **Tile Slide** (`#/play/slide`): slide numbered tiles into order. Solving a board deals another one.
- **Lane Dash** (`#/play/dash`): switch lanes and dodge falling rocks. Three hits end the run.
- **Siege Run** (`#/play/siege`): build towers, choose upgrades and defend the keep against endless waves. The run ends when the keep falls.

The arcade and pause menus follow the device theme. Use the theme button to choose system, light, or dark. Berry Merge can undo the last slide. Moon Stack perfect drops can grow a narrowed block.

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

`npm test` (Node 22.18+ or newer) checks Cloud Hop landing windows, Berry Merge slides and saves, Brick Bounce collisions and saves, Moon Stack drops, Lantern Match pairs, Garden Snake movement, Pond Pop groups, Echo Chime patterns, Star Catch, Tile Slide, Lane Dash, plus Siege Run tower specialties, powers, save compatibility, pad placement and two scripted defenses. The focused build should unlock Lance after wave 40 and eventually fall.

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

Add a game entry to `library()` in `src/arcade.ts`, a cover style in `src/styles/arcade.css` and a play route in `src/main.ts`. Return a `destroy()` handler from the game to release its listeners and animation loop when switching routes. Cloud Hop lives under `src/hop/`, Berry Merge under `src/merge/`, Brick Bounce under `src/bounce/`, Moon Stack under `src/stack/`, Lantern Match under `src/match/`, Garden Snake under `src/snake/`, Pond Pop under `src/pop/`, Echo Chime under `src/echo/`, Star Catch under `src/catch/`, Tile Slide under `src/slide/`, Lane Dash under `src/dash/` and Siege Run under `src/game/`.
