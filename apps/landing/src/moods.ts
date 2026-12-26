import { defaultProfiles, orderForMoment } from '@odo/engine';

/** Puts the ride that suits this hour first, by the same rule as the app. */
export const orderMoods = (now: Date): void => {
  const profiles = defaultProfiles({
    averageSpeed: null,
    avoid: [],
    bike: 'gravel',
    home: null,
    level: 'intermediate',
    priorities: [],
    usualMinutes: 120,
  }).map((profile, position) => ({ ...profile, id: profile.name, position }));
  const tiles = [...document.querySelectorAll<HTMLElement>('[data-mood]')];
  const [first] = orderForMoment(profiles, now.getDay(), now.getHours());
  const tile = tiles.find(({ dataset }) => dataset['mood'] === first?.name);
  const { moment } = first ?? {};
  const hour = now.getHours();
  const suits =
    moment !== undefined &&
    moment !== null &&
    moment.days.includes(now.getDay()) &&
    hour >= moment.fromHour &&
    hour < moment.toHour;
  if (tile === undefined || !suits) {
    return;
  }
  const badge = document.createElement('span');
  badge.className = 'now';
  badge.textContent = 'Fits right now';
  tile.querySelector('.words')?.append(badge);
  tile.parentElement?.prepend(tile);
};
