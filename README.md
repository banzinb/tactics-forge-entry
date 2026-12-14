# ECHO MINE — a turn-based tactics game

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/banzinb/tactics-forge-entry/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/banzinb/tactics-forge-entry/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An entry for [make.fun's best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

A small, complete tactics fight on an orthogonal grid, in plain JavaScript with no build step and
no network request. Open `game/index.html` and play.

You hold the mine mouth of shaft 7 with four specialists; five hostiles hold the shaft. Clear every
hostile, **or** walk any unit onto the **EXIT** tile at the far end of the map.

## The board

10 × 8 tiles, one screen, four kinds of ground:

| Terrain | Effect |
|---|---|
| **Highland** | +1 range, +20% damage and +10 hit from it |
| **Cover** | anyone standing on it is 30% harder to hit and takes 20% less damage |
| **Wall** | impassable, blocks every shot |
| **Exit** | a unit that stands here extracts and wins |

## Your squad

| Unit | Move | Range | Hits | Ability |
|---|---|---|---|---|
| **Breaker** | 4 | 1 | 34 | `SHOVE` — push a target 1 tile and deal 4; a blocked shove slams for 8 |
| **Echoer** | 3 | 4 | 24 | `MARK` — allies gain +25% to hit the target, +25% damage |
| **Chorister** | 3 | 2 | 26 | `ECHO` — heal an ally 10 and hand it +1 AP |
| **Bulwark** | 2 | 1 | 40 | `GUARD` — adjacent allies take 40% less until your next turn |

The abilities are meant to chain: the Breaker shoves a Husk off its cover so the Echoer's shot is no
longer taxed 30%; the Chorister refunds the AP a shove cost; a marked target plus highland turns a
52% shot into an 87% one.

## The hostiles

**Husk** (melee pack), **Driller** (fast, 5 move), **Spitter** (range 3), **Warden** (32 hp, armor 4).
They act on the same rules you do: the AI scores every tile it can reach against every ally it could
shoot, and takes the best expected-damage shot.

## Turn order and action points

The strip along the top is the round's order by speed, current actor first. Each activation is
**2 AP**: move + fire, fire twice, or move + ability. A unit that moved shoots 5% worse — the
preview says so.

## Reading a shot before you take it

Hover any hostile and the damage preview prices the shot: hit chance and damage, with every term
that built them as a chip — `COVER -30%`, `HIGHLAND +10%`, `MARKED +25%`, `MOVED -5%` — plus the
chance it misses. Nothing is hidden; the numbers on screen are the numbers the resolver uses.

## Controls

| Input | Action |
|---|---|
| Click a unit | select it: blue tiles = where it can walk, red outline = what it can shoot |
| Click a blue tile | move there (1 AP) |
| Click a bracketed hostile | fire (1 AP) |
| `E` | the selected unit's ability, then click its target |
| `Space` | end this activation |
| `R` | restart |

## Source

```
game/index.html          the page
game/src/config.js       board size, tile map, terrain table, unit templates, tuning
game/src/grid.js         neighbours, distance, pathTo, reachableTiles, tilesInRange, line of sight
game/src/terrain.js      what a tile does to hit chance, damage and range
game/src/units.js        building both rosters, moving, activations
game/src/combat.js       previewDamage, whyMissed, resolveAttack, the four abilities
game/src/turn-order.js   the round's order and the strip's next actors
game/src/ai.js           the enemy's tile-and-target scoring
game/src/scenes.js       world building and the staged screenshot states
game/src/render.js       the board, tokens, overlays and turn strip
game/src/ui.js           the damage preview, unit card, log, deployment and result panels
game/src/main.js         boot, input, the loop
```

Screenshots are renders of `?shot=combat`, `?shot=deploy` and `?shot=result`, taken with
`node serve.ts` and a headless browser.

## Run it

```
node serve.ts            # game/ is on http://localhost:8080
```

or open `game/index.html` directly — the game makes no request at all.

`node main.ts` copies `game/` and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` with the vendored `vendor/makefun-game.ts`.

## License

MIT, see `LICENSE`.
