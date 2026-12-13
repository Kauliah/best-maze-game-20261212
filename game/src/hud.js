// hud.js — everything around the maze: the header bar, the sidebar with
// objective, clock, move counter, score, keys, flares, compass and the
// filling map, plus the title, pause and level-complete panels. Buttons
// are reported back to the shell as hit boxes; this file only draws.

import { compassTarget, exitDistance, exitUnlocked, formatClock, totalSeconds } from './game-state.js';
import { drawMinimap, minimapCaption } from './minimap.js';
import { PALETTE, SIDEBAR, VIEW, drawKeyIcon, panel } from './renderer.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

export function drawButton(ctx, btn, { active = false, accent = PALETTE.gold } = {}) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 10);
  ctx.fillStyle = active ? accent : 'rgba(38,46,96,0.95)';
  ctx.fill();
  ctx.strokeStyle = active ? '#fff3d6' : 'rgba(255,201,77,0.45)';
  ctx.lineWidth = active ? 2.2 : 1.4;
  ctx.stroke();
  ctx.font = `800 ${btn.fontSize ?? 16}px ${FONT}`;
  ctx.fillStyle = active ? '#33200f' : PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
  ctx.restore();
}

/** Top bar: game name, level/difficulty, and the big run clock. */
export function drawHeader(ctx, state, shell) {
  ctx.save();
  ctx.fillStyle = 'rgba(13,16,38,0.92)';
  ctx.fillRect(0, 0, 1280, 62);
  ctx.fillStyle = 'rgba(255,201,77,0.35)';
  ctx.fillRect(0, 62, 1280, 2);
  drawKeyIcon(ctx, 42, 31, 1.15);
  text(ctx, 'EMBERWICK LABYRINTH', 72, 32, 25, PALETTE.ink, 'left', 900);
  text(ctx, `Level ${state.level} · ${state.difficulty.toUpperCase()} · seed ${state.seed}`,
    640, 32, 16, PALETTE.dim, 'center', 700);
  const clock = formatClock(totalSeconds(state));
  text(ctx, `TIME ${clock}`, 1010, 32, 24, PALETTE.gold, 'center', 900);
  text(ctx, `par ${formatClock(state.parSeconds)}`, 1150, 32, 15, PALETTE.dim, 'center', 700);
  if (shell.muted) text(ctx, 'MUTED (M)', 1246, 32, 12, PALETTE.danger, 'right', 800);
  ctx.restore();
}

function statBox(ctx, x, y, w, label, value, color) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, 62, 10);
  ctx.fillStyle = 'rgba(30,37,82,0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(154,165,214,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
  text(ctx, label, x + w / 2, y + 16, 12, PALETTE.dim, 'center', 800);
  text(ctx, value, x + w / 2, y + 41, 25, color, 'center', 900);
}

/** Compass arrow pointing at the current objective, with step distance. */
function drawCompass(ctx, state, x, y) {
  const target = compassTarget(state);
  const dx = target.x - state.player.x;
  const dy = target.y - state.player.y;
  const angle = Math.atan2(dy, dx);
  const steps = target.kind === 'exit' ? exitDistance(state) : target.steps;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + 24, y + 24, 23, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,37,82,0.95)';
  ctx.fill();
  ctx.strokeStyle = target.kind === 'exit' ? PALETTE.emerald : PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.translate(x + 24, y + 24);
  ctx.rotate(angle);
  ctx.fillStyle = target.kind === 'exit' ? PALETTE.emerald : PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const label = target.kind === 'exit'
    ? (exitUnlocked(state) ? 'Compass → EXIT (open!)' : 'Compass → EXIT (locked)')
    : 'Compass → nearest ember key';
  text(ctx, label, x + 58, y + 15, 15.5, PALETTE.ink, 'left', 800);
  text(ctx, `${steps} steps away · EXIT is ${exitDistance(state)} steps`,
    x + 58, y + 36, 13.5, PALETTE.dim, 'left', 700);
}

/** The whole sidebar. Returns button hit boxes for the shell. */
export function drawSidebar(ctx, state, now) {
  const { x, y, w, h } = SIDEBAR;
  panel(ctx, x, y, w, h);
  const innerX = x + 18;
  const innerW = w - 36;

  const objective = exitUnlocked(state)
    ? 'Objective: reach the glowing EXIT!'
    : `Objective: find ${state.keys.length} ember keys, then EXIT`;
  text(ctx, objective, innerX, y + 26, 16.5, PALETTE.gold, 'left', 900);
  let note = state.message && state.elapsed < state.messageUntil
    ? state.message
    : 'Wrong turns cost score. Spikes cost time.';
  ctx.save();
  ctx.font = `700 13.5px ${FONT}`;
  while (note.length > 4 && ctx.measureText(note).width > innerW) {
    note = `${note.slice(0, -2).trimEnd()}…`;
  }
  ctx.restore();
  text(ctx, note, innerX, y + 50, 13.5, PALETTE.dim, 'left', 700);

  const bw = (innerW - 16) / 3;
  statBox(ctx, innerX, y + 66, bw, 'TIME', formatClock(totalSeconds(state)), PALETTE.gold);
  statBox(ctx, innerX + bw + 8, y + 66, bw, 'MOVES', String(state.moves), PALETTE.ink);
  statBox(ctx, innerX + (bw + 8) * 2, y + 66, bw, 'SCORE', String(state.score), PALETTE.cyan);

  // Keys held, drawn as icons plus a count; flares beside them.
  text(ctx, 'KEYS', innerX, y + 152, 12, PALETTE.dim, 'left', 800);
  for (let i = 0; i < state.keys.length; i++) {
    const held = i < state.keysHeld;
    drawKeyIcon(ctx, innerX + 52 + i * 34, y + 152, 0.95, held ? PALETTE.gold : 'rgba(120,130,180,0.45)');
  }
  text(ctx, `${state.keysHeld}/${state.keys.length}`,
    innerX + 52 + state.keys.length * 34 + 6, y + 152, 19,
    exitUnlocked(state) ? PALETTE.emerald : PALETTE.ink, 'left', 900);
  text(ctx, `FLARES ${state.flares}  (F)`, x + w - 18, y + 152, 16,
    state.flares > 0 ? PALETTE.amber : PALETTE.dim, 'right', 900);

  drawCompass(ctx, state, innerX, y + 172);

  text(ctx, minimapCaption(state), innerX, y + 240, 15.5, PALETTE.ink, 'left', 900);
  drawMinimap(ctx, state, { x: innerX, y: y + 254, w: innerW, h: 216 }, now);

  const legendY = y + 486;
  const legend = [
    ['#ffdf6b', 'you'], ['#ff9a1f', 'key'], [PALETTE.emerald, 'EXIT'],
    [PALETTE.violet, 'portal'], [PALETTE.danger, 'Warden'],
  ];
  let lx = innerX;
  for (const [color, label] of legend) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(lx + 6, legendY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    text(ctx, label, lx + 16, legendY + 1, 13, PALETTE.dim, 'left', 700);
    lx += 16 + ctx.measureText(label).width + 16;
  }

  text(ctx, 'Move WASD / arrows / click a corridor / swipe', innerX, y + 518, 13.5, PALETTE.dim);
  text(ctx, 'F flare · P pause · R restart · M mute · N new maze', innerX, y + 540, 13.5, PALETTE.dim);

  // Touch controls: flare + pause on the left, a D-pad on the right.
  const buttons = [];
  const flareBtn = { id: 'flare', x: innerX, y: y + 566, w: 104, h: 46, label: `FLARE ${state.flares}` };
  const pauseBtn = { id: 'pause', x: innerX, y: y + 622, w: 104, h: 46, label: 'PAUSE' };
  buttons.push(flareBtn, pauseBtn);
  drawButton(ctx, flareBtn, { accent: PALETTE.amber });
  drawButton(ctx, pauseBtn);

  const padX = x + w - 178;
  const padY = y + 556;
  const pad = [
    { id: 'up', label: '▲', x: padX + 52, y: padY },
    { id: 'left', label: '◀', x: padX, y: padY + 52 },
    { id: 'down', label: '▼', x: padX + 52, y: padY + 52 },
    { id: 'right', label: '▶', x: padX + 104, y: padY + 52 },
  ];
  for (const b of pad) {
    const btn = { ...b, w: 48, h: 48, fontSize: 19 };
    buttons.push(btn);
    drawButton(ctx, btn);
  }
  return buttons;
}

/** Title panel over the maze: name, how to play, difficulty, level, start. */
export function drawTitle(ctx, state, shell) {
  ctx.save();
  ctx.fillStyle = 'rgba(7,9,26,0.55)';
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  ctx.restore();
  const px = VIEW.x + 46;
  const py = VIEW.y + 52;
  const pw = 618;
  const ph = 600;
  panel(ctx, px, py, pw, ph, 'rgba(15,19,44,0.96)');
  const cx = px + pw / 2;
  drawKeyIcon(ctx, cx - 168, py + 58, 1.5);
  text(ctx, 'EMBERWICK', cx + 14, py + 44, 46, PALETTE.ink, 'center', 900);
  text(ctx, 'L A B Y R I N T H', cx + 14, py + 86, 30, PALETTE.gold, 'center', 900);
  text(ctx, 'A timed maze of ember keys, spike traps, portals and one Warden.',
    cx, py + 122, 16, PALETTE.dim, 'center', 700);

  const lines = [
    'Explore by lantern light — the MAP fills as you walk.',
    'Collect every ember key to unchain the glowing EXIT gate.',
    'Gems hide in dead ends (+100); an empty dead end costs 25.',
    'Spikes add 5s. Portals fold the maze. The Warden hunts you.',
    'Lantern flares (F) ink a wide area onto your map at once.',
    'Beat par time for three stars. Every run is timed and counted.',
  ];
  lines.forEach((line, i) => text(ctx, line, cx, py + 158 + i * 27, 16.5, PALETTE.ink, 'center', 700));

  const buttons = [];
  text(ctx, 'DIFFICULTY', cx, py + 338, 13, PALETTE.dim, 'center', 800);
  ['easy', 'normal', 'hard'].forEach((name, i) => {
    const btn = {
      id: `difficulty:${name}`, x: cx - 216 + i * 148, y: py + 354, w: 136, h: 46,
      label: name.toUpperCase(),
    };
    buttons.push(btn);
    drawButton(ctx, btn, { active: shell.difficulty === name });
  });

  text(ctx, `LEVEL ${shell.level}`, cx, py + 432, 18, PALETTE.ink, 'center', 900);
  const minus = { id: 'level:-1', x: cx - 130, y: py + 412, w: 44, h: 40, label: '−', fontSize: 22 };
  const plus = { id: 'level:+1', x: cx + 86, y: py + 412, w: 44, h: 40, label: '+', fontSize: 22 };
  buttons.push(minus, plus);
  drawButton(ctx, minus);
  drawButton(ctx, plus);
  text(ctx, 'bigger maze, more keys, faster Warden', cx, py + 470, 13.5, PALETTE.dim, 'center', 700);

  const start = { id: 'start', x: cx - 150, y: py + 492, w: 300, h: 58, label: 'ENTER THE LABYRINTH', fontSize: 19 };
  buttons.push(start);
  drawButton(ctx, start, { active: true, accent: PALETTE.emerald });
  const daily = { id: 'daily', x: cx - 110, y: py + 558, w: 220, h: 36, label: "TODAY'S DAILY MAZE", fontSize: 13.5 };
  buttons.push(daily);
  drawButton(ctx, daily);
  return buttons;
}

function drawStars(ctx, cx, cy, stars) {
  for (let i = 0; i < 3; i++) {
    const sx = cx + (i - 1) * 74;
    ctx.save();
    ctx.translate(sx, cy);
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const r = p % 2 === 0 ? 30 : 13;
      const a = -Math.PI / 2 + (p * Math.PI) / 5;
      const vx = Math.cos(a) * r;
      const vy = Math.sin(a) * r;
      if (p === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fillStyle = i < stars ? PALETTE.gold : 'rgba(120,130,180,0.35)';
    ctx.fill();
    ctx.strokeStyle = i < stars ? '#fff3d6' : 'rgba(154,165,214,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

/** Level-complete panel: stars, time vs par, moves, score breakdown. */
export function drawWin(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(7,9,26,0.45)';
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  ctx.restore();
  const pw = 560;
  const ph = 520;
  const px = VIEW.x + (VIEW.w - pw) / 2;
  const py = VIEW.y + 84;
  panel(ctx, px, py, pw, ph, 'rgba(13,34,30,0.97)');
  const cx = px + pw / 2;
  text(ctx, 'YOU ESCAPED!', cx, py + 52, 42, PALETTE.emerald, 'center', 900);
  text(ctx, `Level ${state.level} · ${state.difficulty.toUpperCase()} · seed ${state.seed}`,
    cx, py + 90, 15, PALETTE.dim, 'center', 700);
  drawStars(ctx, cx, py + 142, state.stars);

  const rows = [
    ['Time', `${formatClock(state.finishedAt)}  (par ${formatClock(state.parSeconds)})`],
    ['Moves', String(state.moves)],
    ['Keys', `${state.keysHeld}/${state.keys.length}`],
    ['Gems found', `${state.gemsFound}/${state.gems.length}`],
    ['Map explored', `${Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100)}%`],
    ['Time bonus', `+${state.timeBonus}`],
    ['Map bonus', `+${state.mapBonus}`],
  ];
  rows.forEach(([label, value], i) => {
    const ry = py + 196 + i * 31;
    text(ctx, label, px + 92, ry, 17, PALETTE.dim, 'left', 700);
    text(ctx, value, px + pw - 92, ry, 17, PALETTE.ink, 'right', 900);
  });
  text(ctx, `FINAL SCORE  ${state.finalScore}`, cx, py + 196 + rows.length * 31 + 8,
    26, PALETTE.gold, 'center', 900);

  const buttons = [];
  const next = { id: 'next', x: cx - 252, y: py + ph - 76, w: 240, h: 54, label: `NEXT LEVEL ${state.level + 1} →`, fontSize: 18 };
  const replay = { id: 'replay', x: cx + 12, y: py + ph - 76, w: 240, h: 54, label: 'REPLAY LEVEL', fontSize: 18 };
  buttons.push(next, replay);
  drawButton(ctx, next, { active: true, accent: PALETTE.emerald });
  drawButton(ctx, replay);
  return buttons;
}

export function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(7,9,26,0.62)';
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  ctx.restore();
  const pw = 420;
  const ph = 250;
  const px = VIEW.x + (VIEW.w - pw) / 2;
  const py = VIEW.y + (VIEW.h - ph) / 2;
  panel(ctx, px, py, pw, ph);
  const cx = px + pw / 2;
  text(ctx, 'PAUSED', cx, py + 58, 38, PALETTE.ink, 'center', 900);
  text(ctx, 'The clock is stopped. The Warden waits.', cx, py + 98, 15, PALETTE.dim, 'center', 700);
  const buttons = [];
  const resume = { id: 'resume', x: cx - 110, y: py + 128, w: 220, h: 50, label: 'RESUME (P)', fontSize: 17 };
  const restart = { id: 'restart', x: cx - 110, y: py + 188, w: 220, h: 42, label: 'RESTART LEVEL (R)', fontSize: 14 };
  buttons.push(resume, restart);
  drawButton(ctx, resume, { active: true });
  drawButton(ctx, restart);
  return buttons;
}
