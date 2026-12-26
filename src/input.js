// The keyboard as the simulation's input. Keys are physical positions (event.code), so WASD works
// on every keyboard layout.

const KEY_ACTIONS = {
  KeyW: 'push',
  KeyS: 'brake',
  KeyA: 'left',
  KeyD: 'right',
  Space: 'crouch',
  ArrowLeft: 'flipLeft',
  ArrowRight: 'flipRight',
  ArrowUp: 'flipUp',
  ArrowDown: 'flipDown',
  ShiftLeft: 'grab',
  ShiftRight: 'grab',
};

export const isTyping = (event) =>
  event.target instanceof HTMLInputElement && event.target.type !== 'range';

export class SkateInput {
  constructor() {
    this.release();
    window.addEventListener('keydown', (event) => this.change(event, true));
    window.addEventListener('keyup', (event) => this.change(event, false));
    // A key released in another window never tells us about it.
    window.addEventListener('blur', () => this.release());
  }

  release() {
    this.held = Object.fromEntries(Object.values(KEY_ACTIONS).map((action) => [action, false]));
    this.pressed = new Set();
  }

  /**
   * The keys for the next drawn frame. A key that was both pressed and released since the last
   * one still counts once, so that a quick tap is not lost when drawing is slow.
   */
  read() {
    const state = { ...this.held };
    for (const action of this.pressed) state[action] = true;
    this.pressed.clear();
    return state;
  }

  change(event, isDown) {
    const action = KEY_ACTIONS[event.code];
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (!action || isTyping(event) || (isDown && isShortcut)) return;
    this.held[action] = isDown;
    if (isDown) this.pressed.add(action);
  }
}
