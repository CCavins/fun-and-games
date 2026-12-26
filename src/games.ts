import { go } from './router.ts'
import { clearRun, hasSavedRun, loadBest } from './storage.ts'
import { loadClimb, saveClimb } from './hop/storage.ts'
import { startClimb } from './hop/game.ts'
import { loadMerge, saveMerge } from './merge/storage.ts'
import { fruitName } from './merge/game.ts'
import { clearBounce, loadBounce } from './bounce/storage.ts'
import { clearStack, loadStack } from './stack/storage.ts'
import { clearMatch, loadMatch } from './match/storage.ts'
import { clearSnake, loadSnake } from './snake/storage.ts'
import { clearPop, loadPop } from './pop/storage.ts'
import { clearEcho, loadEcho } from './echo/storage.ts'
import { clearCatch, loadCatch } from './catch/storage.ts'
import { clearSlide, loadSlide } from './slide/storage.ts'
import { clearJigsaw, loadAlbum, loadJigsaw } from './jigsaw/storage.ts'
import { PICTURES } from './jigsaw/pictures.ts'
import { clearRampart, loadRampart } from './rampart/storage.ts'
import { clearSwarm, loadSwarm } from './swarm/storage.ts'
import { clearComet, loadComet } from './comet/storage.ts'
import { clearWords, loadWords } from './words/storage.ts'
import { clearDash, loadDash } from './dash/storage.ts'
import { clearTrail, loadTrail } from './trail/storage.ts'
import { clearNova, loadNova } from './nova/storage.ts'
import { clearRidge, loadRidge } from './ridge/storage.ts'
import { clearPantry, loadPantry } from './pantry/storage.ts'
import { clearGems, loadGems } from './gems/storage.ts'
import { clearSweep, loadSweep } from './sweep/storage.ts'
import { clearSolitaire, loadSolitaire } from './solitaire/storage.ts'
import { clearPeaks, loadPeaks } from './peaks/storage.ts'
import { clearGolf, loadGolf } from './golf/storage.ts'
import { clearBlackjack, loadBlackjack } from './blackjack/storage.ts'
import { clearSpider, loadSpider } from './spider/storage.ts'
import { clearFreecell, loadFreecell } from './freecell/storage.ts'
import { clearPoker, loadPoker } from './poker/storage.ts'
import { clearPinball, loadPinball } from './pinball/storage.ts'
import { clearCamp, loadCamp } from './fling/storage.ts'
import { clearSwinging, loadSwinging } from './swing/storage.ts'

export function library() {
  const hop = loadClimb()
  const merge = loadMerge()
  const bounce = loadBounce()
  const stack = loadStack()
  const match = loadMatch()
  const snake = loadSnake()
  const pop = loadPop()
  const echo = loadEcho()
  const caught = loadCatch()
  const slide = loadSlide()
  const jigsaw = loadJigsaw()
  const album = loadAlbum().length
  const dash = loadDash()
  const siege = loadBest()
  const rampart = loadRampart()
  const swarm = loadSwarm()
  const comet = loadComet()
  const words = loadWords()
  const trail = loadTrail()
  const nova = loadNova()
  const ridge = loadRidge()
  const pantry = loadPantry()
  const gems = loadGems()
  const sweep = loadSweep()
  const solitaire = loadSolitaire()
  const peaks = loadPeaks()
  const golf = loadGolf()
  const blackjack = loadBlackjack()
  const spider = loadSpider()
  const freecell = loadFreecell()
  const poker = loadPoker()
  const pinball = loadPinball()
  const fling = loadCamp()
  const swing = loadSwinging()
  return [
    {
      id: 'fling' as const, daily: true, mount: async (app: HTMLElement) => (await import('./fling/play.ts')).mountFling(app),
      name: 'Penguin Fling', category: 'Action',
      description: 'Fire a penguin from a cannon and see how far it goes.',
      best: fling.best, saved: false,
      note: fling.flights ? `Best ${fling.best.toLocaleString()} m` : '',
      reset: clearCamp,
      rules: [
        'Tap once to set the angle and again to set the power. More power shows red.',
        'Hold anywhere to glide: you level out and your fall turns into forward speed. Gliding is free.',
        'Hold Boost to fire the jetpack. It only has so much, so use it early or save it, even to lift off again from a slide. On a keyboard, glide with Space and boost with Shift.',
        'Trampolines and balloons send you on, snowmen slow you down, and coins are worth grabbing.',
        'Spend coins on a bigger cannon, more boost, a better glider, a bouncier belly or a coin magnet. Passing new distances pays a bonus.',
        'Power-ups are used once. Stock up and pack one per launch. Rescue rockets are fired in the air, as many as you have. Characters and trails are yours to keep and switch between.',
        'Your score is your longest flight in metres.',
      ],
    },
    {
      id: 'swing' as const, daily: true, mount: async (app: HTMLElement) => (await import('./swing/play.ts')).mountSwing(app),
      name: 'Vine Swing', category: 'Action',
      description: 'Hold to grab a vine, let go to fly. How far can you get?',
      best: swing.best, saved: false,
      note: swing.distance ? `Farthest ${swing.distance.toLocaleString()} m` : '',
      reset: clearSwinging,
      rules: [
        'Hold anywhere to leap and grab the circled vine. Let go to fly, and hold again to catch the next one.',
        'Let go as you swing upward to fly furthest. You can sail right off the top and drop back in.',
        'Grab bananas for 5 points each, and bump a toucan for a free boost.',
        'Your score is the metres you travel plus your bananas. Falling in the river ends the run, and one tap starts another.',
      ],
    },
    {
      id: 'pinball' as const, daily: true, mount: async (app: HTMLElement) => (await import('./pinball/play.ts')).mountPinball(app),
      name: 'Pinball', category: 'Action',
      description: 'Flip, bump and chase missions on three themed tables.',
      best: pinball.best, saved: Boolean(pinball.saved), note: '',
      reset: clearPinball,
      rules: [
        'Tap the left half of the screen for the left flipper and the right half for the right one. Hold to trap the ball. On a keyboard, use the arrow keys or Z and /.',
        'To launch, press and hold, then let go. Hitting the blinking lane at the top is a skill shot.',
        'You get three balls. A ball lost in the first seconds comes straight back, and the kickback saves one from the left side. Lighting all three top lanes raises the bonus multiplier and relights the kickback.',
        'Knock down a bank of targets to light the lock, then shoot the hole. Lock two balls to start multiball, where every ramp is a jackpot.',
        'The mission is shown above the table. Finish all five for double points and a multiball. Scoring 500,000 earns an extra ball.',
        'Swipe up, or tap Nudge, to shake the table. Do it too often and it tilts.',
        'Star Harbor, Moonlit Manor and Golden Temple each play differently. Switch tables from the pause menu.',
      ],
    },
    {
      id: 'solitaire' as const, daily: true, mount: async (app: HTMLElement) => (await import('./solitaire/play.ts')).mountSolitaire(app),
      name: 'Solitaire', category: 'Cards',
      description: 'Build the four suits from ace to king on a green card table.',
      best: solitaire.best, saved: Boolean(solitaire.saved), note: '',
      reset: clearSolitaire,
      rules: [
        'Drag a card to where it should go, or tap it and then tap the spot. Tap it twice to send it to its suit pile.',
        'On the table, build down in alternating colors. An empty pile only takes a king.',
        'Suit piles build up from ace to king. Clear all four to win, and a quick win earns a time bonus.',
        'Hint shows a useful move. Undo takes back the last move. Changing between Draw 1 and Draw 3 deals a new game.',
        'Once every card is face up, Finish plays the rest for you.',
      ],
    },
    {
      id: 'spider' as const, daily: true, mount: async (app: HTMLElement) => (await import('./spider/play.ts')).mountSpider(app),
      name: 'Spider', category: 'Cards',
      description: 'Line up whole suits from king to ace across ten columns.',
      best: spider.best, saved: Boolean(spider.saved), note: '',
      reset: clearSpider,
      rules: [
        'Drag a card, or tap it and then tap a column. Tap it twice to send it to the best place.',
        'Any card can go on a card one rank higher. Cards move together only when they are one suit, counting down.',
        'A full run from king to ace in one suit leaves the table. Clear all eight to win.',
        'The deck deals one card onto every column. Each column needs a card first.',
        'Choose one, two or four suits. More suits are harder and worth more. Changing the number deals a new game.',
      ],
    },
    {
      id: 'freecell' as const, daily: true, mount: async (app: HTMLElement) => (await import('./freecell/play.ts')).mountFreecell(app),
      name: 'FreeCell', category: 'Cards',
      description: 'Every card is face up. Use four free cells to sort them all.',
      best: freecell.best, saved: Boolean(freecell.saved),
      note: freecell.wins ? `${freecell.wins} deal${freecell.wins === 1 ? '' : 's'} cleared` : '',
      reset: clearFreecell,
      rules: [
        'Drag a card, or tap it and then tap a spot. Tap it twice to send it to the best place.',
        'Build columns downward in alternating colors. Any card can go in an empty column or a free cell, one per cell.',
        'Suit piles build up from ace to king. Cards that are no longer needed go there on their own.',
        'Several cards can move together when there are enough empty cells and columns to carry them.',
        'Almost every deal can be won. Hint searches ahead for a way through, and Undo takes back any move.',
      ],
    },
    {
      id: 'peaks' as const, daily: true, mount: async (app: HTMLElement) => (await import('./peaks/play.ts')).mountPeaks(app),
      name: 'TriPeaks', category: 'Cards',
      description: 'Clear three peaks of cards by playing one rank higher or lower.',
      best: peaks.best, saved: Boolean(peaks.saved), note: '',
      reset: clearPeaks,
      rules: [
        'Tap a free card that is one rank above or below the waste card. Aces and kings touch.',
        'A card is free when both cards overlapping it are gone. Tap the deck when you cannot play.',
        'Each card in a row scores more than the last. Seven in a row earns a wild card, which takes any card and lets any card follow.',
        'A game is three deals with one running score. Clearing the peaks earns a bonus, plus points for every card left in the deck.',
      ],
    },
    {
      id: 'golf' as const, daily: true, mount: async (app: HTMLElement) => (await import('./golf/play.ts')).mountGolf(app),
      name: 'Card Golf', category: 'Cards',
      description: 'Clear seven columns by playing a card one rank away from the waste.',
      best: golf.best, saved: Boolean(golf.saved), note: '',
      reset: clearGolf,
      rules: [
        'Tap the bottom card of a column when it is one rank above or below the waste card. Aces and kings do not wrap.',
        'Tap the deck to turn a new waste card when no column can play.',
        'Play nine holes. A hole costs one stroke for each card left on the table. Clear it early and each card still in the deck takes a stroke off.',
        'Par is 6 a hole. Every card scores, and finishing under par scores extra. Undo takes back moves until the hole ends.',
      ],
    },
    {
      id: 'blackjack' as const, daily: true, mount: async (app: HTMLElement) => (await import('./blackjack/play.ts')).mountBlackjack(app),
      name: 'Blackjack', category: 'Cards',
      description: 'Bet, split and double down to beat the dealer at a casino-rules table.',
      best: blackjack.best, saved: Boolean(blackjack.saved), note: '',
      reset: clearBlackjack,
      rules: [
        'You start with 100 chips. Tap chips to set your bet (5 minimum), then Deal. Face cards count as 10, and an ace counts as 11 or 1.',
        'Hit takes a card, Stand stops, Double doubles the bet for exactly one more card, and Split turns a pair into two hands. Surrender on your first two cards to get half your bet back.',
        'Six-deck shoe. Blackjack pays 3 to 2, the dealer stands on all 17s and checks for blackjack, and insurance pays 2 to 1 when the dealer shows an ace. Split aces get one card each. The run ends when you drop below 5 chips.',
        'Rebet and 2× change your wager in one tap. During a hand, Strategy tip shows what basic strategy would do.',
      ],
    },
    {
      id: 'poker' as const, daily: true, mount: async (app: HTMLElement) => (await import('./poker/play.ts')).mountPoker(app),
      name: 'Video Poker', category: 'Cards',
      description: 'Hold your best cards and draw for a winning poker hand.',
      best: poker.best, saved: Boolean(poker.saved), note: '',
      reset: clearPoker,
      rules: [
        'Choose a bet from 1 to 5 credits and deal. Tap the cards to keep, then draw to replace the rest.',
        'A pair of jacks or better pays your bet back. The table above the cards shows what each hand pays.',
        'A royal flush pays 4,000 at the full five credits.',
        'You start with 100 credits. Keep playing for as long as they last and see how many you can build up. Your place is saved when you leave.',
        'Hint marks the hold with the best average return.',
      ],
    },
    {
      id: 'sweep' as const, daily: true, mount: async (app: HTMLElement) => (await import('./sweep/play.ts')).mountSweep(app),
      name: 'Burrow Sweep', category: 'Puzzle',
      description: 'Uncover the meadow without waking the buried boom-seeds.',
      best: sweep.best, saved: Boolean(sweep.saved),
      note: sweep.wins ? `${sweep.wins} meadow${sweep.wins === 1 ? '' : 's'} cleared` : '',
      reset: clearSweep,
      rules: [
        'Tap a grassy tile to dig it up. A number tells how many bombs touch that tile. An empty tile opens its neighbors too.',
        'Hold a tile, or switch to Flag, to mark a bomb. On a computer, right click or press F. Tap a number whose bombs are all flagged to open the rest around it.',
        'The first dig is always safe. Clear every safe tile to win. Digging a bomb ends the run.',
        'Hint points out a tile that is certainly safe. It costs 25 points, and a hinted win does not count as a best time.',
        'The button with the board size opens Small, Medium or Large and Easy, Normal or Hard. No guessing lays out boards that can always be solved by logic.',
        'Pinch to zoom and drag to move around a big board. Faster clears score more, and each board keeps its own best time.',
      ],
    },
    {
      id: 'gems' as const, daily: true, mount: async (app: HTMLElement) => (await import('./gems/play.ts')).mountGems(app),
      name: 'Gem Drop', category: 'Puzzle',
      description: 'Turn and drop falling gems to fill rows in the crystal cave.',
      best: gems.best, saved: Boolean(gems.saved),
      note: gems.lines ? `Most lines ${gems.lines.toLocaleString()}` : '',
      reset: clearGems,
      rules: [
        'Pieces of four gems fall into the well. Fill a whole row to clear it. The game ends when the gems stack up past the top.',
        'On a phone, drag on the well to slide the piece, tap to turn it (the left edge turns it the other way), drag down to pull it down, flick down to drop it and flick up to hold it.',
        'With a keyboard: left and right move, up or X turns, Z turns back, E turns it right round, down drops softly, Space drops at once and C or Shift holds.',
        'Hold sets a piece aside for later, once per piece. The faint ghost shows where the piece will land, and the next three pieces wait on the right.',
        'Clearing 1, 2, 3 or 4 rows at once scores 100, 300, 500 or 800 times the level. Turning a T piece into a tight slot is a T-spin, worth more. Clears in a row build a combo, and clearing the whole well pays a big bonus.',
        'Every 10 rows the level goes up and the gems fall faster.',
        'Pause to choose the starting level, how far a swipe has to travel, and whether to show three buttons or all seven.',
      ],
    },
    {
      id: 'pantry' as const, daily: true, mount: async (app: HTMLElement) => (await import('./pantry/play.ts')).mountPantry(app),
      name: 'Pantry Panic', category: 'Action',
      description: 'Gobble every crumb in the cupboard maze before the cats catch you.',
      best: pantry.best, saved: Boolean(pantry.saved),
      note: pantry.level ? `Farthest level ${pantry.level}` : '',
      reset: clearPantry,
      rules: [
        'Swipe anywhere below the title, tap the arrows or use the arrow keys or WASD to steer. You can turn early: the mouse takes the next opening in the direction you chose.',
        'Eat every crumb to clear the level. There are four cupboards, each with its own maze, and each level is a little faster.',
        'The four cats hunt in different ways. The red cat chases you directly, the pink cat cuts you off, the blue cat works with the red one and the orange cat loses its nerve up close.',
        'Big cheese wedges scare the cats for a few seconds. Catch scared cats for 200, 400, 800 and 1,600 points. They flash when they are about to recover.',
        'Treats appear below the cats’ house twice a level for bonus points. The side tunnel wraps around and slows the cats. You earn an extra life at 10,000 points.',
      ],
    },
    {
      id: 'ridge' as const, daily: true, mount: async (app: HTMLElement) => (await import('./ridge/play.ts')).mountRidge(app),
      name: 'Rumble Ridge', category: 'Action',
      description: 'Hit the gas, fly off ramps and land monster truck flips.',
      best: ridge.best, saved: Boolean(ridge.saved),
      note: ridge.distance ? `Farthest drive ${ridge.distance.toLocaleString()} m` : '',
      reset: clearRidge,
      rules: [
        'Your truck drives itself. Hold Gas to go faster or Brake to slow down. The faster you hit a striped ramp, the higher you fly. Big ramps throw you highest.',
        'In the air the same two buttons become Backflip and Frontflip, so Gas held off a ramp goes straight into a frontflip. Hold one to spin and let go as your wheels come back underneath you. Landing on your roof costs a heart.',
        'One flip earns 250 points, two in one flight earn 1,000 and three earn 2,250, plus a burst of nitro. Flips off ramps also refill some fuel and build a flip streak that multiplies flip points up to x5. A bad landing resets the streak.',
        'Tap Jump or the track to hop anywhere. A flip off a hop still scores, but it does not build the streak or add fuel.',
        'Drive through junk cars, crates and red barrels to smash them; a barrel blows up into nitro. Follow the stars and pick up fuel cans. Gas burns fuel faster.',
        'Smash through cars, crates and boost barrels on your way to the ramps. The drive ends when you run out of fuel or lose all your hearts.',
        'Every 1,000 meters brings a new land: Red Canyon, Snow Pass and the Lost Jungle.',
        'Stars, smashes, flips and distance earn coins. Pause or finish a drive to open the Garage, where coins buy new vehicles, parts and power-ups. Beat the goals for bonus coins.',
        'Power-ups are used once. Stock up and pack one per drive. Rescue drops can be called at any time in a drive, as many as you have.',
        'On a keyboard, hold Right or D for gas and frontflips, Left or A for brake and backflips, and jump with Space or Up.',
      ],
    },
    {
      id: 'trail' as const, daily: true, mount: async (app: HTMLElement) => (await import('./trail/play.ts')).mountTrail(app),
      name: 'Fox Trail', category: 'Action',
      description: 'Run, jump and stomp your way to the flag.',
      best: trail.best, saved: Boolean(trail.saved),
      note: trail.level ? `Farthest course ${trail.level}` : '',
      reset: clearTrail,
      rules: [
        'Hold the arrows to run and tap Jump, or tap the course itself. Hold the jump longer to go higher. On a keyboard, use the arrow keys or A and D, and Space to jump.',
        'Land on a critter to beat it. Stomp several before touching the ground for bigger points. Touching one from the side costs a heart, and so do thorns and pits.',
        'Jump into golden blocks from below. They hold acorns, an acorn cap that takes one knock, a heart or starlight that makes you unbeatable for a while. Every 25 acorns wins a heart back, or 250 points if your hearts are full.',
        'Red mushrooms launch you high and some platforms move. The lantern halfway along saves your place after a fall.',
        'Each course hides three golden acorns. Some need a bounce off a bee, a spring or the right block. Find all three for 1,000 points and a heart.',
        'Every fourth course ends with the Badger King. Jump his charge, then stomp him three times. The brambles part when he flees.',
        'Reach the flag before time runs out to win a heart back and move to the next course. Courses grow longer and trickier. The run ends when your hearts are gone.',
      ],
    },
    {
      id: 'nova' as const, daily: true, mount: async (app: HTMLElement) => (await import('./nova/play.ts')).mountNova(app),
      name: 'Nova Wing', category: 'Action',
      description: 'Fly sideways into space and down the motherships.',
      best: nova.best, saved: Boolean(nova.saved),
      note: nova.stage ? `Farthest stage ${nova.stage}` : '',
      reset: clearNova,
      rules: [
        'Drag anywhere to fly. Your ship moves with your finger and fires by itself. On a keyboard, use the arrow keys or WASD.',
        'Only the bright blue dot at the middle of your ship can be hit by enemy fire, so you can slip through tight gaps.',
        'Wipe out a whole line of purple darts, or shoot a red carrier, to drop a capsule. P adds firepower, W adds a wingman, S is a shield, B is a bomb and the heart restores a life.',
        'A bomb clears all enemy fire and hurts everything on screen. Tap Bomb, or press Space or B.',
        'Three weapons: the Blaster spreads wide, the Laser cuts through lines of enemies and Seekers chase their targets. Grab a G, L or M capsule to switch, or pick your starting weapon in the pause menu, where you can also set how fast dragging moves the ship.',
        'A different boss closes each stage: the Mothership, the Star Jelly, the Iron Crab and the Crystal Fortress. Beat it for a bonus and an extra bomb, and shoot down any escorts for a capsule. Quick kills build a chain worth up to four times the points. A hit costs a life and a wingman, or one level of firepower if you have no wingman. Your firepower, wingmen and shield are shown under the field.',
      ],
    },
    {
      id: 'rampart' as const, daily: true, mount: async (app: HTMLElement) => (await import('./rampart/play.ts')).mountRampart(app),
      name: 'Rampart Rush', category: 'Strategy',
      description: 'Lead your hero, send troops and hold the castle.',
      best: rampart.best, saved: Boolean(rampart.saved),
      note: rampart.wave ? `Best wave ${rampart.wave}` : '',
      reset: clearRampart,
      rules: [
        'Enemies march from the right. Hold your castle and push your army into their camp. If your castle breaks, the run ends. Tap a troop to send it; each one costs supplies and needs a moment before you can send another.',
        'Tap the field to send your hero there, or hold the arrows. The hero attacks nearby enemies. Slam stuns everyone close by, and Rally heals your army and speeds it up for 6 seconds.',
        'Stand by an outpost to raise your flag. Each one you hold brings in more supplies, but enemies can take it back.',
        'Archers hit flyers twice as hard. Mages break the armor on ogres and rams. Shields stop climbers, who run past everyone else. Only quick damage stops a battering ram.',
        'Troops and your hero attack the camp when they reach it, but its archers shoot back. Destroy it to earn a bonus and stop any more enemies that wave. The next camp is stronger. Choose one of three upgrades after each wave. A warlord leads every fifth wave. If your hero falls, they return to the castle after 7 seconds.',
        'On a keyboard, use A and D to move, 1 to 4 for troops, Q for Slam and E for Rally. Drag the field or tap the map to look around.',
      ],
    },
    {
      id: 'swarm' as const, daily: true, mount: async (app: HTMLElement) => (await import('./swarm/play.ts')).mountSwarm(app),
      name: 'Firefly Swarm', category: 'Action',
      description: 'Carry the lantern and outlast the night bugs.',
      best: swarm.best, saved: Boolean(swarm.saved),
      note: swarm.time ? `Longest run ${Math.floor(swarm.time / 60)}:${String(swarm.time % 60).padStart(2, '0')}` : '',
      reset: clearSwarm,
      rules: [
        'Drag anywhere, or use the arrow keys or WASD, to walk. Your powers fire on their own, so all you do is move.',
        'Bugs drop light when they fall. Collect enough to level up, then choose one of three powers or charms.',
        'You can carry four powers. Raise one to level 5 while holding its matching charm, and its final form appears the next time you level up.',
        'The swarm thickens as time passes. Wasps are fast, beetles are tough and grubs spit from a distance. Pink shots hurt, so step around them.',
        'A boss arrives every three minutes. It drops a heart and a pile of light. The run ends when your health runs out.',
      ],
    },
    {
      id: 'comet' as const, daily: true, mount: async (app: HTMLElement) => (await import('./comet/play.ts')).mountComet(app),
      name: 'Comet Golf', category: 'Puzzle',
      description: 'Sling a comet around planets and into the cup.',
      best: comet.best, saved: Boolean(comet.saved),
      note: comet.card ? `Fewest strokes ${comet.card}` : '',
      reset: clearComet,
      rules: [
        'Pull back anywhere on the hole and let go to launch. The dotted line shows how the shot starts. Planets bend the rest.',
        'Landing on a planet stops the comet there, ready for your next shot. Planets on a dotted track move only while the comet flies, so take your time.',
        'Green pads bounce you away with extra speed. A black hole or a trip into deep space puts you back where you were and still costs a stroke.',
        'Beat par for more points. Each star you pass through is worth 100, and a hole in one is worth 1,000. You move on after four strokes over par.',
        'Every run is a new nine-hole course. On a keyboard, aim with left and right, set the power with up and down, then press Space.',
      ],
    },
    {
      id: 'words' as const, daily: true, mount: async (app: HTMLElement) => (await import('./words/play.ts')).mountWords(app),
      name: 'Word Vine', category: 'Puzzle',
      description: 'Trace letters into words and beat the thorns.',
      best: words.best, saved: Boolean(words.saved),
      note: words.longest ? `Longest word ${words.longest}` : '',
      reset: clearWords,
      rules: [
        'Drag across touching letters, in any direction, to spell a word of three letters or more. You can also type it and press Enter.',
        'Longer words are worth far more. Five letters also clear the tiles around the last one, and six clear its whole row. Several long words in a row raise your multiplier.',
        'Gold letters double the word. Clear enough letters to fill the vine at the top and you reach the next level, with another shuffle and points for every word to spare.',
        'You lose a life in two ways. One: you get 10 words per level, and running out before the vine is full costs a life. Two: red thorn letters count down with every word you play, and one that reaches zero costs a life. Use a thorn letter in a word to get rid of it.',
        'The run ends when you lose all three lives. Each level needs more letters and grows more thorns, so longer words matter more and more. A word of seven letters wins back a life. There’s no clock, so take your time.',
      ],
    },
    {
      id: 'hop' as const, daily: false, mount: async (app: HTMLElement) => (await import('./hop/play.ts')).mountHop(app),
      name: 'Cloud Hop', category: 'Action',
      description: 'Bounce from the meadow all the way to deep space.',
      best: hop.best, saved: Boolean(hop.saved), note: '',
      reset: () => saveClimb(startClimb()),
      rules: [
        'Tap anywhere on the sky or press Space when the moving cloud is above the bunny. The cloud glows when you can land.',
        'Each hop earns 10 points. Land in the middle for 5 extra. Every fifth cloud carries a star worth 25 more. Three perfect landings in a row double your points, and longer streaks reach four times.',
        'Pink clouds bounce you up two at once. Yellow clouds stop and start. Thunderclouds are only safe while they aren’t sparking. Purple clouds shrink while you wait. In space, rocks speed up and slow down.',
        'Climb through six skies, from the meadow to deep space. Clouds get smaller and faster all the way up, and from the tenth hop the one you’re standing on gives way if you wait too long.',
        'You have three hearts. A miss, a shock or a fall costs one. Reaching a new sky or landing eight perfect jumps in a row wins one back.',
      ],
    },
    {
      id: 'merge' as const, daily: true, mount: async (app: HTMLElement) => (await import('./merge/play.ts')).mountMerge(app),
      name: 'Berry Merge', category: 'Puzzle',
      description: 'Slide fruit together and grow a bigger harvest.',
      best: merge.best, saved: Boolean(merge.saved),
      note: merge.tile ? `Best fruit ${fruitName(merge.tile)}` : '',
      reset: () => saveMerge(null),
      rules: [
        'Swipe on the board, or use the arrow keys, to slide every fruit. A new cherry or strawberry appears after each slide.',
        'Two matching fruit merge into the next fruit and add that value to your score. Cherries become strawberries, then blueberries, all the way to a starfruit.',
        'Fill the order above the board to earn a power. Remove takes away one fruit, and Swap trades two. Undo takes back your last move.',
        'The run ends when the board is full, no neighbors match and you have no powers left.',
      ],
    },
    {
      id: 'bounce' as const, daily: false, mount: async (app: HTMLElement) => (await import('./bounce/play.ts')).mountBounce(app),
      name: 'Brick Bounce', category: 'Action',
      description: 'Bounce the ball and clear every brick.',
      best: bounce.best, saved: Boolean(bounce.saved),
      note: bounce.level ? `Best level ${bounce.level}` : '',
      reset: clearBounce,
      rules: [
        'Drag across the field, or hold the arrow keys, to move the paddle. A short tap launches the ball, and so do Space and Enter.',
        'Break bricks without touching the paddle to build a combo worth up to five times the points. Dots show how many hits a brick needs. Bombs blow up everything near them.',
        'Coin bricks always drop a pickup, and other bricks sometimes do. Catch them for extra balls, a wider paddle, a fireball or a lost life.',
        'Every fifth level is a boss wall. Break the moving core and the whole wall comes down. You lose a life when your last ball falls, and the run ends after three.',
      ],
    },
    {
      id: 'stack' as const, daily: false, mount: async (app: HTMLElement) => (await import('./stack/play.ts')).mountStack(app),
      name: 'Moon Stack', category: 'Action',
      description: 'Drop moon blocks and build a tall tower.',
      best: stack.best, saved: Boolean(stack.saved),
      note: stack.height ? `Best height ${stack.height}` : '',
      reset: clearStack,
      rules: [
        'Tap the sky, or press Space, to drop the moving block onto the tower.',
        'Any part that hangs past the block below is sliced away, so the next block is narrower. A centered drop earns bonus points and grows the block back.',
        'Five perfect drops in a row start a moonglow, which doubles your points until a drop is off center.',
        'Orange blocks surge and slow down. Purple blocks grow and shrink. The run ends when a drop misses the tower.',
      ],
    },
    {
      id: 'match' as const, daily: true, mount: async (app: HTMLElement) => (await import('./match/play.ts')).mountMatch(app),
      name: 'Lantern Match', category: 'Puzzle',
      description: 'Flip lanterns and find every matching pair.',
      best: match.best, saved: Boolean(match.saved),
      note: match.round ? `Best round ${match.round}` : '',
      reset: clearMatch,
      rules: [
        'Every lantern lights up for a moment at the start of a round. Then tap two to flip them. A matching pair stays lit and scores points.',
        'Matches in a row earn more. Each round has a move limit that gets tighter, and spare moves are worth bonus points.',
        'Match a peek pair (◉) to see the whole board again. Match a wild pair (★) to light another pair for free. Miss with a swap lantern (⇄) and it trades places with another.',
        'The run ends when the moves run out.',
      ],
    },
    {
      id: 'snake' as const, daily: true, mount: async (app: HTMLElement) => (await import('./snake/play.ts')).mountSnake(app),
      name: 'Garden Snake', category: 'Action',
      description: 'Steer through the garden and eat every berry.',
      best: snake.best, saved: Boolean(snake.saved),
      note: snake.length ? `Best length ${snake.length}` : '',
      reset: clearSnake,
      rules: [
        'Swipe on the garden, tap an arrow, or use the arrow keys to steer. The snake starts when you choose a direction.',
        'Each berry grows the snake and adds points. Eat berries quickly to build a chain worth up to four times the points.',
        'Golden berries are worth more the sooner you reach them. A snail shell slows you down for a while, and a mushroom makes you shorter. All three disappear if you wait.',
        'Every eight berries you enter a new garden with stones to avoid. The run ends if the snake hits a wall, a stone or its own tail.',
      ],
    },
    {
      id: 'pop' as const, daily: true, mount: async (app: HTMLElement) => (await import('./pop/play.ts')).mountPop(app),
      name: 'Pond Pop', category: 'Puzzle',
      description: 'Pop matching lily pads and hit each level’s target.',
      best: pop.best, saved: Boolean(pop.saved),
      note: [pop.level && `Best level ${pop.level}`, pop.classic && `Classic best ${pop.classic.toLocaleString()}`].filter(Boolean).join(' · '),
      reset: clearPop,
      rules: [
        'Tap a lily pad that touches at least two others of the same color. The whole group pops and new pads drop in.',
        'Reach the target before you run out of pops. Bigger groups score far more, and any pops left over earn 40 points each.',
        'Pop six or more to make a row pad, or nine or more to make a color pad. Pop a special pad with its group to clear its row or its color.',
        'Stones appear from level 3 and break when you pop beside them. A fifth color joins at level 4.',
      ],
    },
    {
      id: 'echo' as const, daily: true, mount: async (app: HTMLElement) => (await import('./echo/play.ts')).mountEcho(app),
      name: 'Echo Chime', category: 'Puzzle',
      description: 'Echo the tune back to a band of animal singers.',
      best: echo.best, saved: Boolean(echo.saved),
      note: echo.song ? `Reached song ${echo.song}` : '',
      reset: clearEcho,
      rules: [
        'Listen to the singers, then tap them in the same order. You can also use the number keys.',
        'Every song has four verses, and each verse adds to the same tune. Later songs are longer and faster, and more singers join in.',
        'From song 2, each song has a twist: duets, singers who change places, tunes you echo backward, or a stage with the lights out.',
        'Tap in time with the rhythm for extra points. Eight in a row puts you in the groove and doubles them. You never lose anything for taking it slow.',
        'You have three lives. A wrong singer costs one, and finishing a song wins one back. You can listen again once per song.',
      ],
    },
    {
      id: 'catch' as const, daily: true, mount: async (app: HTMLElement) => (await import('./catch/play.ts')).mountCatch(app),
      name: 'Star Catch', category: 'Action',
      description: 'Catch falling stars before they slip past.',
      best: caught.best, saved: Boolean(caught.saved), note: '',
      reset: clearCatch,
      rules: [
        'Drag across the sky, or use the arrow keys, to move the basket.',
        'A plain star is worth 10 points and a gold star 25. Ten catches in a row double your points, and longer streaks reach four times.',
        'Missing a star ends your streak and costs 5 points, but never a life. Star showers are free.', 'Dodge the meteors. Each hit costs a life, and they come thicker the longer you last.',
        'Magnets pull stars to you, hourglasses slow everything down, arrows widen the basket and hearts restore a life.',
      ],
    },
    {
      id: 'slide' as const, daily: true, mount: async (app: HTMLElement) => (await import('./slide/play.ts')).mountSlide(app),
      name: 'Tile Slide', category: 'Puzzle',
      description: 'Slide the pieces and rebuild five pictures.',
      best: slide.best, saved: Boolean(slide.saved),
      note: slide.classic ? `Classic best ${slide.classic.toLocaleString()}` : '',
      reset: clearSlide,
      rules: [
        'Tap any tile in line with the gap to slide it, and every tile between, toward the gap. That counts as one move.',
        'Rebuild the small picture above the board. The numbers show where each piece goes.',
        'Fewer moves earn up to three stars and more points. A run is five boards: two small, then three large.',
      ],
    },
    {
      id: 'jigsaw' as const, daily: true, mount: async (app: HTMLElement) => (await import('./jigsaw/play.ts')).mountJigsaw(app),
      name: 'Picture Snap', category: 'Puzzle',
      description: 'Swap picture cards until the jigsaw snaps together.',
      best: jigsaw.best, saved: Boolean(jigsaw.saved),
      note: album ? `${album} of ${PICTURES.length} pictures found` : '',
      reset: clearJigsaw,
      rules: [
        'Drag a card onto another to swap them, or tap one and then the other. On a keyboard, move with the arrow keys and choose with Enter.',
        'As soon as two cards that belong side by side touch, they stick and move as one bigger piece. Dropping a piece on part of another can split it.',
        'You find out what the picture is by building it. If you get stuck, Hint shows where one card goes. You get three per picture, and each one costs 20 points. Skip swaps in a different picture.',
        'A run is five pictures: photos, old paintings, make-believe worlds and everyday rooms. Fewer moves earn up to three stars and more points.',
        'Every picture you finish goes in your album. Tap any picture there to play it, solved or not, or choose a theme. Next always brings a random one you haven’t solved.',
        'Pause to choose Relaxed, Classic or Expert, which goes up to 81 cards.',
      ],
    },
    {
      id: 'dash' as const, daily: true, mount: async (app: HTMLElement) => (await import('./dash/play.ts')).mountDash(app),
      name: 'Lane Dash', category: 'Action',
      description: 'Switch lanes and dodge the falling rocks.',
      best: dash.best, saved: Boolean(dash.saved), note: '',
      reset: clearDash,
      rules: [
        'Tap a side of the road, swipe, or use the arrow keys to change lanes. Swipe up, or press Space, to jump.',
        'Steer around boulders and jump the logs, which block every lane. Close calls and clean jumps earn 10 extra points.',
        'Collect coins in a row for more points each. A shield blocks one crash, and a magnet pulls in coins.',
        'The road speeds up and changes as you travel. The run ends after three crashes.',
      ],
    },
    {
      id: 'siege' as const, daily: false, mount: async (app: HTMLElement) => (await import('./game/play.ts')).mountPlay(app, () => go('/')),
      name: 'Siege Run', category: 'Strategy',
      description: 'Defend your keep against endless waves.',
      best: siege.score, saved: hasSavedRun(), note: `Best wave ${siege.wave}`, reset: clearRun,
      rules: [
        'Pick a map, then tap a + pad and choose a tower. The first wave waits for you to build. Call waves early to earn extra gold.',
        'Tap a tower to upgrade it or switch its aim. First targets the enemy nearest the keep, and Strong targets the most health. Choose a specialty at level 3.',
        'Every five waves you choose one of three upgrades that last for the whole run. The next wave waits while you decide.',
        'Bats fly along the dotted line, not the road. Blue shields grow back unless you keep hitting them. Slimes split in two.',
        'A boss leads every tenth wave. The Warlord calls in grunts, the Frost Queen freezes towers until you tap the ice, and the Iron Rhino charges through slows.',
        'Mines, Rush and Nova share your charges. Mines hit ground enemies only. Clear waves 10, 20, 30 and 40 to unlock four more towers. The run ends at zero lives.',
      ],
    },
  ]
}

export type Game = ReturnType<typeof library>[number]

export function bests(): Record<string, number> {
  return Object.fromEntries(library().map(game => [game.id, game.best]))
}
