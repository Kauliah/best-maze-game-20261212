// game-state.js — the rules of Emberwick Labyrinth, with no DOM in sight:
// level setup, movement and collision, keys/gems/traps/portals, the Warden,
// scoring, the filling map's explored set, and win/lose detection. The
// renderer only reads this state; the headless tests drive it directly.

import {
  DIRS, bfsDistances, bfsPath, deadEnds, degreeOf, generateMaze, isBlocked, keyOf, spreadPicks,
} from './maze-generator.js';
import { makeRng } from './rng.js';

export const DIFFICULTIES = {
  easy: { label: 'Easy', sizeBonus: -2, keyBonus: 0, flares: 5, parMult: 1.35, wardenPeriod: 1.15, braid: 0.34 },
  normal: { label: 'Normal', sizeBonus: 0, keyBonus: 0, flares: 3, parMult: 1.0, wardenPeriod: 0.92, braid: 0.24 },
  hard: { label: 'Hard', sizeBonus: 3, keyBonus: 1, flares: 2, parMult: 0.85, wardenPeriod: 0.68, braid: 0.14 },
};

export const SCORE = {
  gem: 100,
  key: 250,
  wrongTurn: -25,
  trap: -50,
  trapSeconds: 5,
  caught: -200,
  caughtSeconds: 10,
  portal: 25,
  exploredCell: 2,
};

/** Maze size and feature counts for a level on a difficulty. */
export function levelConfig(level, difficulty = 'normal') {
  const d = DIFFICULTIES[difficulty] ?? DIFFICULTIES.normal;
  const cols = Math.min(29, 11 + level * 2 + d.sizeBonus);
  const rows = Math.min(19, 8 + level + Math.round(d.sizeBonus / 2));
  return {
    cols: Math.max(11, cols),
    rows: Math.max(9, rows),
    keys: Math.min(5, 1 + Math.ceil(level / 2) + d.keyBonus),
    gems: 5 + level * 2,
    traps: 2 + level,
    portals: level >= 2 ? 1 : 0,
    warden: level >= 2,
    flares: d.flares,
    braid: d.braid,
    parMult: d.parMult,
    wardenPeriod: d.wardenPeriod,
  };
}

/**
 * Build a fresh run. Start is the bottom-left corner; the exit is the
 * farthest dead end (by walking distance) in the right half, so the way
 * out is always a real journey. Keys sit in spread-out dead ends, gems
 * reward other cul-de-sacs, traps guard corridors, one portal pair links
 * two distant corners from level 2 on.
 */
export function createRun({ level = 1, difficulty = 'normal', seed = 'emberwick' } = {}) {
  const cfg = levelConfig(level, difficulty);
  const maze = generateMaze(cfg.cols, cfg.rows, `${seed}:L${level}:${difficulty}`, cfg.braid);
  const rng = makeRng(`features:${seed}:L${level}:${difficulty}`);
  const start = { x: 0, y: maze.rows - 1 };
  const fromStart = bfsDistances(maze, start);
  const ends = deadEnds(maze).filter((c) => !(c.x === start.x && c.y === start.y));

  const exitPool = ends.filter((c) => c.x >= maze.cols / 2);
  const exit = (exitPool.length ? exitPool : ends)
    .reduce((best, c) => ((fromStart.get(keyOf(c.x, c.y)) ?? 0) > (fromStart.get(keyOf(best.x, best.y)) ?? 0) ? c : best),
      { x: maze.cols - 1, y: 0 });

  const taken = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y)]);
  const freeEnds = ends.filter((c) => !taken.has(keyOf(c.x, c.y)));
  const keyCells = spreadPicks(maze, freeEnds, cfg.keys, start);
  keyCells.forEach((c) => taken.add(keyOf(c.x, c.y)));

  const gemPool = rng.shuffle(ends.filter((c) => !taken.has(keyOf(c.x, c.y))));
  const gems = gemPool.slice(0, cfg.gems).map((c) => ({ ...c, taken: false }));
  gems.forEach((g) => taken.add(keyOf(g.x, g.y)));

  const corridorCells = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (taken.has(keyOf(x, y))) continue;
      if (degreeOf(maze, x, y) === 2 && (fromStart.get(keyOf(x, y)) ?? 0) > 6) corridorCells.push({ x, y });
    }
  }
  const traps = spreadPicks(maze, corridorCells, cfg.traps, start)
    .map((c) => ({ ...c, sprung: false }));
  traps.forEach((t) => taken.add(keyOf(t.x, t.y)));

  let portals = [];
  if (cfg.portals > 0) {
    // Portals claim their spots before gems fill the dead ends: prefer
    // cul-de-sacs, but any far-apart pair of cells will do.
    let spots = spreadPicks(maze, ends.filter((c) => !taken.has(keyOf(c.x, c.y))), 2, start);
    if (spots.length < 2) {
      const anywhere = [];
      for (let y = 0; y < maze.rows; y++) {
        for (let x = 0; x < maze.cols; x++) {
          if (!taken.has(keyOf(x, y)) && (fromStart.get(keyOf(x, y)) ?? 0) > 8) anywhere.push({ x, y });
        }
      }
      spots = spreadPicks(maze, anywhere, 2, start);
    }
    if (spots.length === 2) portals = spots.map((c, i) => ({ ...c, pair: 1 - i, hue: i }));
  }

  // Par time: walk the key tour greedily, at a brisk-but-human pace.
  let tour = 0;
  let at = start;
  const remaining = [...keyCells];
  while (remaining.length) {
    const dist = bfsDistances(maze, at);
    remaining.sort((a, b) => (dist.get(keyOf(a.x, a.y)) ?? 0) - (dist.get(keyOf(b.x, b.y)) ?? 0));
    const next = remaining.shift();
    tour += dist.get(keyOf(next.x, next.y)) ?? 0;
    at = next;
  }
  tour += bfsDistances(maze, at).get(keyOf(exit.x, exit.y)) ?? 0;
  const parSeconds = Math.max(30, Math.round((tour * 0.62 + 18) * cfg.parMult));

  const state = {
    level, difficulty, seed: String(seed), maze, cfg,
    start, exit,
    player: { ...start },
    facing: 'east',
    keys: keyCells.map((c) => ({ ...c, taken: false })),
    keysHeld: 0,
    gems, traps, portals,
    warden: cfg.warden ? { x: exit.x, y: exit.y, cooldown: 0, grace: 0 } : null,
    explored: new Set(),
    visited: new Set([keyOf(start.x, start.y)]),
    moves: 0,
    score: 0,
    elapsed: 0,
    penaltySeconds: 0,
    flares: cfg.flares,
    flareUntil: 0,
    portalCooldown: 0,
    status: 'playing', // playing | won
    message: '',
    messageUntil: 0,
    events: [],
    parSeconds,
    tourCells: tour,
    wrongTurns: 0,
    gemsFound: 0,
    trapsSprung: 0,
    timesCaught: 0,
    finishedAt: null,
    finalScore: null,
    stars: 0,
  };
  revealAround(state, start.x, start.y, 1, true);
  return state;
}

/**
 * Mark cells around (cx,cy) as explored — this is what inks the map.
 * Walking inks a small cross (Manhattan radius 1: where you stand and the
 * corridor mouths you can see), so the map visibly fills step by step;
 * a flare inks the full square around you at once.
 */
export function revealAround(state, cx, cy, r, manhattan = false) {
  let added = 0;
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (manhattan && Math.abs(x - cx) + Math.abs(y - cy) > r) continue;
      if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) continue;
      const k = keyOf(x, y);
      if (!state.explored.has(k)) {
        state.explored.add(k);
        added++;
      }
    }
  }
  return added;
}

export const exploredPercent = (state) =>
  Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);

export const exitUnlocked = (state) => state.keysHeld >= state.keys.length;
export const totalSeconds = (state) => state.elapsed + state.penaltySeconds;

function say(state, text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = state.elapsed + seconds;
}

function emit(state, type, x, y, text) {
  state.events.push({ type, x, y, text, at: state.elapsed });
}

/**
 * Attempt one grid step. Returns a result tag the shell turns into sound
 * and animation: 'moved' | 'blocked' | 'locked' | 'won' | 'caught'.
 */
export function stepPlayer(state, dirName) {
  if (state.status !== 'playing') return 'blocked';
  const dir = DIRS.find((d) => d.name === dirName);
  if (!dir) return 'blocked';
  state.facing = dirName;
  const { x, y } = state.player;
  if (isBlocked(state.maze, x, y, dir)) {
    emit(state, 'bump', x, y, '');
    return 'blocked';
  }
  const nx = x + dir.dx;
  const ny = y + dir.dy;

  // The gate itself refuses entry until every ember key is held.
  if (nx === state.exit.x && ny === state.exit.y && !exitUnlocked(state)) {
    say(state, `The gate is locked — ${state.keys.length - state.keysHeld} ember key(s) still missing.`);
    emit(state, 'locked', nx, ny, 'LOCKED');
    return 'locked';
  }

  state.player = { x: nx, y: ny };
  state.moves++;
  const firstVisit = !state.visited.has(keyOf(nx, ny));
  state.visited.add(keyOf(nx, ny));
  revealAround(state, nx, ny, 1, true);
  let result = 'moved';

  const key = state.keys.find((k) => !k.taken && k.x === nx && k.y === ny);
  if (key) {
    key.taken = true;
    state.keysHeld++;
    state.score += SCORE.key;
    emit(state, 'key', nx, ny, `+${SCORE.key} KEY ${state.keysHeld}/${state.keys.length}`);
    say(state, exitUnlocked(state)
      ? 'Every ember key is yours — the EXIT gate stands open!'
      : `Ember key ${state.keysHeld} of ${state.keys.length}. The gate still holds.`);
  }

  const gem = state.gems.find((g) => !g.taken && g.x === nx && g.y === ny);
  if (gem) {
    gem.taken = true;
    state.gemsFound++;
    state.score += SCORE.gem;
    emit(state, 'gem', nx, ny, `+${SCORE.gem}`);
  }

  const trap = state.traps.find((t) => !t.sprung && t.x === nx && t.y === ny);
  if (trap) {
    trap.sprung = true;
    state.trapsSprung++;
    state.score = Math.max(0, state.score + SCORE.trap);
    state.penaltySeconds += SCORE.trapSeconds;
    emit(state, 'trap', nx, ny, `SPIKES! +${SCORE.trapSeconds}s`);
    say(state, `Spike trap! +${SCORE.trapSeconds} seconds on the clock.`);
  }

  // A fresh dead end with nothing in it is a wrong turn, and it costs.
  const isExitCell = nx === state.exit.x && ny === state.exit.y;
  if (firstVisit && !key && !gem && !isExitCell && degreeOf(state.maze, nx, ny) === 1) {
    state.wrongTurns++;
    state.score = Math.max(0, state.score + SCORE.wrongTurn);
    emit(state, 'wrongturn', nx, ny, `${SCORE.wrongTurn} wrong turn`);
  }

  if (state.portalCooldown > 0) state.portalCooldown--;
  const portal = state.portals.find((p) => p.x === nx && p.y === ny);
  if (portal && state.portalCooldown === 0) {
    const twin = state.portals[portal.pair];
    state.player = { x: twin.x, y: twin.y };
    state.portalCooldown = 4;
    state.score += SCORE.portal;
    state.visited.add(keyOf(twin.x, twin.y));
    revealAround(state, twin.x, twin.y, 1, true);
    emit(state, 'portal', twin.x, twin.y, `PORTAL +${SCORE.portal}`);
    say(state, 'The portal folds the labyrinth — you emerge elsewhere.');
    result = 'portal';
  }

  if (state.warden && state.warden.grace <= 0
      && state.player.x === state.warden.x && state.player.y === state.warden.y) {
    return catchPlayer(state);
  }

  if (isExitCell && exitUnlocked(state)) {
    finishRun(state);
    return 'won';
  }
  return result;
}

/** The Warden catches you: back to the entrance, time and score sting. */
export function catchPlayer(state) {
  state.timesCaught++;
  state.score = Math.max(0, state.score + SCORE.caught);
  state.penaltySeconds += SCORE.caughtSeconds;
  state.player = { ...state.start };
  if (state.warden) state.warden.grace = 6;
  revealAround(state, state.start.x, state.start.y, 1, true);
  emit(state, 'caught', state.start.x, state.start.y, `CAUGHT! +${SCORE.caughtSeconds}s`);
  say(state, `The Warden caught you! Back to the entrance, +${SCORE.caughtSeconds}s.`);
  return 'caught';
}

/** One Warden step: hunt by shortest path when close, patrol otherwise. */
export function stepWarden(state, rngNext = Math.random) {
  const w = state.warden;
  if (!w || state.status !== 'playing') return;
  if (w.grace > 0) w.grace--;
  if (w.grace <= 0 && w.x === state.player.x && w.y === state.player.y) {
    catchPlayer(state);
    return;
  }
  const path = bfsPath(state.maze, w, state.player);
  if (path && path.length > 0 && path.length <= 14) {
    w.x = path[0].x;
    w.y = path[0].y;
  } else {
    const options = DIRS
      .filter((dir) => !isBlocked(state.maze, w.x, w.y, dir))
      .map((dir) => ({ x: w.x + dir.dx, y: w.y + dir.dy }))
      .filter((c) => !(c.x === state.exit.x && c.y === state.exit.y));
    if (options.length) {
      const pick = options[Math.floor(rngNext() * options.length)];
      w.x = pick.x;
      w.y = pick.y;
    }
  }
  if (w.grace <= 0 && w.x === state.player.x && w.y === state.player.y) catchPlayer(state);
}

/** Lantern flare: a burst of light that maps a wide area at once. */
export function useFlare(state) {
  if (state.status !== 'playing' || state.flares <= 0) return false;
  state.flares--;
  const added = revealAround(state, state.player.x, state.player.y, 4);
  state.flareUntil = state.elapsed + 1.6;
  emit(state, 'flare', state.player.x, state.player.y, `FLARE · ${added} cells mapped`);
  say(state, `Lantern flare! ${added} new cells inked onto your map.`);
  return true;
}

/** What the compass points at: nearest unheld key, else the exit. */
export function compassTarget(state) {
  const open = state.keys.filter((k) => !k.taken);
  if (open.length === 0) return { ...state.exit, kind: 'exit', label: 'EXIT' };
  const dist = bfsDistances(state.maze, state.player);
  open.sort((a, b) => (dist.get(keyOf(a.x, a.y)) ?? 0) - (dist.get(keyOf(b.x, b.y)) ?? 0));
  const target = open[0];
  return { ...target, kind: 'key', label: 'KEY', steps: dist.get(keyOf(target.x, target.y)) ?? 0 };
}

export function exitDistance(state) {
  return bfsDistances(state.maze, state.player).get(keyOf(state.exit.x, state.exit.y)) ?? 0;
}

/** Path for click-to-move (cells to walk, start excluded) or null.
 *  Portal pairs count as one step, so routes may fold through them. */
export function pathTo(state, goal, usePortals = true) {
  let edges = null;
  if (usePortals && state.portals.length === 2) {
    edges = new Map();
    for (const p of state.portals) {
      // Standing on a portal that is still cooling down cannot fold again,
      // so a route must not plan to leave through it right away.
      const standingHere = p.x === state.player.x && p.y === state.player.y;
      if (standingHere && state.portalCooldown > 0) continue;
      const twin = state.portals[p.pair];
      edges.set(keyOf(p.x, p.y), { x: twin.x, y: twin.y });
    }
  }
  return bfsPath(state.maze, state.player, goal, edges);
}

/** Direction name from one cell to an adjacent cell. */
export function directionBetween(from, to) {
  const dir = DIRS.find((d) => from.x + d.dx === to.x && from.y + d.dy === to.y);
  return dir ? dir.name : null;
}

function finishRun(state) {
  state.status = 'won';
  state.finishedAt = totalSeconds(state);
  const timeBonus = Math.max(0, Math.round((state.parSeconds - state.finishedAt) * 10));
  const mapBonus = state.explored.size * SCORE.exploredCell;
  state.finalScore = state.score + timeBonus + mapBonus;
  state.timeBonus = timeBonus;
  state.mapBonus = mapBonus;
  state.stars = state.finishedAt <= state.parSeconds ? 3
    : state.finishedAt <= state.parSeconds * 1.6 ? 2 : 1;
  emit(state, 'win', state.exit.x, state.exit.y, 'ESCAPED!');
}

/** mm:ss for the HUD clock. */
export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
