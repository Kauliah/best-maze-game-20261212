// input.js — keyboard, mouse and touch, translated into game intents.
// The shell receives: direction presses (with hold-to-repeat), action keys
// (flare/pause/restart/mute/new/start), canvas clicks, and swipes.

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
  ArrowRight: 'east', KeyD: 'east',
};

const KEY_ACTIONS = {
  KeyF: 'flare',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  KeyN: 'new-maze',
  Enter: 'confirm',
  Space: 'confirm',
};

export class InputHandler {
  /**
   * handlers: { onDirection(dir), onAction(action), onClick(x, y),
   *             onSwipe(dir), onAnyGesture() }
   * Coordinates are in the canvas's 1280x800 logical space.
   */
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.held = [];
    this.touchStart = null;
    this.bind();
  }

  logicalPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    const src = event.touches?.[0] ?? event.changedTouches?.[0] ?? event;
    return {
      x: ((src.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((src.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      const dir = KEY_DIRS[event.code];
      if (dir) {
        event.preventDefault();
        this.handlers.onAnyGesture();
        if (!this.held.includes(dir)) this.held.push(dir);
        if (!event.repeat) this.handlers.onDirection(dir);
        return;
      }
      const action = KEY_ACTIONS[event.code];
      if (action && !event.repeat) {
        if (action === 'confirm') event.preventDefault();
        this.handlers.onAnyGesture();
        this.handlers.onAction(action);
      }
    });
    window.addEventListener('keyup', (event) => {
      const dir = KEY_DIRS[event.code];
      if (dir) this.held = this.held.filter((d) => d !== dir);
    });
    window.addEventListener('blur', () => { this.held = []; });

    this.canvas.addEventListener('pointerdown', (event) => {
      this.handlers.onAnyGesture();
      this.touchStart = this.logicalPoint(event);
    });
    this.canvas.addEventListener('pointerup', (event) => {
      const end = this.logicalPoint(event);
      const start = this.touchStart;
      this.touchStart = null;
      if (!start) return;
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      if (Math.hypot(dx, dy) > 42) {
        const dir = Math.abs(dx) > Math.abs(dy)
          ? (dx > 0 ? 'east' : 'west')
          : (dy > 0 ? 'south' : 'north');
        this.handlers.onSwipe(dir);
      } else {
        this.handlers.onClick(end.x, end.y);
      }
    });
  }

  /** Most recently pressed still-held direction, for smooth held movement. */
  heldDirection() {
    return this.held[this.held.length - 1] ?? null;
  }
}
