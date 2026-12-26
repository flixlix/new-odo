import type { Conditions, Photo, Route, Section, SectionConditions, Traffic } from '@odo/contract';
import { pointAt, toLatLon } from '@odo/engine';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { JSX } from 'react';

import { Problem, Spinner } from '#web/components/controls.tsx';
import { ElevationChart } from '#web/details/elevation-chart.tsx';
import type { Stretch } from '#web/details/elevation.tsx';
import { SkyIcon } from '#web/details/sky-icon.tsx';
import { formatRange } from '#web/lib/format.ts';
import { sharePhoto } from '#web/lib/photo.ts';
import { photosQuery } from '#web/lib/queries.ts';
import type { RouteSource } from '#web/lib/queries.ts';
import { useVisible } from '#web/lib/use-visible.ts';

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

const SectionElevation = ({
  route,
  section,
}: {
  readonly route: Route;
  readonly section: Section;
}): JSX.Element => {
  const climbs = route.climbs.filter((climb) => climb.to > section.from && climb.from < section.to);
  return (
    <details className="group mt-3 rounded-2xl border border-line bg-white px-4">
      <summary className="flex min-h-15 cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-bold">Elevation</span>
          <span className="block text-[14px] font-normal text-muted">{section.elevationSummary}</span>
        </span>
        <ChevronDown
          className="size-5 shrink-0 transition-transform duration-200 group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="pb-4">
        <ElevationChart
          track={route.track}
          climbs={climbs}
          from={section.from}
          to={section.to}
          className="h-28"
        />
      </div>
    </details>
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

type PreviewProps = {
  readonly route: Route;
  readonly source: RouteSource;
  readonly conditions: Conditions | undefined;
  readonly onStretch: (stretch: Stretch | null) => void;
  readonly className?: string;
};

/** The ride told in sections. The one being read is the one lit up on the map. */
export const Preview = ({
  route,
  source,
  conditions,
  onStretch,
  className = '',
}: PreviewProps): JSX.Element => {
  const { data: photos = [] } = useQuery(photosQuery(source));
  const { scroller, visible } = useVisible(route.sections.length, '0px 0px -45% 0px');
  const section = route.sections[visible];
  useEffect(() => {
    onStretch(section === undefined ? null : { from: section.from, to: section.to });
  }, [section, onStretch]);
  return (
    <section
      ref={scroller}
      aria-label="Preview"
      className={`relative overflow-y-auto overscroll-contain ${className}`}
    >
      <h2 className="mb-5 text-[26px] leading-none font-bold">Preview</h2>
      <ol className="border-l-[3px] border-primary/25 pb-[30dvh]">
        {route.sections.map((entry, index) => {
          const weather = conditions?.sections[index];
          const photo = photos.find(({ at }) => at >= entry.from && at < entry.to);
          return (
            <li key={entry.from} data-index={index} className="relative pb-8 pl-6">
              <span
                className={`absolute top-1 -left-[10.5px] size-[18px] rounded-full border-[4px] transition-colors duration-200 ${
                  index === visible
                    ? 'border-white bg-primary shadow-[0_0_0_2px_#088559]'
                    : 'border-canvas bg-[#9ccdb9]'
                }`}
                aria-hidden
              />
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 className="text-lg leading-tight font-bold">{entry.name}</h3>
                <span className="numbers shrink-0 text-[13px] text-muted">
                  {formatRange(entry.from, entry.to)}
                </span>
              </div>
              {weather === undefined ? null : <SectionWeather conditions={weather} />}
              <SectionElevation route={route} section={entry} />
              {photo === undefined ? null : <Picture photo={photo} />}
              {photo === undefined && source.kind === 'own' ? (
                <AddPhoto route={route} section={entry} />
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
};
