import type { Climb, Conditions, Photo, Route, Section } from '@odo/contract';
import { ascentAndDescent, sampleElevation, sharesOf, sliceTrack, timeAt } from '@odo/engine';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';

import { Sheet } from '#web/components/sheet.tsx';
import { KIND_LABEL } from '#web/details/look.ts';
import type { Focus } from '#web/details/use-focus.ts';
import { clip } from '#web/lib/along.ts';
import { formatClock, formatDistance, formatMark, formatMetres, formatPercent } from '#web/lib/format.ts';
import { scrolling } from '#web/lib/motion.ts';
import { STOP_NAME } from '#web/lib/options.ts';
import { photosQuery } from '#web/lib/queries.ts';
import type { RouteSource } from '#web/lib/queries.ts';

/** Metres that a climb has to share with a section to count as part of it. */
const OVERLAP = 100;

type Words = readonly [string, string];

const hardestIn = (route: Route, { from, to }: Section): Climb | undefined =>
  route.climbs
    .filter((climb) => Math.min(climb.to, to) - Math.max(climb.from, from) > OVERLAP)
    .toSorted((a, b) => b.maxGrade - a.maxGrade)[0];

const climbing = (route: Route, section: Section): Words => {
  const { ascent } = ascentAndDescent(sampleElevation(sliceTrack(route.track, section.from, section.to)));
  const climb = hardestIn(route, section);
  return [
    ascent < 5 ? 'Flat' : `+${formatMetres(ascent)}`,
    climb === undefined
      ? 'No climbs'
      : `Up to ${Math.round(climb.maxGrade)}%, climb ${route.climbs.indexOf(climb) + 1}`,
  ];
};

/** Less than this share of a section is over before a rider has thought about it. */
const WORTH_NAMING = 0.05;

/** What is under the tyres, if it is anything but asphalt. */
const ground = (route: Route, section: Section): string => {
  const rough = sharesOf(clip(route.terrain, section)).find(({ kind }) => kind !== 'asphalt');
  if (rough === undefined) {
    return 'All asphalt';
  }
  return rough.share < WORTH_NAMING
    ? 'Mostly asphalt'
    : `${formatPercent(rough.share)} ${KIND_LABEL[rough.kind].toLowerCase()}`;
};

const Fact = ({ words: [title, text] }: { readonly words: Words }): JSX.Element => (
  <li className="min-w-0">
    <span className="block truncate text-[0.9375rem] font-bold">{title}</span>
    <span className="block truncate text-[0.8125rem] text-muted">{text}</span>
  </li>
);

const PhotoButton = ({ photo }: { readonly photo: Photo }): JSX.Element => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Show the photo of this section"
        className="press relative z-10 animate-in duration-200 fade-in size-11 shrink-0 overflow-hidden rounded-xl bg-recess"
        onClick={() => {
          setOpen(true);
        }}
      >
        <img src={photo.url} alt="" loading="lazy" className="size-full object-cover" />
      </button>
      <Sheet
        title="Along this section"
        open={open}
        onClose={() => {
          setOpen(false);
        }}
      >
        <figure>
          <img
            src={photo.url}
            alt="Taken along this section"
            className="max-h-[70dvh] w-full rounded-2xl bg-recess object-contain"
          />
          <figcaption className="pt-3 text-[0.8125rem] text-muted">
            {photo.creditUrl === null ? (
              photo.credit
            ) : (
              <a href={photo.creditUrl} target="_blank" rel="noreferrer" className="underline">
                {photo.credit}
              </a>
            )}
          </figcaption>
        </figure>
      </Sheet>
    </>
  );
};

type PreviewProps = {
  readonly route: Route;
  readonly source: RouteSource;
  readonly conditions: Conditions | undefined;
  readonly startTime: string;
  readonly focus: Focus;
  readonly onStop: () => void;
};

/** Four answers about a part of the way: how hard, on what, in which weather, and whether there is a break. */
const SectionCard = ({
  route,
  section,
  index,
  conditions,
  startTime,
  photo,
  onShow,
}: {
  readonly route: Route;
  readonly section: Section;
  readonly index: number;
  readonly conditions: Conditions | undefined;
  readonly startTime: string;
  readonly photo: Photo | undefined;
  readonly onShow: () => void;
}): JSX.Element => {
  const { from, to } = section;
  const { distance, duration } = route;
  const clock = (at: number): string =>
    formatClock(new Date(timeAt({ distance, duration, start: Date.parse(startTime) }, at)).toISOString());
  const here = conditions?.sections[index];
  const weather = here?.weather ?? null;
  const stop = route.stops.find(({ at }) => at >= from && at <= to);
  return (
    <>
      {/* As tall as a photo, which goes to the end, so that nothing moves when the photos arrive. */}
      <div className="flex min-h-11 items-center gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[1.0625rem] leading-tight font-bold">
            <button type="button" className="outline-none after:absolute after:inset-0" onClick={onShow}>
              {section.name}
            </button>
          </h3>
          <p className="numbers mt-0.5 text-[0.8125rem] text-muted">
            {clock(from)} · {formatDistance(to - from)}
          </p>
        </div>
        {photo === undefined ? null : <PhotoButton photo={photo} />}
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2">
        <Fact words={climbing(route, section)} />
        <Fact words={[ground(route, section), here?.trafficTitle ?? '']} />
        {/* The number already says how warm it is, so only the sky needs words. */}
        <Fact
          words={[
            weather === null
              ? 'No forecast yet'
              : `${Math.round(weather.temperature)}° ${weather.title.toLowerCase().split(' & ')[0] ?? ''}`,
            `Around ${clock((from + to) / 2)}`,
          ]}
        />
        <Fact
          words={
            stop === undefined
              ? ['No planned stop', 'Ride straight through']
              : [`${STOP_NAME[stop.kind]}, ${formatMark(stop.at)}`, stop.label]
          }
        />
      </ul>
    </>
  );
};

const SectionCards = ({
  route,
  source,
  conditions,
  startTime,
  focus,
  onShow,
  cardClass,
}: Omit<PreviewProps, 'onStop'> & {
  readonly onShow: (index: number) => void;
  readonly cardClass: string;
}): ReactNode => {
  const { data: photos = [] } = useQuery(photosQuery(source));
  return route.sections.map((section, index) => (
    <li
      key={section.from}
      aria-current={index === focus.section ? 'step' : undefined}
      className={`relative card p-4 pt-2 transition-shadow duration-200 has-focus-visible:outline-2 has-focus-visible:outline-primary aria-[current=step]:shadow-chosen ${cardClass}`}
    >
      <SectionCard
        route={route}
        section={section}
        index={index}
        conditions={conditions}
        startTime={startTime}
        photo={photos.find(({ at }) => at >= section.from && at < section.to)}
        onShow={() => {
          onShow(index);
        }}
      />
    </li>
  ));
};

/** On a phone: one card at a time, which turn with the ride. A finger on them takes over. */
export const PreviewCards = (props: PreviewProps): JSX.Element => {
  const { focus, onStop } = props;
  const { section, showSection } = focus;
  const cards = useRef<HTMLOListElement>(null);
  /** Whether a finger moved the cards. Otherwise they follow the ride, and must not lead. */
  const swiped = useRef(false);
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const list = cards.current;
    const card = list?.children.item(section);
    if (list !== null && card instanceof HTMLElement && !swiped.current) {
      list.scrollTo({ behavior: scrolling(), left: card.offsetLeft - 20 });
    }
    swiped.current = false;
  }, [section]);
  const settle = (): void => {
    const list = cards.current;
    if (list === null || !swiped.current) {
      return;
    }
    const middle = list.scrollLeft + list.clientWidth / 2;
    const index = [...list.children].findIndex(
      (card) => card instanceof HTMLElement && card.offsetLeft + card.offsetWidth > middle,
    );
    if (index !== -1 && index !== section) {
      showSection(index);
    }
  };
  const lead = (): void => {
    swiped.current = true;
    onStop();
  };
  return (
    <section aria-label="Preview" className="shrink-0 pt-3 pb-28">
      <h2 className="sr-only">Preview</h2>
      <ol
        ref={cards}
        className="no-scrollbar relative flex snap-x snap-mandatory scroll-px-5 items-stretch gap-3 overflow-x-auto overscroll-x-contain px-5"
        onPointerDown={onStop}
        onTouchMove={lead}
        onWheel={lead}
        onScroll={() => {
          clearTimeout(settling.current);
          settling.current = setTimeout(settle, 90);
        }}
      >
        <SectionCards
          {...props}
          cardClass="w-[min(20.125rem,calc(100%-1.5rem))] shrink-0 snap-start"
          onShow={(index) => {
            swiped.current = false;
            showSection(index);
          }}
        />
      </ol>
    </section>
  );
};

/** On a desk there is room for all sections. The green one is the one that is green on the map. */
export const PreviewList = ({
  className,
  ...props
}: PreviewProps & { readonly className: string }): JSX.Element => {
  const { focus, onStop } = props;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.children.item(focus.section)?.scrollIntoView({ behavior: scrolling(), block: 'nearest' });
  }, [focus.section]);
  return (
    <section aria-label="Preview" className={`relative overflow-y-auto overscroll-contain px-5 ${className}`}>
      <h2 className="sr-only">Preview</h2>
      <ol ref={list} className="space-y-3 pt-3 pb-6">
        <SectionCards
          {...props}
          cardClass="scroll-my-3"
          onShow={(index) => {
            onStop();
            focus.showSection(index);
          }}
        />
      </ol>
    </section>
  );
};
