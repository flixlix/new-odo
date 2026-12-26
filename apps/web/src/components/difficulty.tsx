import type { Difficulty } from '@odo/contract';
import type { JSX } from 'react';

import { DIFFICULTIES, DIFFICULTY_LABEL } from '#web/lib/format.ts';

/** One to five dots, and the word next to them. */
export const DifficultyDots = ({
  difficulty,
  labelFirst = false,
}: {
  readonly difficulty: Difficulty;
  readonly labelFirst?: boolean;
}): JSX.Element => {
  const level = DIFFICULTIES.indexOf(difficulty);
  return (
    <span className={`flex items-center gap-2 ${labelFirst ? 'flex-row-reverse' : ''}`}>
      <span className="flex gap-1" aria-hidden>
        {DIFFICULTIES.map((step, index) => (
          <span key={step} className={`size-2 rounded-full ${index <= level ? 'bg-ink' : 'bg-[#d4dad7]'}`} />
        ))}
      </span>
      <span className="numbers text-[13px]">{DIFFICULTY_LABEL[difficulty]}</span>
    </span>
  );
};
