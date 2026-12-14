import type { InputState, MenuInputEvent } from '../types';

const directions = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
};

const gameplay = {
  ...directions,
  light: ['KeyJ', 'KeyZ'],
  heavy: ['KeyK', 'KeyX'],
  jump: ['Space', 'KeyI'],
  block: ['KeyL'],
  dodge: ['ShiftLeft', 'ShiftRight', 'KeyC'],
  explosion: ['KeyE', 'KeyQ', 'KeyU', 'Enter'],
  pause: ['Escape', 'KeyP'],
};

export const gameplayKeys: readonly string[] = Object.values(gameplay).flat();

type MenuAction = MenuInputEvent['type'];
export const menuKeys: Record<MenuAction, readonly string[]> = {
  ...directions,
  confirm: ['Enter', 'Space', 'KeyJ'],
  back: ['Escape', 'Backspace', 'KeyK'],
  prevTab: ['PageUp'], nextTab: ['PageDown'],
};

const menuActions = Object.keys(menuKeys) as MenuAction[];
export function keyboardMenuAction(code: string): MenuAction | undefined {
  return menuActions.find(action => menuKeys[action].includes(code));
}

export function hasAnyKey(keys: ReadonlySet<string>, aliases: readonly string[]): boolean {
  return aliases.some(code => keys.has(code));
}

/** Raw axes are normalized by the caller after merging other input devices. */
export function readKeyboard(held: ReadonlySet<string>, pressed: ReadonlySet<string>): InputState {
  // Set iteration is press order: rolling from D to A turns left immediately.
  let moveX = 0;
  for (const code of held) {
    if (directions.left.includes(code)) moveX = -1;
    else if (directions.right.includes(code)) moveX = 1;
  }
  return {
    moveX,
    moveZ: Number(hasAnyKey(held, directions.down)) - Number(hasAnyKey(held, directions.up)),
    lightAttackPressed: hasAnyKey(pressed, gameplay.light),
    heavyAttackPressed: hasAnyKey(pressed, gameplay.heavy),
    jumpPressed: hasAnyKey(pressed, gameplay.jump),
    blockHeld: hasAnyKey(held, gameplay.block),
    dodgePressed: hasAnyKey(pressed, gameplay.dodge),
    explosionPressed: hasAnyKey(pressed, gameplay.explosion),
    pausePressed: hasAnyKey(pressed, gameplay.pause),
  };
}
