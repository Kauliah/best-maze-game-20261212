// shots.js — deterministic screenshot setups (?shot=cover|title|exit|win).
// Each setup plays the real game: it auto-walks shortest paths through the
// actual rules (collecting real keys and gems, inking the real map), then
// freezes the clock at a believable mid-run value. Nothing is composited;
// the screenshot is a genuine render of a genuine game state.

import { bfsPath } from './maze-generator.js';
import {
  createRun, directionBetween, exploredPercent, pathTo, stepPlayer,
} from './game-state.js';

/** Walk the player along the shortest path to a cell, through the rules. */
export function walkTo(state, goal, stopShort = 0, usePortals = true) {
  let guard = 0;
  while (guard++ < 600) {
    if (state.player.x === goal.x && state.player.y === goal.y) break;
    const path = pathTo(state, goal, usePortals);
    if (!path || path.length <= stopShort) break;
    if (path[0].x === state.player.x && path[0].y === state.player.y) continue;
    const dir = directionBetween(state.player, path[0]);
    if (!dir) {
      // A portal hop the cooldown will not allow yet: walk the long way.
      const plain = pathTo(state, goal, false);
      if (!plain || plain.length <= stopShort) break;
      const plainDir = directionBetween(state.player, plain[0]);
      if (!plainDir) break;
      stepPlayer(state, plainDir);
      continue;
    }
    const before = { ...state.player };
    const result = stepPlayer(state, dir);
    if (result === 'blocked' || result === 'locked') break;
    if (state.player.x === before.x && state.player.y === before.y) break;
    // A portal may have moved us; the loop simply re-plans from there.
  }
  return state;
}

function nearestKey(state) {
  const open = state.keys.filter((k) => !k.taken);
  if (!open.length) return null;
  return open
    .map((k) => ({ key: k, dist: (bfsPath(state.maze, state.player, k) ?? []).length }))
    .sort((a, b) => a.dist - b.dist)[0].key;
}

function parkWarden(state, awayFromPlayer = 6) {
  if (!state.warden) return;
  // Park the Warden on a corridor a few cells from the player: visible in
  // frame as a threat, never close enough to have caught anyone mid-shot.
  let best = null;
  let bestScore = Infinity;
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      const path = bfsPath(state.maze, state.player, { x, y });
      if (!path) continue;
      const score = Math.abs(path.length - awayFromPlayer);
      if (score < bestScore && !(x === state.exit.x && y === state.exit.y)) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  if (best) {
    state.warden.x = best.x;
    state.warden.y = best.y;
    state.warden.grace = 999;
    state.explored.add(`${best.x},${best.y}`);
  }
}

/**
 * Build the state for a named shot. Level 3 on Normal by default: a maze
 * big enough to look like a labyrinth, three keys, Warden and portals live.
 */
export function setupShot(name, seed = 'emberwick', level = 3, difficulty = 'normal') {
  const state = createRun({ level, difficulty, seed });

  if (name === 'title') {
    // A little ink on the map behind the title panel: halfway to a key.
    const key = nearestKey(state);
    const path = key ? pathTo(state, key) : null;
    if (key && path) walkTo(state, key, Math.floor(path.length / 2));
    state.elapsed = 0;
    state.moves = 0;
    state.score = 0;
    state.keysHeld = 0;
    state.keys.forEach((k) => { k.taken = false; });
    state.player = { ...state.start };
    parkWarden(state, 9);
    return { state, screen: 'title' };
  }

  if (name === 'cover') {
    // Two of three keys banked, a gem or two pocketed, then head for the
    // gate and stop where it glows in frame — mid-run, map half inked.
    walkTo(state, nearestKey(state));
    walkTo(state, nearestKey(state));
    const gem = state.gems.find((g) => !g.taken);
    if (gem && exploredPercent(state) < 42) walkTo(state, gem);
    // End geographically near the gate so it glows in frame: walk the
    // corridors (a portal hop would count as "close" from across the map).
    walkTo(state, state.exit, 4, false);
    if (exploredPercent(state) < 40) {
      const lastKey = nearestKey(state);
      if (lastKey) walkTo(state, lastKey, 6);
      walkTo(state, state.exit, 4, false);
    }
    state.elapsed = 84;
    state.message = 'Two keys banked — one more, then the gate.';
    state.messageUntil = 9999;
    parkWarden(state, 6);
    return { state, screen: 'playing' };
  }

  if (name === 'exit') {
    // Every key held, standing before the open gate.
    let key = nearestKey(state);
    while (key) {
      walkTo(state, key);
      key = nearestKey(state);
    }
    walkTo(state, state.exit, 2);
    state.elapsed = 131;
    state.message = 'Every ember key is yours — the EXIT gate stands open!';
    state.messageUntil = 9999;
    parkWarden(state, 8);
    return { state, screen: 'playing' };
  }

  if (name === 'win') {
    let key = nearestKey(state);
    while (key) {
      walkTo(state, key);
      key = nearestKey(state);
    }
    const gem = state.gems.find((g) => !g.taken);
    if (gem) walkTo(state, gem);
    state.elapsed = Math.max(40, state.parSeconds - 23);
    walkTo(state, state.exit, 0);
    parkWarden(state, 10);
    return { state, screen: 'won' };
  }

  return { state, screen: 'title' };
}
