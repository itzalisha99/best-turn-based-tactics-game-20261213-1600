# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/itzalisha99/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/itzalisha99/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

## TIDEWARDENS — turn-based tactics of the sinking light

Five wardens hold a lighthouse against the drowned. Three maps, one tide that
floods on a published schedule, and a boss that tolls.

- **3-map campaign** — rout the shallows, silence 3 tide-bells in the wreck,
  destroy THE DROWNED BELL. A relic choice (1 of 3, from 8) between maps.
- **5 wardens × 3 abilities** — Anchor (push/shield), Tidecaller (pull/heal),
  Lantern (mark/flash), Harpooner (pierce/reel), Stormglass (chain lightning,
  swap). **6 drowned kinds** including a summoning boss.
- **Initiative turn order** — speed decides, the bar never lies; enemy intent
  arrows forecast who each enemy will hit.
- **Terrain is the plan** — reef and kelp cover, high rock (+hit, +damage,
  +range), shallows that conduct lightning and flood for 4 damage at high
  tide, deep water that punishes pushes, wreckage that blocks sight, beacon
  stones that mend.
- **Honest dice** — hover a target for the exact hit chance and damage with
  every modifier listed (base, cover, height, mark, flank, blind); the battle
  log explains every miss.
- Undo-move, 3 difficulties, synthesised sea-organ audio (M mutes), mouse and
  full keyboard play (1/2/3, arrows/WASD, Enter, Space, U).

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Static files only, no build step, no network: `game/index.html` plus ES
modules under `game/src/` (config, maps, units, state, path, combat, ai,
render, audio, main — one clear job each).

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Copies `game/` and `screenshots/` to the output and writes `dossier.json`
with the vendored make.fun library. Byte-identical across runs.
