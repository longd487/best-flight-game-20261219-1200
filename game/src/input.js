// Ridge Runner II — keyboard and mouse input.
// Arrows / WASD fly, Shift and Ctrl work the throttle, SPACE is the
// action key (drop, photo), P pauses, M mutes, R restarts, and holding
// the mouse off-centre steers like a stick.

const KEYMAP = {
  ArrowUp: 'pitchDown', KeyW: 'pitchDown',
  ArrowDown: 'pitchUp', KeyS: 'pitchUp',
  ArrowLeft: 'rollLeft', KeyA: 'rollLeft',
  ArrowRight: 'rollRight', KeyD: 'rollRight',
  ShiftLeft: 'throttleUp', ShiftRight: 'throttleUp',
  ControlLeft: 'throttleDown', ControlRight: 'throttleDown',
  Space: 'action',
  Enter: 'confirm',
  Escape: 'back',
  KeyP: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
  KeyH: 'help',
  KeyB: 'hangar',
  Tab: 'hangar',
};

export function attachInput(canvas) {
  const input = {
    held: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, down: false, seen: false },
  };
  window.addEventListener('keydown', (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (!input.held.has(action)) input.pressed.add(action);
    input.held.add(action);
    // Menu navigation shares the flight keys.
    if (event.code === 'ArrowUp' || event.code === 'KeyW') input.pressed.add('menuUp');
    if (event.code === 'ArrowDown' || event.code === 'KeyS') input.pressed.add('menuDown');
    if (event.code === 'ArrowLeft' || event.code === 'KeyA') input.pressed.add('menuLeft');
    if (event.code === 'ArrowRight' || event.code === 'KeyD') input.pressed.add('menuRight');
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action) input.held.delete(action);
  });
  window.addEventListener('blur', () => input.held.clear());
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    input.mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    input.mouse.seen = true;
  });
  canvas.addEventListener('mousedown', () => {
    input.mouse.down = true;
    input.pressed.add('action');
    input.pressed.add('confirm');
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  return input;
}

export const wasPressed = (input, action) => input.pressed.has(action);
export const clearPressed = (input) => input.pressed.clear();

/**
 * The stick for one simulation step. Flight-sim convention: pulling back
 * (Down / S) climbs. Mouse steering only bites while the button is held,
 * so menus and screenshots never fight the pointer.
 */
export function readStick(input) {
  let pitch = 0;
  let roll = 0;
  if (input.held.has('pitchUp')) pitch += 1;
  if (input.held.has('pitchDown')) pitch -= 1;
  if (input.held.has('rollRight')) roll += 1;
  if (input.held.has('rollLeft')) roll -= 1;
  if (input.mouse.down && input.mouse.seen) {
    const dead = 0.09;
    if (Math.abs(input.mouse.x) > dead) roll += input.mouse.x * 1.25;
    if (Math.abs(input.mouse.y) > dead) pitch += input.mouse.y * 1.15;
  }
  let throttleDelta = 0;
  if (input.held.has('throttleUp')) throttleDelta += 0.85;
  if (input.held.has('throttleDown')) throttleDelta -= 0.85;
  return {
    pitch: Math.max(-1, Math.min(1, pitch)),
    roll: Math.max(-1, Math.min(1, roll)),
    throttleDelta,
    action: input.pressed.has('action'),
  };
}
