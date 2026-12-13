// main.js — the Emberwick Labyrinth shell: owns the canvas, the screen
// state (title / playing / paused / won), smooth step animation, particles
// and floating score text, the Warden's clock, and button routing. All
// rules live in game-state.js; all drawing in renderer/hud/minimap.

import { SoundBank } from './audio.js';
import {
  createRun, directionBetween, exploredPercent, formatClock, pathTo,
  stepPlayer, stepWarden, totalSeconds, useFlare,
} from './game-state.js';
import { drawHeader, drawPause, drawSidebar, drawTitle, drawWin } from './hud.js';
import { InputHandler } from './input.js';
import { VIEW, cameraFor, cellToScreen, drawMazeView, screenToCell } from './renderer.js';
import { dailySeed } from './rng.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundBank();

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotSeed = params.get('seed') ?? 'emberwick';
const shotLevel = Math.min(9, Math.max(1, Number(params.get('level') ?? 3) || 3));

const shell = {
  screen: 'title',
  difficulty: 'normal',
  level: 1,
  seed: 'emberwick',
  muted: false,
  buttons: [],
  frozen: Boolean(shotName),
};

let state;
if (shotName) {
  const setup = setupShot(shotName, shotSeed, shotLevel, 'normal');
  state = setup.state;
  shell.screen = setup.screen;
  shell.level = state.level;
  shell.difficulty = state.difficulty;
  shell.seed = state.seed;
} else {
  state = createRun({ level: 1, difficulty: 'normal', seed: shell.seed });
}

const anim = {
  displayX: state.player.x,
  displayY: state.player.y,
  fromX: state.player.x,
  fromY: state.player.y,
  tweenStart: 0,
  tweenMs: 118,
  moving: false,
  shake: 0,
  now: 0,
  particles: [],
  floaters: [],
};
let pathQueue = [];
let wardenTimer = 0;
let lastFrame = performance.now();
let statusTimer = 0;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(800 * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function announce() {
  statusEl.textContent =
    `Level ${state.level}. Time ${formatClock(totalSeconds(state))}. `
    + `Moves ${state.moves}. Score ${state.score}. `
    + `Keys ${state.keysHeld} of ${state.keys.length}. `
    + `Map ${exploredPercent(state)} percent explored.`;
}

function burst(cellX, cellY, color, count = 16) {
  const cam = cameraFor(state, anim.displayX, anim.displayY);
  const p = cellToScreen(cam, cellX, cellY);
  const cx = p.x + 29;
  const cy = p.y + 29;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const speed = 40 + Math.random() * 110;
    anim.particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 34,
      r: 2 + Math.random() * 3.4, life: 1, color,
    });
  }
}

const EVENT_FX = {
  key: { color: '#ffc94d', sound: 'key', burst: 22 },
  gem: { color: '#4dd8ff', sound: 'gem', burst: 14 },
  trap: { color: '#ff5d73', sound: 'trap', burst: 18 },
  portal: { color: '#b98cff', sound: 'portal', burst: 26 },
  flare: { color: '#ffcf87', sound: 'flare', burst: 30 },
  caught: { color: '#ff5d73', sound: 'caught', burst: 24 },
  locked: { color: '#2fe6a8', sound: 'locked', burst: 8 },
  wrongturn: { color: '#9aa5d6', sound: 'wrongTurn', burst: 0 },
  win: { color: '#2fe6a8', sound: 'win', burst: 46 },
  bump: { color: '#9aa5d6', sound: 'bump', burst: 0 },
};

/** Turn queued rule events into sound, particles and floating text. */
function drainEvents() {
  const cam = cameraFor(state, anim.displayX, anim.displayY);
  for (const event of state.events.splice(0)) {
    const fx = EVENT_FX[event.type];
    if (!fx) continue;
    if (fx.sound) sound[fx.sound]();
    if (fx.burst) burst(event.x, event.y, fx.color, fx.burst);
    if (event.text) {
      const p = cellToScreen(cam, event.x, event.y);
      anim.floaters.push({
        x: p.x + 29, y: p.y - 4, text: event.text, color: fx.color, life: 1.5,
      });
    }
    if (event.type === 'trap' || event.type === 'caught') anim.shake = 7;
    if (event.type === 'bump') anim.shake = Math.max(anim.shake, 3);
  }
}

function startTween() {
  anim.fromX = anim.displayX;
  anim.fromY = anim.displayY;
  anim.tweenStart = performance.now();
  anim.moving = true;
}

/** One grid step through the rules, with animation and feedback. */
function attemptStep(dir) {
  if (shell.screen !== 'playing' || state.status !== 'playing') return;
  const before = { ...state.player };
  const result = stepPlayer(state, dir);
  drainEvents();
  if (result === 'moved' || result === 'won') {
    startTween();
    sound.step();
  } else if (result === 'portal' || result === 'caught') {
    anim.displayX = state.player.x;
    anim.displayY = state.player.y;
    anim.moving = false;
    burst(before.x, before.y, '#b98cff', 18);
  }
  if (result === 'won') {
    shell.screen = 'won';
    burst(state.exit.x, state.exit.y, '#2fe6a8', 40);
  }
  announce();
}

function newRun(level, difficulty, seed) {
  state = createRun({ level, difficulty, seed });
  shell.level = level;
  shell.difficulty = difficulty;
  shell.seed = seed;
  shell.screen = 'playing';
  anim.displayX = state.player.x;
  anim.displayY = state.player.y;
  anim.moving = false;
  anim.particles = [];
  anim.floaters = [];
  pathQueue = [];
  wardenTimer = 0;
  announce();
}

function handleAction(action) {
  if (action === 'mute') {
    shell.muted = sound.toggleMute();
    return;
  }
  if (shell.screen === 'title') {
    if (action === 'confirm') newRun(shell.level, shell.difficulty, shell.seed);
    return;
  }
  if (shell.screen === 'won') {
    if (action === 'confirm') newRun(state.level + 1, state.difficulty, state.seed);
    if (action === 'restart') newRun(state.level, state.difficulty, state.seed);
    return;
  }
  if (action === 'pause') {
    shell.screen = shell.screen === 'paused' ? 'playing' : 'paused';
    return;
  }
  if (shell.screen !== 'playing') {
    if (action === 'restart') newRun(state.level, state.difficulty, state.seed);
    return;
  }
  if (action === 'flare' && useFlare(state)) drainEvents();
  if (action === 'restart') newRun(state.level, state.difficulty, state.seed);
  if (action === 'new-maze') newRun(state.level, state.difficulty, `${state.seed}+`);
}

function handleButton(id) {
  sound.click();
  if (id.startsWith('difficulty:')) {
    shell.difficulty = id.split(':')[1];
    state = createRun({ level: shell.level, difficulty: shell.difficulty, seed: shell.seed });
    anim.displayX = state.player.x;
    anim.displayY = state.player.y;
  } else if (id.startsWith('level:')) {
    shell.level = Math.min(9, Math.max(1, shell.level + Number(id.split(':')[1])));
    state = createRun({ level: shell.level, difficulty: shell.difficulty, seed: shell.seed });
    anim.displayX = state.player.x;
    anim.displayY = state.player.y;
  } else if (id === 'start') newRun(shell.level, shell.difficulty, shell.seed);
  else if (id === 'daily') newRun(shell.level, shell.difficulty, dailySeed());
  else if (id === 'next') newRun(state.level + 1, state.difficulty, state.seed);
  else if (id === 'replay' || id === 'restart') newRun(state.level, state.difficulty, state.seed);
  else if (id === 'resume') shell.screen = 'playing';
  else if (id === 'pause') handleAction('pause');
  else if (id === 'flare') handleAction('flare');
  else if (['up', 'down', 'left', 'right'].includes(id)) {
    const dir = { up: 'north', down: 'south', left: 'west', right: 'east' }[id];
    pathQueue = [];
    attemptStep(dir);
  }
}

const input = new InputHandler(canvas, {
  onAnyGesture: () => sound.unlock(),
  onDirection: (dir) => {
    pathQueue = [];
    attemptStep(dir);
  },
  onAction: handleAction,
  onSwipe: (dir) => {
    pathQueue = [];
    attemptStep(dir);
  },
  onClick: (x, y) => {
    const btn = shell.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (btn) {
      handleButton(btn.id);
      return;
    }
    if (shell.screen !== 'playing') return;
    if (x < VIEW.x || x > VIEW.x + VIEW.w || y < VIEW.y || y > VIEW.y + VIEW.h) return;
    const cam = cameraFor(state, anim.displayX, anim.displayY);
    const cell = screenToCell(cam, x, y);
    if (cell.x < 0 || cell.y < 0 || cell.x >= state.maze.cols || cell.y >= state.maze.rows) return;
    const path = pathTo(state, cell);
    if (path && path.length) pathQueue = path;
  },
});

function update(dt) {
  anim.now = performance.now();
  // Tween the display position toward the logical cell.
  if (anim.moving) {
    const t = Math.min(1, (anim.now - anim.tweenStart) / anim.tweenMs);
    const ease = 1 - (1 - t) * (1 - t);
    anim.displayX = anim.fromX + (state.player.x - anim.fromX) * ease;
    anim.displayY = anim.fromY + (state.player.y - anim.fromY) * ease;
    if (t >= 1) anim.moving = false;
  } else {
    anim.displayX = state.player.x;
    anim.displayY = state.player.y;
  }
  anim.shake = Math.max(0, anim.shake - dt * 26);
  for (const p of anim.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 190 * dt;
    p.life -= dt * 1.15;
  }
  anim.particles = anim.particles.filter((p) => p.life > 0);
  for (const f of anim.floaters) {
    f.y -= dt * 34;
    f.life -= dt;
  }
  anim.floaters = anim.floaters.filter((f) => f.life > 0);

  if (shell.frozen || shell.screen !== 'playing' || state.status !== 'playing') return;
  state.elapsed += dt;

  // Held keys and click-to-move paths keep stepping as tweens finish.
  if (!anim.moving) {
    if (pathQueue.length) {
      const next = pathQueue[0];
      const dir = directionBetween(state.player, next);
      if (!dir) pathQueue = [];
      else {
        attemptStep(dir);
        pathQueue.shift();
        if (state.player.x !== next.x || state.player.y !== next.y) pathQueue = [];
      }
    } else {
      const held = input.heldDirection();
      if (held) attemptStep(held);
    }
  }

  if (state.warden) {
    wardenTimer += dt;
    if (wardenTimer >= state.cfg.wardenPeriod) {
      wardenTimer = 0;
      const before = { ...state.player };
      stepWarden(state);
      drainEvents();
      if (state.player.x !== before.x || state.player.y !== before.y) {
        anim.displayX = state.player.x;
        anim.displayY = state.player.y;
        anim.moving = false;
        pathQueue = [];
      }
    }
  }

  statusTimer += dt;
  if (statusTimer > 1) {
    statusTimer = 0;
    announce();
  }
}

function draw() {
  ctx.clearRect(0, 0, 1280, 800);
  const bg = ctx.createRadialGradient(430, 400, 80, 430, 400, 900);
  bg.addColorStop(0, '#1d2450');
  bg.addColorStop(1, '#0b0e1d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 800);
  drawHeader(ctx, state, shell);
  drawMazeView(ctx, state, anim);
  shell.buttons = drawSidebar(ctx, state, anim.now);
  if (shell.screen === 'title') shell.buttons = [...drawTitle(ctx, state, shell), ...shell.buttons];
  if (shell.screen === 'won') shell.buttons = [...drawWin(ctx, state), ...shell.buttons];
  if (shell.screen === 'paused') shell.buttons = [...drawPause(ctx), ...shell.buttons];
}

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrame) / 1000);
  lastFrame = nowMs;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
announce();
requestAnimationFrame(frame);
