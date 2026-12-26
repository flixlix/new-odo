import { find, findAll } from './find.ts';

// The chapter in the middle of the screen decides what the map and the graph show.
const card = find('.card');
const chapters = findAll('.chapter');
const reading = new IntersectionObserver(
  () => {
    const line = globalThis.innerHeight * 0.6;
    const current = chapters.findLast((chapter) => chapter.getBoundingClientRect().top < line);
    card.dataset['topic'] = current?.dataset['topic'] ?? 'climbs';
  },
  { rootMargin: '-60% 0% -39.9%' },
);
for (const chapter of chapters) {
  reading.observe(chapter);
}

// The long ride moves by itself, in CSS. Only the number next to the rider needs a script.
const along = find('.along');
const label = find('.rider output');
const DISTANCE = Number(findAll('.long li').at(-1)?.dataset['km'] ?? 0);

const read = (): void => {
  const { height, top } = along.getBoundingClientRect();
  const share = Math.min(1, Math.max(0, -top / (height - globalThis.innerHeight)));
  const text = `${(share * DISTANCE).toFixed(1)} km`;
  if (label.textContent !== text) {
    label.textContent = text;
  }
};

const near = new IntersectionObserver(([entry]) => {
  if (entry?.isIntersecting === true) {
    read();
    globalThis.addEventListener('scroll', read, { passive: true });
  } else {
    globalThis.removeEventListener('scroll', read);
  }
});
near.observe(along);
