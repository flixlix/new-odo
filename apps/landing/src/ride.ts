import { calm, find, findAll } from './find.ts';

// The chapter in the middle of the screen decides what the map and the graph show.
const card = find('.card');
const chapters = findAll('.chapter');
const segments = findAll('.panel .segments button');

/** On a phone the chapters come out below the card, which takes most of the screen. */
const narrow = globalThis.matchMedia('(max-width: 760px)');

const readChapter = (): void => {
  const line = globalThis.innerHeight * (narrow.matches ? 0.78 : 0.6);
  const current = chapters.findLast((chapter) => chapter.getBoundingClientRect().top < line);
  const topic = current?.dataset['topic'] ?? 'climbs';
  card.dataset['topic'] = topic;
  for (const segment of segments) {
    segment.setAttribute('aria-pressed', String(segment.dataset['topic'] === topic));
  }
};

for (const rootMargin of ['-60% 0% -39.9%', '-78% 0% -21.9%']) {
  const reading = new IntersectionObserver(readChapter, { rootMargin });
  for (const chapter of chapters) {
    reading.observe(chapter);
  }
}
for (const [index, segment] of segments.entries()) {
  segment.addEventListener('click', () => {
    chapters[index]?.scrollIntoView({ behavior: calm() ? 'instant' : 'smooth' });
  });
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

// Safari and Chrome show the colour of the root when the page is pulled past its end.
const ending = new IntersectionObserver(
  ([entry]) => {
    document.documentElement.toggleAttribute('data-end', entry?.isIntersecting === true);
  },
  { rootMargin: '0% 0% 50%' },
);
ending.observe(find('footer'));
