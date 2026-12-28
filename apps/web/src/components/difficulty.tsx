import type { Difficulty } from '@odo/contract';
import type { JSX } from 'react';

import { DIFFICULTIES, DIFFICULTY_LABEL } from '#web/lib/format.ts';

/** One to five dots. They need a word next to them, or a hidden one. */
export const Dots = ({ difficulty }: { readonly difficulty: Difficulty }): JSX.Element => {
  const level = DIFFICULTIES.indexOf(difficulty);
  return (
    <span className="flex gap-1" aria-hidden>
      {DIFFICULTIES.map((step, index) => (
        <span key={step} className={`size-2 rounded-full ${index <= level ? 'bg-ink' : 'bg-ink/18'}`} />
      ))}
    </span>
  );
};

export const DifficultyDots = ({
  difficulty,
  labelFirst = false,
}: {
  readonly difficulty: Difficulty;
  readonly labelFirst?: boolean;
}): JSX.Element => (
  <span className={`flex items-center gap-2 ${labelFirst ? 'flex-row-reverse' : ''}`}>
    <Dots difficulty={difficulty} />
    <span className="text-[0.875rem]">{DIFFICULTY_LABEL[difficulty]}</span>
  </span>
);
