// Keyboard and mouse input, read once per frame. Arrows or WASD steer the ship, Space or
// the mouse button fires a bomb, P pauses, Enter/Space starts and restarts. The ship also
// follows the mouse while it is held down, so the game plays with either hand alone.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_BOMB = 4;

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'confirm', Enter: 'confirm',
  KeyP: 'pause', Escape: 'pause',
  KeyB: 'bomb', ShiftLeft: 'bomb', ShiftRight: 'bomb',
};

export function createInput(canvas) {
  const held = { left: false, right: false, up: false, down: false };
  const mouse = { x: 0, y: 0, active: false, down: false };
  let queued = 0;

  function onKey(event, down) {
    const action = KEYMAP[event.code];
    if (action === undefined) return;
    if (action === 'confirm' && down) queued |= ACTION_CONFIRM;
    else if (action === 'pause' && down) queued |= ACTION_PAUSE;
    else if (action === 'bomb' && down) queued |= ACTION_BOMB;
    else if (held[action] !== undefined) held[action] = down;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
  }

  function onMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    mouse.active = true;
  }

  window.addEventListener('keydown', (event) => onKey(event, true));
  window.addEventListener('keyup', (event) => onKey(event, false));
  canvas.addEventListener('pointermove', onMouse);
  canvas.addEventListener('pointerdown', (event) => { onMouse(event); mouse.down = true; queued |= ACTION_CONFIRM; });
  canvas.addEventListener('pointerup', () => { mouse.down = false; });

  return {
    /** -1, 0 or 1 on each axis, from the keys held down this frame. */
    direction() {
      return {
        x: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        y: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    /** The mouse position in logical pixels, when the pointer has moved over the game. */
    mouse() {
      return mouse;
    },
    /** Actions queued since the last read; reading clears them. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
  };
}
