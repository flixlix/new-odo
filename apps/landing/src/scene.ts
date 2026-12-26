import { colors } from '@odo/map-style';

import { MAP_RADIUS, clamp, projector } from './camera.ts';
import type { Camera, Point, Project } from './camera.ts';
import { HIGHEST, LOWEST, PLAIN, RIDE, beyond, placeAt, placesBetween, upTo } from './ride.ts';
import type { Lens, Place, Stretch } from './ride.ts';

/** What the map shows at one moment. */
export type Scene = {
  readonly camera: Camera;
  readonly lens: Lens;
  readonly before: Lens;
  /** How far the colours of the lens have run along the way, from 0 to 1. */
  readonly sweep: number;
  /** How much of the loop is drawn, from 0 to 1. */
  readonly drawn: number;
  /** Where the rider is, in kilometres. */
  readonly km: number;
  /** How visible names and pins are. */
  readonly labels: number;
  /** How visible the wind is. */
  readonly wind: number;
  /** Seconds that have passed for everything that moves by itself. */
  readonly time: number;
};

/** Hills would hardly show at their real height. */
const EXAGGERATION = 8;

/** Where the wind of this ride blows to: from the south-west. */
const WIND = { x: Math.SQRT1_2, y: -Math.SQRT1_2 };
const GUSTS = 64;

const trace = (pen: CanvasRenderingContext2D, line: readonly Point[]): void => {
  for (const [index, { x, y }] of line.entries()) {
    if (index === 0) {
      pen.moveTo(x, y);
    } else {
      pen.lineTo(x, y);
    }
  }
};

/** Draws the ride, the rider and the wind over the map. */
export class Painter {
  private readonly pen: CanvasRenderingContext2D;
  private readonly project: Project;
  private readonly scene: Scene;
  private readonly size: number;

  public constructor(pen: CanvasRenderingContext2D, scene: Scene) {
    this.pen = pen;
    this.scene = scene;
    this.project = projector(scene.camera);
    this.size = clamp(scene.camera.radius / 420, 0.6, 1.35);
  }

  public paint(): void {
    const { drawn, sweep } = this.scene;
    const end = RIDE.distance * drawn;
    const swept = RIDE.distance * sweep;
    this.curtain(end, swept);
    this.way(end, swept);
    if (this.scene.wind > 0.01) {
      this.gusts();
    }
    if (this.scene.labels > 0.01) {
      this.names();
    }
    this.pins();
    this.rider();
  }

  private height({ elevation }: Place): number {
    return ((elevation - LOWEST) / 1000) * EXAGGERATION * this.scene.camera.rise;
  }

  private above(place: Place): Point {
    return this.project(place.x, place.y, this.height(place));
  }

  private parts(end: number, swept: number): Stretch[] {
    return [...upTo(this.scene.lens, swept), ...beyond(this.scene.before, swept)]
      .filter(({ from }) => from < end)
      .map((part) => ({ ...part, to: Math.min(part.to, end) }));
  }

  /** The height of the way, as a see-through wall below it. */
  private curtain(end: number, swept: number): void {
    const { camera } = this.scene;
    if (camera.rise < 0.02 || end <= 0) {
      return;
    }
    const wall = (from: number, to: number, color: string, alpha: number): void => {
      const places = placesBetween(from, to);
      this.pen.globalAlpha = alpha * clamp(camera.rise * 3);
      this.pen.fillStyle = color;
      this.pen.beginPath();
      trace(this.pen, [
        ...places.map((place) => this.above(place)),
        ...places.toReversed().map(({ x, y }) => this.project(x, y, 0)),
      ]);
      this.pen.fill();
    };
    wall(0, end, colors.primary, 0.16);
    for (const { color, from, to } of this.parts(end, swept)) {
      wall(from, to, color, 0.42);
    }
    this.pen.globalAlpha = 1;
  }

  private stroke(from: number, to: number, color: string, width: number): void {
    this.pen.strokeStyle = color;
    this.pen.lineWidth = width * this.size;
    this.pen.beginPath();
    trace(
      this.pen,
      placesBetween(from, to).map((place) => this.above(place)),
    );
    this.pen.stroke();
  }

  private way(end: number, swept: number): void {
    if (end <= 0) {
      return;
    }
    const { before, lens } = this.scene;
    this.pen.lineJoin = 'round';
    this.pen.lineCap = 'round';
    this.stroke(0, end, lens === 'climbs' ? colors.text : '#ffffff', 9.5);
    this.stroke(0, end, PLAIN[before], 5.5);
    if (swept > 0) {
      this.stroke(0, Math.min(end, swept), PLAIN[lens], 5.5);
    }
    this.pen.lineCap = 'butt';
    for (const { color, from, to } of this.parts(end, swept)) {
      this.stroke(from, to, color, 5.5);
    }
  }

  private gusts(): void {
    const { time, wind } = this.scene;
    const span = MAP_RADIUS * 2;
    this.pen.lineCap = 'round';
    this.pen.strokeStyle = '#ffffff';
    for (let index = 0; index < GUSTS; index += 1) {
      const pace = 1.5 + ((index * 7) % 5) * 0.22;
      const along = ((index * 2.399 + time * pace) % span) - MAP_RADIUS;
      const across = (((index * 0.618) % 1) - 0.5) * span;
      const sway = Math.sin(along * 1.3 + index) * 0.12;
      const reach = Math.hypot(along, across) / MAP_RADIUS;
      const alpha = wind * clamp((1 - reach) * 4);
      if (alpha > 0) {
        const at = (back: number): Point =>
          this.project(
            WIND.x * (along - back) - WIND.y * (across + sway),
            WIND.y * (along - back) + WIND.x * (across + sway),
            0.5,
          );
        this.pen.lineWidth = (2 + (index % 3) * 0.7) * this.size;
        // The tail of a gust fades.
        for (const [back, share] of [
          [1.5, 0.3],
          [0.9, 0.6],
          [0.4, 1],
        ] as const) {
          this.pen.globalAlpha = alpha * share;
          this.pen.beginPath();
          trace(this.pen, [at(back), at(Math.max(0, back - 0.55))]);
          this.pen.stroke();
        }
      }
    }
    this.pen.globalAlpha = 1;
  }

  private names(): void {
    const { pen } = this;
    pen.font = `500 ${Math.round(13 * clamp(this.size, 0.85, 1.1))}px Satoshi, ui-sans-serif, system-ui, sans-serif`;
    pen.textAlign = 'center';
    pen.lineJoin = 'round';
    pen.globalAlpha = this.scene.labels;
    for (const { name, x, y } of RIDE.places) {
      const at = this.project(x, y, 0);
      pen.strokeStyle = 'rgb(255 255 255 / 0.85)';
      pen.lineWidth = 3.5;
      pen.strokeText(name, at.x, at.y + 18);
      pen.fillStyle = colors.mapText;
      pen.fillText(name, at.x, at.y + 18);
    }
    pen.globalAlpha = 1;
  }

  private dot({ x, y }: Point, radius: number, color: string): void {
    this.pen.beginPath();
    this.pen.arc(x, y, (radius + 3) * this.size, 0, Math.PI * 2);
    this.pen.fillStyle = '#ffffff';
    this.pen.fill();
    this.pen.beginPath();
    this.pen.arc(x, y, radius * this.size, 0, Math.PI * 2);
    this.pen.fillStyle = color;
    this.pen.fill();
  }

  private pins(): void {
    const { before, drawn, lens, sweep } = this.scene;
    this.dot(this.above(placeAt(0)), 5, colors.text);
    if (drawn * RIDE.distance > RIDE.swimAt) {
      this.dot(this.above(placeAt(RIDE.swimAt)), 6, colors.primary);
    }
    const shown = (lens === 'climbs' ? sweep : 0) + (before === 'climbs' ? 1 - sweep : 0);
    if (shown < 0.02) {
      return;
    }
    this.pen.font = `600 ${11 * this.size}px "Fira Code Variable", ui-monospace, monospace`;
    this.pen.textAlign = 'center';
    this.pen.globalAlpha = clamp(shown);
    for (const [index, top] of RIDE.climbTops.entries()) {
      const { x, y } = this.above(placeAt(top));
      this.pen.beginPath();
      this.pen.arc(x, y - 21 * this.size, 10 * this.size, 0, Math.PI * 2);
      this.pen.fillStyle = colors.text;
      this.pen.fill();
      this.pen.fillStyle = '#ffffff';
      this.pen.fillText(String(index + 1), x, y - 17.2 * this.size);
    }
    this.pen.globalAlpha = 1;
  }

  private rider(): void {
    const { drawn, km } = this.scene;
    const place = placeAt(drawn < 1 ? drawn * RIDE.distance : km);
    const foot = this.project(place.x, place.y, 0);
    const head = this.above(place);
    this.pen.fillStyle = 'rgb(26 26 26 / 0.18)';
    this.pen.beginPath();
    this.pen.ellipse(foot.x, foot.y + 3, 13 * this.size, 7 * this.size, 0, 0, Math.PI * 2);
    this.pen.fill();
    this.dot(head, 10, colors.primary);
  }
}

/** The ride seen from the side, in the same colours as on the map. */
export const paintGraph = (
  pen: CanvasRenderingContext2D,
  scene: Pick<Scene, 'before' | 'km' | 'lens' | 'sweep'>,
  size: { readonly height: number; readonly width: number },
): void => {
  const floor = size.height - 1;
  const left = 10;
  const at = (km: number): Point => ({
    x: left + (km / RIDE.distance) * (size.width - left * 2),
    y: floor - 8 - ((placeAt(km).elevation - LOWEST) / (HIGHEST - LOWEST)) * (floor - 26),
  });
  const area = (from: number, to: number, color: string): void => {
    const step = RIDE.distance / (RIDE.points.length - 1);
    const line = placesBetween(from, to).map((_, index, { length }) =>
      at(index === length - 1 ? to : Math.max(from, (Math.floor(from / step) + index) * step)),
    );
    pen.fillStyle = color;
    pen.beginPath();
    trace(pen, [{ x: at(from).x, y: floor }, ...line, { x: at(to).x, y: floor }]);
    pen.fill();
  };
  const swept = scene.sweep * RIDE.distance;
  pen.clearRect(0, 0, size.width, size.height);
  area(0, RIDE.distance, colors.primaryTint);
  for (const { color, from, to } of [...upTo(scene.lens, swept), ...beyond(scene.before, swept)]) {
    area(from, to, color);
  }
  pen.strokeStyle = colors.text;
  pen.lineWidth = 2;
  pen.lineJoin = 'round';
  pen.beginPath();
  trace(
    pen,
    RIDE.points.map((_, index, { length }) => at((index / (length - 1)) * RIDE.distance)),
  );
  pen.stroke();
  const rider = at(scene.km);
  pen.lineWidth = 1.5;
  pen.beginPath();
  trace(pen, [
    { x: rider.x, y: 0 },
    { x: rider.x, y: floor },
  ]);
  pen.stroke();
  pen.fillStyle = '#ffffff';
  pen.beginPath();
  pen.arc(rider.x, rider.y, 8, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = colors.primary;
  pen.beginPath();
  pen.arc(rider.x, rider.y, 5.5, 0, Math.PI * 2);
  pen.fill();
};
