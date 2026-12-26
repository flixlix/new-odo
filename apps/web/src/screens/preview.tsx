import type { Conditions, Photo, Route, Section, SectionConditions, Traffic } from '@odo/contract';
import { pointAt, sampleElevation, sharesOf, timeAt, toLatLon } from '@odo/engine';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { JSX } from 'react';

import { Problem, Spinner } from '#web/components/controls.tsx';
import { KIND_LABEL, lookOf } from '#web/details/look.ts';
import { ProfileChart } from '#web/details/profile-chart.tsx';
import { Scrubber } from '#web/details/scrubber.tsx';
import { SkyIcon } from '#web/details/sky-icon.tsx';
import { clip } from '#web/lib/along.ts';
import type { Stretch } from '#web/lib/along.ts';
import { formatClock, formatPercent, formatRange } from '#web/lib/format.ts';
import { sharePhoto } from '#web/lib/photo.ts';
import { photosQuery } from '#web/lib/queries.ts';
import type { RouteSource } from '#web/lib/queries.ts';
import { useRideThrough } from '#web/lib/use-ride-through.ts';

const TRAFFIC_COLOR: Readonly<Record<Traffic, string>> = {
  high: '#d64545',
  low: '#34a853',
  medium: '#e6a23e',
};

const TRAFFIC_LEVEL: Readonly<Record<Traffic, number>> = { high: 3, low: 1, medium: 2 };

const SectionWeather = ({ conditions }: { readonly conditions: SectionConditions }): JSX.Element => (
  <div className="grid grid-cols-2 divide-x divide-line rounded-2xl border border-line bg-white py-4">
    <div className="flex items-center gap-3 px-4">
      {conditions.weather === null ? (
        <span className="text-[15px] text-muted">No forecast yet</span>
      ) : (
        <>
          <SkyIcon sky={conditions.weather.sky} night={conditions.weather.night} />
          <span className="min-w-0">
            <span className="block text-[15px] leading-tight font-bold">{conditions.weather.title}</span>
            <span className="numbers block text-[14px] text-muted">{conditions.weather.temperature}°C</span>
          </span>
        </>
      )}
    </div>
    <div className="flex items-center gap-3 px-4">
      <span className="flex h-6 items-end gap-1" aria-hidden>
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            className="w-1.5 rounded-full"
            style={{
              background:
                bar <= TRAFFIC_LEVEL[conditions.traffic] ? TRAFFIC_COLOR[conditions.traffic] : '#dfe4e2',
              height: `${bar * 33}%`,
            }}
          />
        ))}
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] leading-tight font-bold">{conditions.trafficTitle}</span>
        <span className="block text-[14px] font-normal text-muted">{conditions.trafficText}</span>
      </span>
    </div>
  </div>
);

/** What to expect underneath the tyres, and how much it climbs. */
const SectionGround = ({
  route,
  section,
}: {
  readonly route: Route;
  readonly section: Section;
}): JSX.Element => {
  const shares = sharesOf(clip(route.terrain, section));
  return (
    <div className="mt-3">
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {shares.map(({ kind, share }) => (
          <span key={kind} className="h-full" style={{ ...lookOf(kind), width: `${share * 100}%` }} />
        ))}
      </div>
      <p className="mt-2 text-[15px]">
        {shares
          .slice(0, 2)
          .map(({ kind, share }) => `${KIND_LABEL[kind]} ${formatPercent(share)}`)
          .join(', ')}
      </p>
      <p className="text-[15px] text-muted">{section.elevationSummary}</p>
    </div>
  );
};

const Picture = ({ photo }: { readonly photo: Photo }): JSX.Element => (
  <figure className="mt-3 overflow-hidden rounded-2xl bg-[#e9efec]">
    <img
      src={photo.url}
      alt="Taken along this section"
      loading="lazy"
      className="aspect-[4/3] w-full object-cover"
    />
    <figcaption className="truncate bg-white px-3 py-2 text-[12px] font-normal text-muted">
      {photo.creditUrl === null ? (
        photo.credit
      ) : (
        <a href={photo.creditUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          {photo.credit}
        </a>
      )}
    </figcaption>
  </figure>
);

const AddPhoto = ({ route, section }: { readonly route: Route; readonly section: Section }): JSX.Element => {
  const client = useQueryClient();
  const [state, setState] = useState<'busy' | 'failed' | 'idle'>('idle');
  const share = async (file: File): Promise<void> => {
    setState('busy');
    try {
      await sharePhoto(file, toLatLon(pointAt(route.track, (section.from + section.to) / 2)));
      await client.invalidateQueries({ queryKey: ['photos'] });
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  return (
    <>
      <label className="press mt-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-tint px-4 text-[15px] font-bold text-primary has-focus-visible:outline-2 has-focus-visible:outline-primary">
        {state === 'busy' ? <Spinner /> : <Camera className="size-5" aria-hidden />}
        Add a photo
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={state === 'busy'}
          onChange={(event) => {
            const file = event.currentTarget.files?.item(0) ?? null;
            if (file !== null) {
              void share(file);
            }
          }}
        />
      </label>
      {state === 'failed' ? (
        <div className="mt-3">
          <Problem>This photo could not be shared. Try another one.</Problem>
        </div>
      ) : null}
    </>
  );
};

type SectionCardProps = {
  readonly route: Route;
  readonly source: RouteSource;
  readonly section: Section;
  readonly startTime: string;
  readonly conditions: SectionConditions | undefined;
  readonly photo: Photo | undefined;
};

const SectionCard = ({
  route,
  source,
  section,
  startTime,
  conditions,
  photo,
}: SectionCardProps): JSX.Element => {
  const { distance, duration } = route;
  const arrival = timeAt({ distance, duration, start: Date.parse(startTime) }, section.from);
  return (
    <>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="truncate text-lg leading-tight font-bold">{section.name}</h3>
        <span className="numbers shrink-0 text-[13px] text-muted">
          {formatClock(new Date(arrival).toISOString())} · {formatRange(section.from, section.to)}
        </span>
      </div>
      {conditions === undefined ? null : <SectionWeather conditions={conditions} />}
      <SectionGround route={route} section={section} />
      {photo === undefined ? null : <Picture photo={photo} />}
      {photo === undefined && source.kind === 'own' ? <AddPhoto route={route} section={section} /> : null}
    </>
  );
};

type PreviewProps = {
  readonly route: Route;
  readonly source: RouteSource;
  readonly conditions: Conditions | undefined;
  readonly startTime: string;
  readonly cursor: number | null;
  readonly onCursor: (at: number | null) => void;
  readonly onStretch: (stretch: Stretch | null) => void;
};

const sectionAt = (route: Route, at: number): number => {
  const index = route.sections.findIndex(({ to }) => at < to);
  return index === -1 ? route.sections.length - 1 : index;
};

export const PlayButton = ({
  playing,
  onToggle,
}: {
  readonly playing: boolean;
  readonly onToggle: () => void;
}): JSX.Element => (
  <button
    type="button"
    aria-label={playing ? 'Pause' : 'Ride through'}
    className="press grid size-12 shrink-0 place-items-center rounded-full bg-primary text-white"
    onClick={onToggle}
  >
    {playing ? (
      <Pause className="size-5.5 fill-current" aria-hidden />
    ) : (
      <Play className="size-5.5 translate-x-px fill-current" aria-hidden />
    )}
  </button>
);

/** The whole ride in one strip, with the section at hand lit up. */
const Strip = ({
  route,
  lit,
  cursor,
  onCursor,
}: {
  readonly route: Route;
  readonly lit: Stretch | null;
  readonly cursor: number;
  readonly onCursor: (at: number) => void;
}): JSX.Element => {
  const { distance, track } = route;
  const samples = useMemo(() => sampleElevation(track, Math.max(50, distance / 200)), [track, distance]);
  const shown = useMemo(() => ({ from: 0, to: distance }), [distance]);
  return (
    <Scrubber shown={shown} cursor={cursor} onCursor={onCursor} className="h-16 min-w-0 flex-1">
      <ProfileChart samples={samples} climbs={route.climbs} shown={shown} lit={lit} />
    </Scrubber>
  );
};

/** On a phone: ride through on the map, with one card for the section you are in. */
export const Preview = ({
  route,
  source,
  conditions,
  startTime,
  cursor,
  onCursor,
  onStretch,
}: PreviewProps): JSX.Element => {
  const { data: photos = [] } = useQuery(photosQuery(source));
  const cards = useRef<HTMLOListElement>(null);
  /** Whether a finger moved the cards. Otherwise they follow the rider, and must not lead. */
  const swiped = useRef(false);
  const at = cursor ?? 0;
  const { playing, toggle, stop } = useRideThrough(route.distance, cursor, onCursor);
  const current = sectionAt(route, at);
  const section = route.sections[current];
  useEffect(() => {
    onStretch(section === undefined ? null : { from: section.from, to: section.to });
  }, [section, onStretch]);
  useEffect(() => {
    const list = cards.current;
    const card = list?.children.item(current);
    if (list !== null && card instanceof HTMLElement && !swiped.current) {
      list.scrollTo({ behavior: 'smooth', left: card.offsetLeft - list.offsetLeft - 20 });
    }
  }, [current]);
  const settle = (): void => {
    const list = cards.current;
    if (list === null || !swiped.current) {
      return;
    }
    const middle = list.scrollLeft + list.clientWidth / 2;
    const index = [...list.children].findIndex(
      (card) => card instanceof HTMLElement && card.offsetLeft - list.offsetLeft + card.offsetWidth > middle,
    );
    const next = route.sections[index];
    if (next !== undefined && index !== current) {
      onCursor(next.from);
    }
  };
  const lead = (): void => {
    swiped.current = true;
    stop();
  };
  const follow = (): void => {
    swiped.current = false;
  };
  return (
    <section aria-label="Preview" className="shrink-0 pt-4 pb-28">
      <h2 className="sr-only">Preview</h2>
      <div className="flex items-center gap-4 px-5">
        <PlayButton
          playing={playing}
          onToggle={() => {
            follow();
            toggle();
          }}
        />
        <Strip
          route={route}
          lit={section ?? null}
          cursor={at}
          onCursor={(next) => {
            follow();
            stop();
            onCursor(next);
          }}
        />
      </div>
      <ol
        ref={cards}
        className="no-scrollbar mt-4 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto overscroll-x-contain px-5"
        onPointerDown={lead}
        onWheel={lead}
        onScroll={settle}
      >
        {route.sections.map((entry, index) => (
          <li
            key={entry.from}
            aria-current={index === current ? 'step' : undefined}
            className="relative max-h-[38dvh] w-[calc(100%-28px)] shrink-0 snap-center overflow-y-auto rounded-3xl border border-line bg-white p-4 transition-colors duration-200 aria-[current=step]:border-primary"
          >
            <SectionCard
              route={route}
              source={source}
              section={entry}
              startTime={startTime}
              conditions={conditions?.sections[index]}
              photo={photos.find((photo) => photo.at >= entry.from && photo.at < entry.to)}
            />
          </li>
        ))}
      </ol>
    </section>
  );
};

/** On a desk there is room for all sections. The one being read is the one lit up on the map. */
export const PreviewList = ({
  route,
  source,
  conditions,
  startTime,
  cursor,
  onCursor,
  className = '',
}: Omit<PreviewProps, 'onStretch'> & { readonly className?: string }): JSX.Element => {
  const { data: photos = [] } = useQuery(photosQuery(source));
  const { playing, toggle } = useRideThrough(route.distance, cursor, onCursor);
  const current = cursor === null ? -1 : sectionAt(route, cursor);
  return (
    <section aria-label="Preview" className={`relative overflow-y-auto overscroll-contain ${className}`}>
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-[26px] leading-none font-bold">Preview</h2>
        <PlayButton playing={playing} onToggle={toggle} />
      </div>
      <ol className="border-l-[3px] border-primary/25 pb-10">
        {route.sections.map((entry, index) => (
          <li key={entry.from} className="relative pb-8 pl-6">
            <button
              type="button"
              aria-label={`Show ${entry.name} on the map`}
              aria-pressed={index === current}
              className="absolute top-1 -left-[10.5px] size-[18px] rounded-full border-[4px] border-canvas bg-[#9ccdb9] transition-colors duration-200 before:absolute before:-inset-3 aria-pressed:border-white aria-pressed:bg-primary aria-pressed:shadow-[0_0_0_2px_#088559]"
              onClick={() => {
                onCursor(index === current ? null : entry.from);
              }}
            />
            <SectionCard
              route={route}
              source={source}
              section={entry}
              startTime={startTime}
              conditions={conditions?.sections[index]}
              photo={photos.find((photo) => photo.at >= entry.from && photo.at < entry.to)}
            />
          </li>
        ))}
      </ol>
    </section>
  );
};
