import type { TurnKind } from '@odo/contract';

const WORDS: Readonly<Record<TurnKind, string>> = {
  left: 'Turn left',
  right: 'Turn right',
  roundabout: 'Enter the roundabout',
  sharp_left: 'Turn sharp left',
  sharp_right: 'Turn sharp right',
  slight_left: 'Keep left',
  slight_right: 'Keep right',
  straight: 'Go straight on',
  u_turn: 'Turn around',
};

const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

export const turnText = (kind: TurnKind, exit: number | null): string =>
  exit === null ? WORDS[kind] : `Take the ${ORDINALS[exit] ?? `${exit}th`} exit`;
