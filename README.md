[![make.fun](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/mgigin/makefun-best-arcade-game-nitro-neon/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/mgigin/makefun-best-arcade-game-nitro-neon/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

# NITRO NEON — Midnight Grand Prix

A complete, original neon midnight street Grand Prix racer that plays offline in
a desktop browser from its own files (no library, no network request). Race 3
laps through a rain-slick neon city against 8 rival drivers: boost with nitro,
but every boost costs heat and grip — overheat and the car slows down. Draft
behind rivals to refill nitro, dodge traffic and oil, thread near misses for
bonus points, and finish P1.

Entry for the [make.fun bounty "Make the best arcade game"](https://make.fun/bounty/best-arcade-game-20261201-2000).

## Play

Open `game/index.html` in desktop Chrome (or serve the `game/` folder with any
static server — `node serve.ts`, then http://localhost:8080), and play with
the keyboard:

- **Arrow keys** — steer
- **Shift / Space** — nitro boost (BOOST +40 KM/H · HEAT +26 · GRIP −28%)
- **R** — instant restart after game over

One screen shows it all: position and lap at the top, score and combo, a live
leaderboard, the gap to the cars ahead and behind, the nitro meter with its
printed cost, and a game over screen with the final score and bonus breakdown.
The rule is learned in ten seconds — boost to go fast, don't overheat — and
mastered over a hundred races: slipstreaming refills nitro, near misses pay
for risk, and the rain gets heavier on the final lap.

## Layout

- `main.ts` — the entry program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored make.fun
  library
- `game/index.html` — the playable game (canvas 2D + ES modules, no network)
- `game/src/` — the game split by job: `config.js` (tuning), `random.js`
  (seeded RNG), `world.js` (simulation: rivals, traffic, oil, rain, nitro),
  `render.js` (drawing + HUD), `input.js` (keyboard), `audio.js` (WebAudio
  engine notes), `shots.js` (staged screenshot scenes), `main.js` (game loop)
- `vendor/makefun-game.ts` — the make.fun dossier library, copied from the
  kit unchanged
- `screenshots/` — 4 real renders of the game (first by name is the cover)
- `serve.ts`, `tools/shoot.mjs`, `tools/playtest.mjs` — local static server,
  screenshot tool, and playtest
- `shots.json` — the staged screenshot scenes and seeds
