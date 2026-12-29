import { useEffect, useEffectEvent } from 'react';

type Shortcuts = {
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onRemove: () => void;
  readonly onEscape: () => void;
};

/** The controls that need these keys themselves. */
const TYPING =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, [role="dialog"]';

/** The keys that every editor has. */
export const useShortcuts = ({ onUndo, onRedo, onRemove, onEscape }: Shortcuts): void => {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.target instanceof Element && event.target.closest(TYPING) !== null) {
      return;
    }
    const key = event.key.toLowerCase();
    const command = event.metaKey || event.ctrlKey;
    if (command && (key === 'z' || key === 'y')) {
      event.preventDefault();
      (key === 'y' || event.shiftKey ? onRedo : onUndo)();
    } else if (key === 'delete' || key === 'backspace') {
      onRemove();
    } else if (key === 'escape') {
      onEscape();
    }
  });
  useEffect(() => {
    globalThis.addEventListener('keydown', press);
    return () => {
      globalThis.removeEventListener('keydown', press);
    };
  }, []);
};
