import { clamp, mixCameras, planeTransform, smooth } from './camera.ts';
import type { Camera } from './camera.ts';
import { context, find, fit } from './dom.ts';
import { calm, clock, setPaused } from './motion.ts';
import { RIDE, placeAt } from './ride.ts';
import type { Lens } from './ride.ts';
import { Painter, paintGraph } from './scene.ts';

const LENSES: readonly Lens[] = ['loop', 'loop', 'climbs', 'surface', 'wind'];

/** Seconds to draw the loop, to run a new colour along it, and to ride it once. */
const DRAWING = 2.6;
const SWEEPING = 1.1;
const LAP = 34;

/** How quickly the map follows the page, per second. */
const FOLLOW = 7;

type Size = { readonly height: number; readonly width: number };

/** One view for each stop of the tour. */
const views = ({ height, width }: Size): Camera[] => {
  const wide = width >= 800;
  const base = wide ? Math.min(width * 0.265, height * 0.37) : Math.min(width * 0.45, height * 0.215);
  const x = width * (wide ? 0.7 : 0.5);
  const y = height * (wide ? 0.4 : 0.255);
  const hero = wide ? Math.min(width * 0.46, height * 0.82) : Math.min(width * 0.78, height * 0.5);
  return [
    { pitch: 62, radius: hero, rise: 0.75, x: width / 2, y: height * (wide ? 0.88 : 0.82), yaw: -24 },
    { pitch: 22, radius: base, rise: 0.12, x, y, yaw: 0 },
    { pitch: 66, radius: base * 1.12, rise: 1.15, x, y: y + base * (wide ? 0.22 : 0.12), yaw: 34 },
    { pitch: 38, radius: base * 1.06, rise: 0.3, x, y, yaw: 78 },
    { pitch: 50, radius: base * 1.1, rise: 0.45, x, y: y + base * 0.08, yaw: 18 },
  ];
};

/** The page rests at each stop, and the map moves between them. */
const settle = (progress: number): number => {
  const stop = Math.floor(progress);
  return stop + smooth(clamp((progress - stop - 0.18) / 0.64));
};

/** The floating map, its words and its graph, in step with the page. */
class Tour {
  private readonly tour = find('.tour', HTMLElement);
  private readonly over = find('.over', HTMLCanvasElement);
  private readonly profile = find('.profile canvas', HTMLCanvasElement);
  private readonly plane = find('.plane', HTMLElement);
  private readonly near = find('.near', HTMLElement);
  private readonly ground = find('.ground', HTMLElement);
  private readonly graph = find('.graph', HTMLElement);
  private readonly slider = find('.profile input', HTMLInputElement);
  private readonly reading = find('.reading', HTMLElement);
  private readonly play = find('.play', HTMLButtonElement);
  private readonly chapters = [...document.querySelectorAll<HTMLElement>('.chapter')];
  private readonly links = [...document.querySelectorAll<HTMLElement>('[data-lens]')];

  private size: Size = { height: 1, width: 1 };
  private profileSize: Size = { height: 1, width: 1 };
  private views: Camera[] = [];
  private planeSize = 1160;

  private position = 0;
  private stop = -1;
  private lens: Lens = 'loop';
  private before: Lens = 'loop';
  private sweep = 1;
  private drawn = calm() ? 1 : 0;
  private km = 6;
  private time = 0;
  private last = 0;
  private lean = 0;
  private pointer = 0;
  private visible = true;
  private frame = 0;
  private holding = false;

  public start(): void {
    this.measure();
    this.position = this.progress();
    new ResizeObserver(() => {
      this.measure();
      this.wake();
    }).observe(this.over);
    new IntersectionObserver(([entry]) => {
      this.visible = entry?.isIntersecting ?? true;
      this.wake();
    }).observe(this.tour);
    this.listen();
    setPaused(clock.paused);
    this.label();
    this.wake();
  }

  private listen(): void {
    globalThis.addEventListener(
      'scroll',
      () => {
        this.wake();
      },
      { passive: true },
    );
    globalThis.addEventListener(
      'pointermove',
      ({ clientX, pointerType }) => {
        if (pointerType === 'mouse' && !calm()) {
          this.pointer = clientX / globalThis.innerWidth - 0.5;
        }
      },
      { passive: true },
    );
    this.play.addEventListener('click', () => {
      setPaused(!clock.paused);
      this.label();
      this.wake();
    });
    this.slider.addEventListener('input', () => {
      this.km = this.slider.valueAsNumber;
      this.wake();
    });
    // The rider waits while someone holds them.
    this.slider.addEventListener('pointerdown', () => {
      this.holding = true;
    });
    for (const event of ['pointerup', 'pointercancel'] as const) {
      globalThis.addEventListener(event, () => {
        this.holding = false;
      });
    }
    // The names on the map wait for their font.
    document.fonts.addEventListener('loadingdone', () => {
      this.wake();
    });
  }

  private label(): void {
    this.play.setAttribute('aria-label', clock.paused ? 'Play the animation' : 'Pause the animation');
  }

  private measure(): void {
    this.size = fit(this.over);
    this.profileSize = fit(this.profile);
    this.views = views(this.size);
    // Drawn once at its largest, so the browser only has to move it.
    this.planeSize = Math.round(Math.max(...this.views.map(({ radius }) => radius)) * 2);
    this.plane.style.setProperty('--size', `${this.planeSize}px`);
  }

  /** How many stops the page has scrolled past. */
  private progress(): number {
    const { top } = this.tour.getBoundingClientRect();
    const loop = find('#loop', HTMLElement).offsetTop;
    return clamp(-top / loop, 0, this.views.length - 1);
  }

  private wake(): void {
    if (this.frame === 0) {
      this.last = performance.now();
      this.frame = requestAnimationFrame((now) => {
        this.tick(now);
      });
    }
  }

  private tick(now: number): void {
    this.frame = 0;
    if (!this.visible) {
      return;
    }
    const passed = clamp((now - this.last) / 1000, 0, 0.05);
    const target = this.progress();
    const share = calm() ? 1 : 1 - Math.exp(-FOLLOW * passed);
    this.position += (target - this.position) * share;
    this.lean += (this.pointer * 9 - this.lean) * share * 0.5;
    this.advance(passed);
    this.arriveAt(Math.round(this.position));
    this.draw();
    const settled = Math.abs(target - this.position) < 0.0005 && this.sweep >= 1 && this.drawn >= 1;
    if (!(clock.paused && settled)) {
      this.last = now;
      this.frame = requestAnimationFrame((next) => {
        this.tick(next);
      });
    }
  }

  private advance(passed: number): void {
    this.drawn = clamp(calm() ? 1 : this.drawn + passed / DRAWING);
    this.sweep = clamp(calm() ? 1 : this.sweep + passed / SWEEPING);
    if (clock.paused) {
      return;
    }
    this.time += passed;
    if (this.drawn >= 1 && !this.holding) {
      this.km = (this.km + (passed * RIDE.distance) / LAP) % RIDE.distance;
    } else if (this.drawn < 1) {
      this.km = 0;
    }
  }

  private arriveAt(stop: number): void {
    if (stop === this.stop) {
      return;
    }
    this.stop = stop;
    for (const [index, chapter] of this.chapters.entries()) {
      chapter.classList.toggle('on', index === stop);
      chapter.classList.toggle('past', index < stop);
      chapter.classList.toggle('after', index > stop);
    }
    for (const link of this.links) {
      if (Number(link.dataset['lens']) === stop) {
        link.setAttribute('aria-current', 'true');
      } else {
        link.removeAttribute('aria-current');
      }
    }
    this.graph.classList.toggle('off', stop === 0);
    const lens = LENSES[stop] ?? 'loop';
    if (lens !== this.lens) {
      this.before = this.lens;
      this.lens = lens;
      this.sweep = 0;
    }
  }

  private camera(): Camera {
    const at = calm() ? Math.round(this.position) : settle(this.position);
    const from = this.views[Math.floor(at)];
    const to = this.views[Math.ceil(at)];
    if (from === undefined || to === undefined) {
      throw new Error('The tour has no such stop.');
    }
    const camera = mixCameras(from, to, at % 1);
    return { ...camera, yaw: camera.yaw + Math.sin(this.time * 0.22) * 5 + this.lean };
  }

  private draw(): void {
    const camera = this.camera();
    const flat = Math.cos((camera.pitch * Math.PI) / 180);
    this.plane.style.transform = planeTransform(camera, this.planeSize);
    this.ground.style.transform = [
      `translate(${camera.x}px, ${camera.y + camera.radius * (0.16 + (1 - flat) * 0.34)}px)`,
      `scale(${(camera.radius * 2.25) / 1000}, ${(camera.radius * 2.25 * flat) / 1000})`,
    ].join(' ');
    // The clouds in front part as the page goes in.
    const parting = clamp(this.position * 1.6);
    this.near.style.opacity = String(1 - parting);
    this.near.style.transform = calm() ? '' : `translateY(${parting * 90}px) scale(${1 + parting * 0.5})`;
    const pen = context(this.over);
    pen.clearRect(0, 0, this.size.width, this.size.height);
    const sweep = smooth(this.sweep);
    const near = clamp(this.position * 2 - 0.7);
    new Painter(pen, {
      before: this.before,
      camera,
      drawn: smooth(this.drawn),
      km: this.km,
      labels: near,
      lens: this.lens,
      sweep,
      time: this.time,
      wind: clamp(this.position * 2.5 - 8.5),
    }).paint();
    if (this.stop > 0) {
      paintGraph(
        context(this.profile),
        { before: this.before, km: this.km, lens: this.lens, sweep },
        this.profileSize,
      );
      this.read();
    }
  }

  private read(): void {
    if (!this.holding) {
      this.slider.value = String(this.km);
    }
    const [distance, height] = this.reading.children;
    const metres = Math.round(placeAt(this.km).elevation);
    this.slider.setAttribute('aria-valuetext', `${this.km.toFixed(1)} km, ${metres} m high`);
    if (distance !== undefined && height !== undefined) {
      distance.textContent = `${this.km.toFixed(1)} km`;
      height.textContent = `${metres} m`;
    }
  }
}

export const startTour = (): void => {
  new Tour().start();
};
