// Keyboard and mouse. Held movement keys are polled each frame; one-shot actions (start,
// pause, restart, mute) and canvas clicks are delivered to callbacks the boot code registers.

const MOVE_KEYS = {
  ArrowLeft: { x: -1, y: 0 },
  KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  KeyS: { x: 0, y: 1 },
};

const ACTION_KEYS = {
  Enter: 'confirm',
  Space: 'confirm',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

export function createInput(canvas, viewWidth, viewHeight) {
  const held = new Set();
  const handlers = { action: () => {}, click: () => {}, anyKey: () => {} };

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    handlers.anyKey();
    if (MOVE_KEYS[event.code]) held.add(event.code);
    const action = ACTION_KEYS[event.code];
    if (action && !event.repeat) handlers.action(action);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    handlers.anyKey();
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * viewWidth;
    const y = ((event.clientY - rect.top) / rect.height) * viewHeight;
    handlers.click(x, y);
  });

  return {
    onAction(handler) {
      handlers.action = handler;
    },
    onClick(handler) {
      handlers.click = handler;
    },
    onAnyKey(handler) {
      handlers.anyKey = handler;
    },
    /** Current movement direction from held keys, each axis -1, 0 or 1. */
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        x += MOVE_KEYS[code].x;
        y += MOVE_KEYS[code].y;
      }
      return { x: Math.sign(x), y: Math.sign(y) };
    },
  };
}
