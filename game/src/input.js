// Keyboard and pointer input. Held keys give a thrust vector; one-shot
// presses (start, pause, scan, survey, mute) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice. A mouse click sets a course the ship flies itself.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_SURVEY = 8;
export const ACTION_MUTE = 16;

const THRUST_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SCAN = new Set(['KeyQ']);
const SURVEY = new Set(['KeyE']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  /** Latest click, in canvas pixels, taken once by the loop. */
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (event.code in THRUST_KEYS) held.add(event.code);
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (SCAN.has(event.code)) { if (!event.repeat) actions |= ACTION_SCAN; }
    else if (SURVEY.has(event.code)) { if (!event.repeat) actions |= ACTION_SURVEY; }
    else if (MUTE.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Thrust vector from the held keys, each component -1, 0 or 1. */
    thrust() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const [dx, dy] = THRUST_KEYS[code];
        x += dx;
        y += dy;
      }
      return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The latest click in canvas pixels, or null; consumed on read. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
