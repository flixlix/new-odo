import type { JSX } from 'react';

/** A number that stands out from its units: large digits, small letters. */
export const Amount = ({ children }: { readonly children: string }): JSX.Element => (
  <span className="numbers font-bold tracking-[-0.01em] whitespace-nowrap">
    {children.split(/(?<unit>[a-z][a-z/]*)/iu).map((part, index) =>
      index % 2 === 0 ? (
        part
      ) : (
        // The parts of one text never change places.
        // oxlint-disable-next-line react/no-array-index-key
        <span key={index} className="text-[0.78em] font-medium tracking-normal text-muted">
          {part}
        </span>
      ),
    )}
  </span>
);
