// Keyboard + mouse input. Held keys steer the controlled player; one-shot presses (pass,
// pause, confirm) are queued as flags and taken once by the loop. The mouse aims: its pitch
// position steers passes and shots, and holding the button charges a shot.

export const ACTION_PASS = 1;
export const ACTION_CONFIRM = 2;
export const ACTION_PAUSE = 4;
export const ACTION_SHOOT_PRESS = 8;

const UP = new Set(['KeyW', 'ArrowUp']);
const DOWN = new Set(['KeyS', 'ArrowDown']);
const LEFT = new Set(['KeyA', 'ArrowLeft']);
const RIGHT = new Set(['KeyD', 'ArrowRight']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const PASS = new Set(['KeyX', 'KeyJ']);
const SHOOT_KEY = new Set(['KeyK', 'Space']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = 640;
  let mouseY = 360;
  let mouseDown = false;
  let mouseDownAt = 0;
  let shotCharging = false;
  let shotCharge = 0;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)
      || SPRINT.has(event.code) || PASS.has(event.code) || SHOOT_KEY.has(event.code)
      || CONFIRM.has(event.code) || PAUSE.has(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    if (PASS.has(event.code)) actions |= ACTION_PASS;
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    if (SHOOT_KEY.has(event.code)) {
      actions |= ACTION_SHOOT_PRESS;
      shotCharging = true;
      shotCharge = 0;
    }
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (SHOOT_KEY.has(event.code)) {
      shotCharging = false;
      actions |= ACTION_SHOOT_PRESS;
    }
  });
  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
    shotCharging = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    mouseX = p.x;
    mouseY = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event);
    mouseX = p.x;
    mouseY = p.y;
    mouseDown = true;
    mouseDownAt = performance.now();
    if (event.button === 0) {
      shotCharging = true;
      shotCharge = 0;
    } else if (event.button === 2) {
      actions |= ACTION_PASS;
    }
    event.preventDefault();
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button !== 0) return;
    mouseDown = false;
    if (shotCharging) {
      shotCharging = false;
      actions |= ACTION_SHOOT_PRESS;
    }
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Normalised steering direction from held keys (-1..1 each axis). */
    move() {
      const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, active: x !== 0 || y !== 0 };
    },
    sprinting() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown };
    },
    /** 0..1 charge while the shot button is held; grows with hold time. */
    charge(dt) {
      if (shotCharging) shotCharge = Math.min(1, shotCharge + dt / 0.85);
      return shotCharge;
    },
    isCharging() {
      return shotCharging;
    },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Test hook: pretend a key is held. */
    testHold(code, on) {
      if (on) keys.add(code);
      else keys.delete(code);
    },
    testMouse(x, y) {
      mouseX = x;
      mouseY = y;
    },
  };
}
