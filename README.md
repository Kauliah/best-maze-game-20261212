# best-maze-game-20261212

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Kauliah/best-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Kauliah/best-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Emberwick Labyrinth

A timed, torch-lit maze game for the browser. Explore a procedurally
generated labyrinth by lantern light while the parchment map fills in as
you walk. Collect every ember key to unchain the glowing EXIT gate, then
escape against the clock — every run is timed, every move counted.

Entered in the make.fun bounty
[Make the best maze game](https://make.fun/c/best-maze-game-20261212-1200).

## How to play

- **Objective:** find all the ember keys hidden in dead ends, then reach
  the glowing EXIT gate before your time balloons past par.
- **The map fills as you walk** — explored corridors are inked onto the
  sidebar map with an explored-percentage counter. The EXIT, keys you
  have seen, portals and the Warden are marked on it.
- **Wrong turns cost:** an empty dead end is −25 score; gems in dead
  ends are +100 and keys +250, so detours are a gamble.
- **Spike traps** add 5 seconds and −50 score. **Portals** fold the
  maze between two distant corners. From level 2 the **Warden** hunts
  you by shortest path — getting caught sends you back to the entrance
  with +10 seconds.
- **Lantern flares** (limited) burst light wide and ink a whole area
  onto your map at once. A **compass** always points at your current
  objective with its step distance.
- Levels grow larger with more keys, traps and a faster Warden.
  Difficulty (Easy / Normal / Hard), level select and a daily seeded
  maze are on the title screen. Finish under par for three stars.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys (hold to keep walking) | Move |
| Click / tap a corridor | Walk there by shortest path |
| Swipe, or the on-screen D-pad | Move (touch) |
| F | Lantern flare |
| P / Esc | Pause |
| R | Restart level |
| N | New maze |
| M | Mute |
| Enter | Start / next level |

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The game is static files under `game/` (HTML + ES modules, canvas-drawn
art, WebAudio sound, no network, no assets, no build step). Hand-in:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Source layout

- `game/src/maze-generator.js` — seeded recursive-backtracker mazes with
  braiding (loops), BFS distances/paths, spread-out feature placement.
- `game/src/game-state.js` — the rules: movement, collision, keys, gems,
  traps, portals, the Warden, scoring, explored map, win detection.
- `game/src/renderer.js` — torch-lit maze view, stone walls, EXIT gate.
- `game/src/minimap.js` — the filling parchment map.
- `game/src/hud.js` — header, sidebar (clock/moves/score/keys/compass),
  title, pause and level-complete panels.
- `game/src/input.js`, `game/src/audio.js`, `game/src/rng.js`,
  `game/src/shots.js`, `game/src/main.js` — input, synth sound, seeded
  RNG, deterministic screenshot setups, and the shell.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
