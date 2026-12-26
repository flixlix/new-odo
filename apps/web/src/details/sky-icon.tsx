import type { Sky } from '@odo/contract';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Moon,
  Snowflake,
  Sun,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { JSX } from 'react';

const ICONS: Readonly<Record<Sky, readonly [LucideIcon, string]>> = {
  cloudy: [Cloud, 'text-[#7d8a94]'],
  drizzle: [CloudDrizzle, 'text-[#4b82b5]'],
  fog: [CloudFog, 'text-[#7d8a94]'],
  partly_cloudy: [CloudSun, 'text-[#d99a1c]'],
  rain: [CloudRain, 'text-[#4b82b5]'],
  snow: [Snowflake, 'text-[#5fa3cc]'],
  sunny: [Sun, 'text-[#f0a81c]'],
  thunderstorm: [CloudLightning, 'text-[#5f5b6d]'],
};

const NAMES: Readonly<Record<Sky, string>> = {
  cloudy: 'Cloudy',
  drizzle: 'Drizzle',
  fog: 'Fog',
  partly_cloudy: 'Partly cloudy',
  rain: 'Rain',
  snow: 'Snow',
  sunny: 'Sunny',
  thunderstorm: 'Thunderstorm',
};

export const SkyIcon = ({
  sky,
  night,
  className = 'size-7',
}: {
  readonly sky: Sky;
  readonly night: boolean;
  readonly className?: string;
}): JSX.Element => {
  const [Day, color] = ICONS[sky];
  if (night && (sky === 'sunny' || sky === 'partly_cloudy')) {
    const Night = sky === 'sunny' ? Moon : CloudMoon;
    return <Night className={`${className} text-[#5f5b6d]`} aria-label="Clear night" />;
  }
  return <Day className={`${className} ${color}`} aria-label={NAMES[sky]} />;
};
