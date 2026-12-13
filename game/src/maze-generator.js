// maze-generator.js — procedural maze carving and graph queries.
//
// A maze is a grid of cells. Each cell stores a wall bitmask
// (N=1, E=2, S=4, W=8); a set bit means that side is walled. Generation is
// a recursive backtracker followed by "braiding": a few dead ends have a
// wall knocked through, which creates loops so a wrong turn can sometimes
// be recovered without full backtracking — route choice starts to matter.

import { makeRng } from './rng.js';

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: NORTH, opposite: SOUTH },
  { name: 'east', dx: 1, dy: 0, wall: EAST, opposite: WEST },
  { name: 'south', dx: 0, dy: 1, wall: SOUTH, opposite: NORTH },
  { name: 'west', dx: -1, dy: 0, wall: WEST, opposite: EAST },
];

export const keyOf = (x, y) => `${x},${y}`;
export const inBounds = (maze, x, y) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
export const wallsAt = (maze, x, y) => maze.cells[y * maze.cols + x];

/** True when a step from (x,y) in direction dir is blocked by a wall. */
export function isBlocked(maze, x, y, dir) {
  if (!inBounds(maze, x, y)) return true;
  if (wallsAt(maze, x, y) & dir.wall) return true;
  return !inBounds(maze, x + dir.dx, y + dir.dy);
}

/** Open neighbours of a cell: [{x, y, dir}] with dir the DIRS entry used. */
export function openNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    if (!isBlocked(maze, x, y, dir)) out.push({ x: x + dir.dx, y: y + dir.dy, dir });
  }
  return out;
}

/** How many open sides a cell has (1 = dead end, 2 = corridor, 3+ = junction). */
export function degreeOf(maze, x, y) {
  return openNeighbours(maze, x, y).length;
}

export function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (degreeOf(maze, x, y) === 1) out.push({ x, y });
    }
  }
  return out;
}

/**
 * Carve a maze. `braid` (0..1) is the share of dead ends that get an extra
 * opening, turning some cul-de-sacs into loops.
 */
export function generateMaze(cols, rows, seed, braid = 0.18) {
  const rng = makeRng(`maze:${seed}:${cols}x${rows}`);
  const cells = new Array(cols * rows).fill(NORTH | EAST | SOUTH | WEST);
  const visited = new Array(cols * rows).fill(false);
  const at = (x, y) => y * cols + x;

  // Recursive backtracker (iterative, explicit stack).
  const stack = [{ x: 0, y: rows - 1 }];
  visited[at(0, rows - 1)] = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[at(nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    const nx = cur.x + dir.dx;
    const ny = cur.y + dir.dy;
    cells[at(cur.x, cur.y)] &= ~dir.wall;
    cells[at(nx, ny)] &= ~dir.opposite;
    visited[at(nx, ny)] = true;
    stack.push({ x: nx, y: ny });
  }

  const maze = { cols, rows, cells, seed: String(seed) };

  // Braiding: knock a wall out of some dead ends to make loops.
  for (const end of deadEnds(maze)) {
    if (!rng.chance(braid)) continue;
    const closed = DIRS.filter((dir) => {
      const nx = end.x + dir.dx;
      const ny = end.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (cells[at(end.x, end.y)] & dir.wall);
    });
    if (closed.length === 0) continue;
    const dir = rng.pick(closed);
    cells[at(end.x, end.y)] &= ~dir.wall;
    cells[at(end.x + dir.dx, end.y + dir.dy)] &= ~dir.opposite;
  }
  return maze;
}

/**
 * Breadth-first distances from a cell to everywhere reachable.
 * Returns a Map key -> steps. The maze is fully connected, so every cell
 * is present; a missing key means unreachable (a bug the tests catch).
 */
export function bfsDistances(maze, start) {
  const dist = new Map([[keyOf(start.x, start.y), 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(keyOf(cur.x, cur.y));
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      const k = keyOf(next.x, next.y);
      if (!dist.has(k)) {
        dist.set(k, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

/**
 * Shortest path (list of cells, start excluded, goal included) or null.
 * `extraEdges` is an optional Map of "x,y" -> cell for portal links, so
 * click-to-move can route through a portal instead of around it.
 */
export function bfsPath(maze, start, goal, extraEdges = null) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const cameFrom = new Map([[keyOf(start.x, start.y), null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const neighbours = openNeighbours(maze, cur.x, cur.y);
    const portalTwin = extraEdges?.get(keyOf(cur.x, cur.y));
    if (portalTwin) neighbours.push({ x: portalTwin.x, y: portalTwin.y, dir: null });
    for (const next of neighbours) {
      const k = keyOf(next.x, next.y);
      if (cameFrom.has(k)) continue;
      cameFrom.set(k, cur);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [];
        let node = next;
        while (node && !(node.x === start.x && node.y === start.y)) {
          path.push({ x: node.x, y: node.y });
          node = cameFrom.get(keyOf(node.x, node.y));
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

/**
 * Pick `count` cells from `candidates` spread far apart: greedy maximin on
 * BFS distance from the start and from each other, so keys force a real
 * tour of the maze instead of clustering in one corner.
 */
export function spreadPicks(maze, candidates, count, anchor) {
  const pool = candidates.filter((c) => !(c.x === anchor.x && c.y === anchor.y));
  if (pool.length === 0 || count <= 0) return [];
  const fromAnchor = bfsDistances(maze, anchor);
  const chosen = [];
  const distMaps = [fromAnchor];
  while (chosen.length < Math.min(count, pool.length)) {
    let best = null;
    let bestScore = -1;
    for (const cand of pool) {
      if (chosen.some((c) => c.x === cand.x && c.y === cand.y)) continue;
      let nearest = Infinity;
      for (const map of distMaps) nearest = Math.min(nearest, map.get(keyOf(cand.x, cand.y)) ?? 0);
      // Slight bonus for dead ends: rewards hide at the end of wrong turns.
      const score = nearest + (degreeOf(maze, cand.x, cand.y) === 1 ? 3 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    chosen.push(best);
    distMaps.push(bfsDistances(maze, best));
  }
  return chosen;
}
